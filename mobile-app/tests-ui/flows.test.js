import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import App from "../App";
import AccountScreen from "../src/AccountScreen";
import ReservationScreen from "../src/ReservationScreen";
import { fetchCatalog } from "../src/catalogApi";
import { cancelReservation, createReservation, getProfile, listReservations, login, register, updateProfile } from "../src/personalApi";

jest.mock("expo-font", () => ({ useFonts: () => [true] }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/catalogApi", () => ({ fetchCatalog: jest.fn() }));
jest.mock("../src/personalApi", () => ({
  login: jest.fn(), register: jest.fn(), getProfile: jest.fn(), updateProfile: jest.fn(),
  changePassword: jest.fn(), listReservations: jest.fn(), createReservation: jest.fn(),
  cancelReservation: jest.fn(),
}));

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

const user = { id: 1, name: "Ana", email: "ana@example.com" };
const services = [{ id: 2, name: "Limpieza", price: 15, duration_minutes: 60 }];
const booking = { id: 4, service_id: 2, reservation_date: "2099-12-05", starts_at: "10:00:00", ends_at: "11:00:00", status: "PENDING" };

test("registro y login guardan la sesión devuelta por la API", async () => {
  const session = { token: "test-token", user };
  const save = jest.fn().mockResolvedValue(undefined);
  register.mockResolvedValue(session.user);
  login.mockResolvedValue(session);
  await render(<AccountScreen session={null} onSaveSession={save} onLogout={jest.fn()} />);
  await fireEvent.press(screen.getByRole("tab", { name: "Crear una cuenta" }));
  expect(screen.getByRole("tab", { name: "Crear una cuenta" }).props.accessibilityState).toEqual({ selected: true });
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Ana");
  await fireEvent.changeText(screen.getByLabelText("Correo electrónico"), "ana@example.com");
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), "test-password");
  await fireEvent.press(screen.getByText("CREAR CUENTA"));
  await screen.findByText("Acepta la política de privacidad y los términos para crear la cuenta.");
  expect(register).not.toHaveBeenCalled();
  const acceptance = screen.getByRole("checkbox", { name: "Acepto la política de privacidad y los términos del servicio" });
  await fireEvent.press(acceptance);
  expect(acceptance.props.accessibilityState).toEqual({ checked: true });
  await fireEvent.press(screen.getByText("CREAR CUENTA"));
  await waitFor(() => expect(register).toHaveBeenCalledWith({
    name: "Ana", email: "ana@example.com", password: "test-password", phone: null,
  }));
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), "test-password");
  await fireEvent.press(screen.getByText("INICIAR SESIÓN"));
  await waitFor(() => expect(save).toHaveBeenCalledWith(session));
}, 15000);

test("muestra un conflicto, permite reservar otra hora y cancelar desde la lista", async () => {
  const session = { token: "test-token", user: { id: 1 } };
  fetchCatalog.mockResolvedValue(services);
  listReservations.mockResolvedValueOnce([]).mockResolvedValueOnce([booking])
    .mockResolvedValue([{ ...booking, status: "CANCELLED" }]);
  createReservation.mockRejectedValueOnce(new Error("La franja ya está ocupada. Elige otra hora."))
    .mockResolvedValue(booking);
  cancelReservation.mockResolvedValue({ ...booking, status: "CANCELLED" });
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await render(<ReservationScreen session={session} selectedServiceId={2} onOpenAccount={jest.fn()} />);
  await screen.findByText(/Limpieza/);
  await fireEvent.changeText(screen.getByLabelText("Fecha"), booking.reservation_date);
  await fireEvent.press(screen.getByText("CONTINUAR A HORA"));
  await fireEvent.changeText(screen.getByLabelText("Hora de inicio"), "11:00");
  await fireEvent.press(screen.getByText("REVISAR RESERVA"));
  await fireEvent.press(screen.getByText("CONFIRMAR RESERVA"));
  const conflict = await screen.findByText("La franja ya está ocupada. Elige otra hora.");
  expect(conflict.props.accessibilityRole).toBe("alert");
  expect(conflict.props.accessibilityLiveRegion).toBe("assertive");
  await fireEvent.press(screen.getByText("CAMBIAR HORA"));
  await fireEvent.changeText(screen.getByLabelText("Hora de inicio"), "10:00");
  await fireEvent.press(screen.getByText("REVISAR RESERVA"));
  await fireEvent.press(screen.getByText("CONFIRMAR RESERVA"));
  const created = await screen.findByText("Reserva creada. Estado: pendiente.");
  expect(created.props.accessibilityLiveRegion).toBe("polite");
  expect(createReservation).toHaveBeenLastCalledWith(session, {
    service_id: 2, reservation_date: booking.reservation_date, starts_at: "10:00:00", ends_at: "11:00:00",
  });
  await fireEvent.press(await screen.findByRole("button", { name: "Cancelar reserva de Limpieza" }));
  expect(alert.mock.calls[0][2][0].onPress).toEqual(expect.any(Function));
  expect(alert.mock.calls[0][3]).toMatchObject({ cancelable: true, onDismiss: expect.any(Function) });
  await act(() => alert.mock.calls[0][2][0].onPress());
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar reserva de Limpieza" }));
  await act(() => alert.mock.calls[1][2][1].onPress());
  expect(cancelReservation).toHaveBeenCalledWith(session, booking);
  await screen.findByText("No tienes reservas próximas.");
  expect((await screen.findByText("Reserva cancelada.")).props.accessibilityLiveRegion).toBe("polite");
  await fireEvent.press(screen.getByRole("tab", { name: "HISTORIAL" }));
  await screen.findByText(/Cancelada/);
  expect(getProfile).not.toHaveBeenCalled();
});

