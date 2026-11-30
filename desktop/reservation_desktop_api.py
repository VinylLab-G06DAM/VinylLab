from datetime import date

from fastapi import FastAPI, Query

from models.reservation import (
    Reservation,
    deleteReservation,
    filterReservations,
    getReservation,
    insertReservation,
    updateReservation,
)

app = FastAPI(title="VinylLab Desktop - Reservations API")

NOT_FOUND = {404: {"description": "Reservation, client or service not found"}}
WRITE_ERRORS = {
    **NOT_FOUND,
    400: {"description": "Invalid time range, closed day/hours, past date, wrong duration or inactive service"},
    409: {"description": "Slot not available"},
}


#TEST
@app.get("/")
def introduction() -> dict:
    return {"message": "VinylLab Desktop - Reservations API"}


#GET
@app.get("/getreservations")
def getAll(
    reservation_date: date | None = Query(default=None, alias="date"),
    client_id: int | None = None,
) -> list[Reservation]:
    """Daily agenda: optional filters by date (YYYY-MM-DD) and client (RF-3)."""
    return filterReservations(reservation_date, client_id)


@app.get("/getreservations/{id}", responses=NOT_FOUND)
def getOne(id: int) -> Reservation:
    return getReservation(id)


#POST
@app.post("/postreservation", status_code=201, responses=WRITE_ERRORS)
def postReservation(r: Reservation) -> Reservation:
    return insertReservation(r)


#PUT
@app.put("/putreservation/{id}", responses=WRITE_ERRORS)
def putReservation(id: int, r: Reservation) -> Reservation:
    return updateReservation(id, r)


#DELETE
@app.delete("/deletereservation/{id}", responses=NOT_FOUND)
def removeReservation(id: int) -> dict:
    deleteReservation(id)
    return {"message": "Reservation deleted"}
