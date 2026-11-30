import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AccountScreen from "../src/AccountScreen";
import ReservationScreen from "../src/ReservationScreen";
import { fetchCatalog } from "../src/catalogApi";
import { createReservation, getProfile, listReservations, login, register } from "../src/personalApi";

jest.mock("../src/catalogApi", () => ({ fetchCatalog: jest.fn() }));
jest.mock("../src/personalApi", () => ({
  login: jest.fn(), register: jest.fn(), getProfile: jest.fn(), updateProfile: jest.fn(),
  changePassword: jest.fn(), listReservations: jest.fn(), createReservation: jest.fn(),
  cancelReservation: jest.fn(),
}));

beforeEach(() => jest.clearAllMocks());

test("registro y login guardan la sesión devuelta por la API", async () => {
  const session = { token: "test-token", user: { id: 1, name: "Ana", email: "ana@example.com" } };
  const save = jest.fn().mockResolvedValue(undefined);
  register.mockResolvedValue(session.user);
  login.mockResolvedValue(session);
  await render(<AccountScreen session={null} onSaveSession={save} onLogout={jest.fn()} />);
  await fireEvent.press(screen.getByText("Crear una cuenta"));
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Ana");
  await fireEvent.changeText(screen.getByLabelText("Correo electrónico"), "ana@example.com");
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), "test-password");
  await fireEvent.press(screen.getByText("CREAR CUENTA"));
  await waitFor(() => expect(register).toHaveBeenCalledWith({
    name: "Ana", email: "ana@example.com", password: "test-password", phone: null,
  }));
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), "test-password");
  await fireEvent.press(screen.getByText("INICIAR SESIÓN"));
  await waitFor(() => expect(save).toHaveBeenCalledWith(session));
});

test("reserva un servicio con la duración indicada", async () => {
  const session = { token: "test-token", user: { id: 1 } };
  fetchCatalog.mockResolvedValue([{ id: 2, name: "Limpieza", price: 15, duration_minutes: 60 }]);
  listReservations.mockResolvedValue([]);
  createReservation.mockResolvedValue({ id: 4 });
  await render(<ReservationScreen session={session} selectedServiceId={2} onOpenAccount={jest.fn()} />);
  await screen.findByText("Limpieza");
  await fireEvent.changeText(screen.getByLabelText("Fecha"), "2026-12-05");
  await fireEvent.changeText(screen.getByLabelText("Hora de inicio"), "10:00");
  await fireEvent.press(screen.getByText("CONFIRMAR RESERVA"));
  await waitFor(() => expect(createReservation).toHaveBeenCalledWith(session, {
    service_id: 2, reservation_date: "2026-12-05", starts_at: "10:00:00", ends_at: "11:00:00",
  }));
  expect(getProfile).not.toHaveBeenCalled();
});