test("expone el estado de carga de reservas como anuncio ocupado", async () => {
  const session = { token: "test-token", user: { id: 1 } };
  let resolveReservations;
  let resolveServices;
  listReservations.mockReturnValue(new Promise((resolve) => { resolveReservations = resolve; }));
  fetchCatalog.mockReturnValue(new Promise((resolve) => { resolveServices = resolve; }));
  await render(<ReservationScreen session={session} onOpenAccount={jest.fn()} />);
  const loading = screen.getByLabelText("Cargando reservas");
  expect(loading.props.accessibilityLiveRegion).toBe("polite");
  expect(loading.props.accessibilityState).toEqual({ busy: true });
  await act(async () => {
    resolveReservations([]);
    resolveServices(services);
  });
  await screen.findByText("No tienes reservas próximas.");
});

test("consulta y guarda el perfil, y pide volver a entrar si la sesión caduca", async () => {
  const session = { token: "test-token", user };
  const save = jest.fn().mockResolvedValue(undefined);
  const logout = jest.fn().mockResolvedValue(undefined);
  getProfile.mockResolvedValue(user);
  updateProfile.mockResolvedValueOnce({ ...user, name: "Ana María" }).mockRejectedValueOnce({
    sessionExpired: true, message: "Vuelve a iniciar sesión.",
  });
  await render(<AccountScreen session={session} onSaveSession={save} onLogout={logout} />);
  await fireEvent.changeText(await screen.findByLabelText("Nombre"), "Ana María");
  await fireEvent.press(screen.getByRole("button", { name: "GUARDAR PERFIL" }));
  await screen.findByText("Perfil actualizado.");
  expect(save).toHaveBeenCalledWith({ ...session, user: { ...user, name: "Ana María" } }, "test-token");
  await fireEvent.press(screen.getByRole("button", { name: "GUARDAR PERFIL" }));
  expect(logout).toHaveBeenCalledWith("test-token", "Vuelve a iniciar sesión.");
});

test("un invitado consulta ambos catálogos y conserva el servicio elegido al iniciar sesión", async () => {
  const record = { id: 1, name: "Azul Profundo", author: "Marta Salas", price: 28, stock: 0, genre: "Jazz" };
  fetchCatalog.mockImplementation(async (kind, id) => {
    const items = kind === "vinyls" ? [record] : services;
    return id == null ? items : items[0];
  });
  login.mockResolvedValue({ token: "test-token", user });
  listReservations.mockResolvedValue([]);
  await render(<App />);
  await fireEvent.press(screen.getByRole("tab", { name: "DISCOS" }));
  const search = await screen.findByLabelText("Buscar por disco o artista");
  await fireEvent.changeText(search, "Otro disco");
  await screen.findByText("No encontramos discos con esos filtros.");
  await fireEvent.changeText(search, "Marta");
  await fireEvent.press(await screen.findByRole("button", { name: /Ver Azul Profundo, Marta Salas, 28\s*€, agotado/ }));
  await screen.findByRole("header", { name: "Azul Profundo" });
  await fireEvent.press(screen.getByRole("tab", { name: "SERVICIOS" }));
  await fireEvent.press(await screen.findByRole("button", { name: /Ver Limpieza, 60 min, 15\s*€/ }));
  await fireEvent.press(await screen.findByRole("button", { name: "ELEGIR DÍA Y HORA" }));
  await screen.findByText("Inicia sesión para consultar o crear tus reservas.");
  expect(fetchCatalog.mock.calls.map(([kind, id]) => [kind, id])).toEqual([
    ["vinyls", null], ["vinyls", 1], ["services", null], ["services", 2],
  ]);
  await fireEvent.press(screen.getByRole("button", { name: "INICIAR SESIÓN" }));
  await fireEvent.changeText(screen.getByLabelText("Correo electrónico"), user.email);
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), "test-password");
  await fireEvent.press(screen.getByRole("button", { name: "INICIAR SESIÓN" }));
  await screen.findByText(/Limpieza · 60 min/);
  expect(listReservations).toHaveBeenCalledWith({ token: "test-token", user }, expect.anything());
}, 15000);
