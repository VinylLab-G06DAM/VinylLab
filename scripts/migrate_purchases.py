"""Migrate and verify the current JSON users/vinyls required by PostgreSQL orders.

Run the DDL scripts 01_users.sql, 02_vinyls.sql, 05_orders.sql,
06_stripe_payments.sql and 07_rentals.sql first. The
default mode verifies the original JSON seed. Use --catalog-cutover once to
move the catalogs in both apps to PostgreSQL without overwriting existing stock.
"""

import argparse
import json
import sys
from decimal import Decimal
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from models.database import database_connection, verify_purchase_schema

DEFAULT_USERS = ROOT / "ddbb" / "users_ddbb.json"
DEFAULT_VINYLS = ROOT / "ddbb" / "vinyls_ddbb.json"
CATALOG_MIGRATION = "shared-vinyl-catalog"


def load_records(path: Path, key: str) -> list[dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    records = data.get(key)
    if not isinstance(records, list):
        raise ValueError(f"{path} must contain a '{key}' list")
    ids = [record.get("id") for record in records]
    if any(not isinstance(identifier, int) or identifier <= 0 for identifier in ids) or len(ids) != len(set(ids)):
        raise ValueError(f"{path} contains invalid or duplicate IDs")
    return records


def migrate_current_data(connection, users: list[dict[str, Any]], vinyls: list[dict[str, Any]], *, preserve_stock: bool = False) -> None:
    for user in users:
        connection.execute(
            "INSERT INTO users (id, name, email, phone, avatar, is_active, password_hash) "
            "VALUES (%s, %s, lower(btrim(%s)), %s, %s, %s, %s) "
            "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, "
            "phone = EXCLUDED.phone, avatar = EXCLUDED.avatar, is_active = EXCLUDED.is_active, "
            "password_hash = EXCLUDED.password_hash",
            (
                user["id"], user["name"], user["email"], user.get("phone"), user.get("avatar"),
                user.get("is_active", True), user["password_hash"],
            ),
        )
    stock_source = "vinyls.stock" if preserve_stock else "EXCLUDED.stock"
    for vinyl in vinyls:
        connection.execute(
            "INSERT INTO vinyls (id, name, author, price, is_active, genre, release_year, cover_url, "
            "stock, description, label, rental_price, rental_days, rental_available) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, author = EXCLUDED.author, "
            "price = EXCLUDED.price, is_active = EXCLUDED.is_active, genre = EXCLUDED.genre, "
            f"release_year = EXCLUDED.release_year, cover_url = EXCLUDED.cover_url, stock = {stock_source}, "
            "description = EXCLUDED.description, label = EXCLUDED.label, rental_price = EXCLUDED.rental_price, "
            "rental_days = EXCLUDED.rental_days, rental_available = EXCLUDED.rental_available",
            (
                vinyl["id"], vinyl["name"], vinyl["author"], Decimal(str(vinyl["price"])),
                vinyl.get("is_active", True), vinyl.get("genre"), vinyl.get("release_year"),
                vinyl.get("cover_url"), vinyl.get("stock", 0), vinyl.get("description"), vinyl.get("label"),
                Decimal(str(vinyl["rental_price"])) if vinyl.get("rental_price") is not None else None,
                vinyl.get("rental_days", 7), vinyl.get("rental_available", True),
            ),
        )
    connection.execute(
        "SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT GREATEST(COALESCE(MAX(id), 1), 1) FROM users))"
    )
    connection.execute(
        "SELECT setval(pg_get_serial_sequence('vinyls', 'id'), (SELECT GREATEST(COALESCE(MAX(id), 1), 1) FROM vinyls))"
    )


def verify_current_data(connection, users: list[dict[str, Any]], vinyls: list[dict[str, Any]]) -> dict[str, int]:
    for user in users:
        stored = connection.execute(
            "SELECT id, name, email, phone, avatar, is_active, password_hash FROM users WHERE id = %s",
            (user["id"],),
        ).fetchone()
        expected = {
            "id": user["id"], "name": user["name"].strip(), "email": user["email"].strip().lower(),
            "phone": user.get("phone"), "avatar": user.get("avatar"),
            "is_active": user.get("is_active", True), "password_hash": user["password_hash"],
        }
        if stored != expected:
            raise RuntimeError(f"PostgreSQL user {user['id']} does not match the current JSON data")
    for vinyl in vinyls:
        stored = connection.execute(
            "SELECT id, name, author, price, is_active, genre, release_year, cover_url, stock, description, label, "
            "rental_price, rental_days, rental_available "
            "FROM vinyls WHERE id = %s",
            (vinyl["id"],),
        ).fetchone()
        expected = {
            "id": vinyl["id"], "name": vinyl["name"].strip(), "author": vinyl["author"].strip(),
            "price": Decimal(str(vinyl["price"])).quantize(Decimal("0.01")),
            "is_active": vinyl.get("is_active", True), "genre": vinyl.get("genre"),
            "release_year": vinyl.get("release_year"), "cover_url": vinyl.get("cover_url"),
            "stock": vinyl.get("stock", 0), "description": vinyl.get("description"), "label": vinyl.get("label"),
            "rental_price": Decimal(str(vinyl["rental_price"])).quantize(Decimal("0.01"))
            if vinyl.get("rental_price") is not None else None,
            "rental_days": vinyl.get("rental_days", 7), "rental_available": vinyl.get("rental_available", True),
        }
        if stored != expected:
            raise RuntimeError(f"PostgreSQL vinyl {vinyl['id']} does not match the current JSON data")
    return {"users": len(users), "vinyls": len(vinyls)}


def run_migration(users_path: Path, vinyls_path: Path, *, apply: bool, catalog_cutover: bool = False) -> dict[str, object]:
    verify_purchase_schema()
    with database_connection() as connection:
        if apply or catalog_cutover:
            connection.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (CATALOG_MIGRATION,))
            connection.execute("CREATE TABLE IF NOT EXISTS vinyllab_schema_migrations (name TEXT PRIMARY KEY)")
            completed = connection.execute(
                "SELECT name FROM vinyllab_schema_migrations WHERE name = %s", (CATALOG_MIGRATION,),
            ).fetchone()
            if completed is not None:
                if catalog_cutover:
                    return {"mode": "catalog-already-migrated"}
                raise RuntimeError("The legacy migration cannot be applied after the vinyl catalog cutover")
        users = load_records(users_path, "users")
        vinyls = load_records(vinyls_path, "vinyls")
        if catalog_cutover:
            migrate_current_data(connection, users, vinyls, preserve_stock=True)
            connection.execute("INSERT INTO vinyllab_schema_migrations (name) VALUES (%s)", (CATALOG_MIGRATION,))
            return {"mode": "catalog-cutover", "users": len(users), "vinyls": len(vinyls)}
        if apply:
            activity = connection.execute(
                "SELECT EXISTS (SELECT 1 FROM orders) AS has_orders, "
                "EXISTS (SELECT 1 FROM rentals) AS has_rentals"
            ).fetchone()
            if activity["has_orders"] or activity["has_rentals"]:
                raise RuntimeError("The data migration cannot be applied after orders or rentals have been created")
            migrate_current_data(connection, users, vinyls)
        verified = verify_current_data(connection, users, vinyls)
    return {"mode": "apply-and-verify" if apply else "verify-only", **verified}


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate current VinylLab purchase data to PostgreSQL")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--apply", action="store_true", help="Apply the legacy JSON seed before verification")
    mode.add_argument("--catalog-cutover", action="store_true", help="Migrate the shared catalog while preserving current stock")
    parser.add_argument("--users", type=Path, default=DEFAULT_USERS)
    parser.add_argument("--vinyls", type=Path, default=DEFAULT_VINYLS)
    args = parser.parse_args()
    result = run_migration(args.users, args.vinyls, apply=args.apply, catalog_cutover=args.catalog_cutover)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
