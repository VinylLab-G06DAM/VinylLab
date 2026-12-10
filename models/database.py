import os
from contextlib import contextmanager
from typing import Iterator

import psycopg
from psycopg import Connection
from psycopg.rows import dict_row


def database_url() -> str:
    value = os.environ.get("VINYLLAB_DATABASE_URL", "").strip()
    if not value:
        raise RuntimeError("VINYLLAB_DATABASE_URL must contain a PostgreSQL connection URL")
    if not value.startswith(("postgresql://", "postgresql+psycopg://")):
        raise RuntimeError("VINYLLAB_DATABASE_URL must use PostgreSQL")
    return value.replace("postgresql+psycopg://", "postgresql://", 1)


@contextmanager
def database_connection() -> Iterator[Connection[dict]]:
    with psycopg.connect(database_url(), row_factory=dict_row) as connection:
        yield connection


def verify_purchase_schema() -> None:
    with database_connection() as connection:
        result = connection.execute(
            "SELECT to_regclass('public.users') AS users, to_regclass('public.vinyls') AS vinyls, "
            "to_regclass('public.orders') AS orders, to_regclass('public.order_lines') AS order_lines, "
            "to_regclass('public.stripe_events') AS stripe_events, to_regclass('public.rentals') AS rentals"
        ).fetchone()
    missing = [name for name, value in result.items() if value is None]
    if missing:
        raise RuntimeError(f"Missing PostgreSQL purchase tables: {', '.join(missing)}")
