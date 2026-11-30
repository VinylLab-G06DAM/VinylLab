import json
from datetime import date, datetime, time
from pathlib import Path
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel

from models.service import getService
from models.user import get_user_or_404

RESERVATIONS_PATH = Path(__file__).resolve().parents[1] / "ddbb" / "reservations_ddbb.json"
RESERVATIONS_KEY = "reservations"

ReservationStatus = Literal["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"]
ACTIVE_STATUSES = ("PENDING", "CONFIRMED")

OPENING_TIME = time(10, 0)
CLOSING_TIME = time(20, 0)
CLOSED_WEEKDAYS = {6}  # Sunday (date.weekday())


class Reservation(BaseModel):
    """Reservation schema shared across mobile and desktop APIs (same names as the SQL table)."""

    id: int = 0  # assigned by insertReservation
    client_id: int
    service_id: int
    reservation_date: date
    starts_at: time
    ends_at: time
    status: ReservationStatus = "PENDING"
    notes: str | None = None


def now() -> datetime:
    """Current local server time (patched in tests)."""
    return datetime.now()


def readReservations() -> list[Reservation]:
    if not RESERVATIONS_PATH.exists():
        return []

    content = RESERVATIONS_PATH.read_text(encoding="utf-8")
    if not content.strip():
        return []

    return [Reservation.model_validate(item) for item in json.loads(content).get(RESERVATIONS_KEY, [])]


def saveReservations(reservations: list[Reservation]) -> None:
    data = {RESERVATIONS_KEY: [r.model_dump(mode="json") for r in reservations]}
    RESERVATIONS_PATH.write_text(json.dumps(data, indent=4, ensure_ascii=False) + "\n", encoding="utf-8")


def filterReservations(reservation_date: date | None = None, client_id: int | None = None) -> list[Reservation]:
    """RF-3: optional filters by date and client."""
    return [
        r for r in readReservations()
        if (reservation_date is None or r.reservation_date == reservation_date)
        and (client_id is None or r.client_id == client_id)
    ]


def serviceHasReservations(service_id: int) -> bool:
    """True if any reservation, in any status, references the service (RN-4 of spec 003)."""
    return any(r.service_id == service_id for r in readReservations())


def findIndex(reservations: list[Reservation], id: int) -> int:
    for i, reservation in enumerate(reservations):
        if reservation.id == id:
            return i

    raise HTTPException(status_code=404, detail="Reservation not found")


def getReservation(id: int) -> Reservation:
    reservations = readReservations()
    return reservations[findIndex(reservations, id)]


def checkClient(r: Reservation, previous: Reservation | None = None) -> None:
    """RN-4: the client must exist when booking or when the reservation changes client."""
    if previous is None or previous.client_id != r.client_id:
        get_user_or_404(r.client_id)


def checkService(r: Reservation, previous: Reservation | None = None) -> None:
    """The service must exist (404) and be active for new bookings (400, CA-6 of spec 003).

    Existing reservations of a service deactivated later can still be edited or cancelled.
    """
    service = getService(r.service_id)

    if not service.is_active and (previous is None or previous.service_id != r.service_id):
        raise HTTPException(status_code=400, detail="Service is not active")


def isRescheduled(r: Reservation, previous: Reservation | None) -> bool:
    if previous is None:
        return True

    return (previous.reservation_date, previous.starts_at, previous.ends_at, previous.service_id) != (
        r.reservation_date, r.starts_at, r.ends_at, r.service_id)


def checkSchedule(r: Reservation) -> None:
    """RN-7 (opening days/hours, no past bookings) and RN-8 (exact service duration)."""
    if r.reservation_date.weekday() in CLOSED_WEEKDAYS:
        raise HTTPException(status_code=400, detail="VinylLab is closed on Sundays")

    if r.starts_at < OPENING_TIME or r.ends_at > CLOSING_TIME:
        raise HTTPException(status_code=400, detail="Reservation must be between 10:00 and 20:00")

    if datetime.combine(r.reservation_date, r.starts_at) < now():
        raise HTTPException(status_code=400, detail="Reservation cannot start in the past")

    duration = (datetime.combine(r.reservation_date, r.ends_at)
                - datetime.combine(r.reservation_date, r.starts_at)).total_seconds() / 60
    expected = getService(r.service_id).duration_minutes
    if duration != expected:
        raise HTTPException(status_code=400, detail=f"Reservation must last {expected} minutes")


def checkSlot(reservations: list[Reservation], r: Reservation) -> None:
    if r.starts_at >= r.ends_at:
        raise HTTPException(status_code=400, detail="Invalid time range")

    if r.status not in ACTIVE_STATUSES:
        return

    # RN-6: single studio, so two active reservations can't overlap, whatever the service.
    for other in reservations:
        if (other.id != r.id
                and other.status in ACTIVE_STATUSES
                and other.reservation_date == r.reservation_date
                and r.starts_at < other.ends_at
                and other.starts_at < r.ends_at):
            raise HTTPException(status_code=409, detail="Slot not available")


def validateReservation(reservations: list[Reservation], r: Reservation, previous: Reservation | None = None) -> None:
    checkClient(r, previous)
    checkService(r, previous)

    if r.starts_at >= r.ends_at:
        raise HTTPException(status_code=400, detail="Invalid time range")

    if isRescheduled(r, previous):
        checkSchedule(r)

    checkSlot(reservations, r)


def insertReservation(r: Reservation) -> Reservation:
    reservations = readReservations()

    r.id = max((other.id for other in reservations), default=0) + 1
    validateReservation(reservations, r)

    reservations.append(r)
    saveReservations(reservations)
    return r


def updateReservation(id: int, r: Reservation) -> Reservation:
    reservations = readReservations()
    index = findIndex(reservations, id)

    r.id = id
    validateReservation(reservations, r, previous=reservations[index])

    reservations[index] = r
    saveReservations(reservations)
    return r


def deleteReservation(id: int) -> None:
    reservations = readReservations()
    reservations.pop(findIndex(reservations, id))
    saveReservations(reservations)
