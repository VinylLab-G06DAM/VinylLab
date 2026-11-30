from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException

from models.auth import get_current_user, require_auth_configuration, require_own_user
from models.reservation import Reservation, insertReservation, readReservations, updateReservation
from models.user import UserRecord

app = FastAPI(title="VinylLab Mobile - Reservations API", lifespan=require_auth_configuration)

NOT_FOUND = {404: {"description": "Client, reservation or service not found"}}
WRITE_ERRORS = {
    **NOT_FOUND,
    400: {"description": "Invalid time range, closed day/hours, past date, wrong duration or inactive service"},
    409: {"description": "Slot not available"},
}


#TEST
@app.get("/")
def introduction() -> dict:
    return {"message": "VinylLab Mobile - Reservations API"}


#GET
@app.get("/getreservations", responses=NOT_FOUND)
def getMine(client_id: int, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> list[Reservation]:
    require_own_user(client_id, current_user)
    return [r for r in readReservations() if r.client_id == client_id]


#POST
@app.post("/postreservation", status_code=201, responses=WRITE_ERRORS)
def postReservation(r: Reservation, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Reservation:
    require_own_user(r.client_id, current_user)

    # A client can't create an already confirmed or finished reservation.
    r.status = "PENDING"
    return insertReservation(r)


#PUT
@app.put(
    "/putreservation/{id}",
    responses={**WRITE_ERRORS, 403: {"description": "Reservation belongs to another client"}},
)
def putReservation(id: int, r: Reservation, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Reservation:
    for current in readReservations():
        if current.id == id:
            if current.client_id != current_user.id or r.client_id != current_user.id:
                raise HTTPException(status_code=403, detail="Reservation belongs to another client")

            if current.status not in ("PENDING", "CONFIRMED"):
                raise HTTPException(status_code=400, detail="Reservation can no longer be changed")

            # The client can only keep the current status or cancel.
            if r.status not in (current.status, "CANCELLED"):
                raise HTTPException(status_code=400, detail="Status can only be changed to CANCELLED")

            if r.model_dump(exclude={"id", "status"}) != current.model_dump(exclude={"id", "status"}):
                raise HTTPException(status_code=400, detail="Mobile clients can only cancel a reservation")

            return updateReservation(id, r)

    raise HTTPException(status_code=404, detail="Reservation not found")
