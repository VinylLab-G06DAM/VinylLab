import React from "react";
import { Alert, AppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import App from "../App";
import AccountScreen from "../src/AccountScreen";
import CartScreen from "../src/CartScreen";
import CatalogScreen from "../src/CatalogScreen";
import OrderScreen from "../src/OrderScreen";
import RentalScreen from "../src/RentalScreen";
import ReservationScreen from "../src/ReservationScreen";
import { removeCartItem, setCartQuantity } from "../src/cart";
import { fetchCatalog } from "../src/catalogApi";
import { cancelOrder, createOrder, createPaymentSession, getOrder, listOrders } from "../src/orderApi";
import { cancelReservation, createReservation, getProfile, listReservations, login, register, updateProfile } from "../src/personalApi";
import { cancelRental, createRental, listRentals } from "../src/rentalApi";
import { shopDateAndTime } from "../src/bookingTime";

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
jest.mock("../src/orderApi", () => ({
  createOrder: jest.fn(), createPaymentSession: jest.fn(), createCheckoutKey: jest.fn(() => "android-ui-key"),
  listOrders: jest.fn(), getOrder: jest.fn(), cancelOrder: jest.fn(),
}));
jest.mock("../src/rentalApi", () => ({
  createRental: jest.fn(), listRentals: jest.fn(), cancelRental: jest.fn(),
  createRentalKey: jest.fn(() => "android-ui-rental-key"),
}));

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

const user = { id: 1, name: "Ana", email: "ana@example.com" };
const services = [{
  id: 2, name: "Limpieza", price: 15, duration_minutes: 60,
  description: "Limpieza profunda y revisión visual del vinilo.",
}];
const booking = {
  id: 4, service_id: 2, reservation_date: "2099-12-05", starts_at: "10:00:00", ends_at: "11:00:00",
  status: "PENDING", notes: "Dos discos con polvo acumulado.",
};
const vinyl = { id: 7, name: "Azul Profundo", author: "Marta Salas", price: 28, stock: 3, genre: "Jazz" };
const rentalVinyl = { ...vinyl, rental_price: 5, rental_days: 7, rental_available: true };
const rental = {
  id: 51, client_id: user.id, vinyl_id: vinyl.id, vinyl_name: vinyl.name, price: 5, rental_days: 7,
  status: "RESERVED", hold_expires_at: "2099-12-07T10:00:00Z", created_at: "2099-12-05T10:00:00Z",
};
const sampleOrder = {
  id: 41, client_id: user.id, idempotency_key: "android-ui-order-41",
  delivery_method: "SHIPPING", payment_method: "ONLINE",
  fulfillment_status: "PREPARING", payment_status: "PAID",
  subtotal: 56, shipping_cost: 5, total: 61,
  shipping_address: {
    name: "Ana Pérez", address: "Carrer de la Música 1", postal_code: "08001", city: "Barcelona",
    province: "Barcelona", phone: "600000000", country: "ES",
  },
  created_at: "2026-12-05T10:00:00Z", updated_at: "2026-12-05T10:00:00Z",
  lines: [{ id: 71, vinyl_id: vinyl.id, vinyl_name: vinyl.name, quantity: 2, unit_price: 28, line_total: 56 }],
};

function CartHarness({ initialItems, session, onSessionExpired = jest.fn() }) {
  const [items, setItems] = React.useState(initialItems);
  return <CartScreen items={items} session={session} checkoutKey="android-ui-key" initialNotice="Añadido a la cesta."
    onClearNotice={jest.fn()} onUpdateQuantity={(id, quantity) => setItems((current) => setCartQuantity(current, id, quantity))}
    onRemove={(id) => setItems((current) => removeCartItem(current, id))} onReconcile={setItems}
    onBrowse={jest.fn()} onOpenAccount={jest.fn()} onSessionExpired={onSessionExpired}
    onOrderComplete={() => setItems([])} />;
}

function OrderHarness({ session, onSessionExpired = jest.fn() }) {
  const [selectedId, setSelectedId] = React.useState(null);
  return <OrderScreen session={session} selectedId={selectedId} onSelect={setSelectedId}
    onOpenAccount={jest.fn()} onSessionExpired={onSessionExpired} />;
}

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
  const minimumDate = shopDateAndTime().slice(0, 10);
  const selectable = new Date(`${minimumDate}T00:00:00Z`);
  while (selectable.getUTCDay() === 0) selectable.setUTCDate(selectable.getUTCDate() + 1);
  const selectedDate = selectable.toISOString().slice(0, 10);
  if (selectedDate.slice(0, 7) !== minimumDate.slice(0, 7)) {
    await fireEvent.press(screen.getByRole("button", { name: "Mes siguiente" }));
  }
  const spokenDate = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", dateStyle: "long" }).format(selectable);
  const day = screen.getByRole("button", { name: spokenDate });
  expect(day.props.accessibilityState.disabled).toBe(false);
  await fireEvent.press(day);
  expect(day.props.accessibilityState.selected).toBe(true);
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
    service_id: 2, reservation_date: selectedDate, starts_at: "10:00:00", ends_at: "11:00:00",
  });
  await fireEvent.press(await screen.findByRole("button", { name: "Ver detalle de reserva de Limpieza" }));
  await screen.findByRole("header", { name: "DETALLE DE RESERVA" });
  screen.getByText("RESERVA #4");
  screen.getByText("SERVICIO RESERVADO");
  screen.getByText("HORARIO");
  screen.getByText("10:00–11:00");
  screen.getByText("DURACIÓN");
  screen.getByText("60 min");
  screen.getByText(/15,00\s*€/);
  screen.getByText("Limpieza profunda y revisión visual del vinilo.");
  screen.getByText("Dos discos con polvo acumulado.");
  await fireEvent.press(screen.getByRole("button", { name: "VOLVER A MIS RESERVAS" }));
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
  await fireEvent.press(screen.getByRole("button", { name: "Ver detalle de reserva de Limpieza" }));
  await screen.findByRole("header", { name: "DETALLE DE RESERVA" });
  expect(screen.getAllByText("Cancelada")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Cancelar reserva de Limpieza" })).toBeNull();
  expect(getProfile).not.toHaveBeenCalled();
});

test("actualiza el stock mientras la ficha del disco está abierta", async () => {
  const previousState = AppState.currentState;
  jest.useFakeTimers();

  try {
    AppState.currentState = "active";
    fetchCatalog.mockResolvedValueOnce({ ...vinyl, stock: 4 }).mockResolvedValueOnce({ ...vinyl, stock: 2 });
    const view = await render(<CatalogScreen kind="vinyls" selectedId={vinyl.id} />);
    expect(screen.getByText("4 ejemplares disponibles")).toBeTruthy();

    await act(async () => { await jest.advanceTimersByTimeAsync(10000); });
    expect(screen.getByText("2 ejemplares disponibles")).toBeTruthy();

    await view.unmount();
    await act(async () => { await jest.advanceTimersByTimeAsync(10000); });
    expect(fetchCatalog).toHaveBeenCalledTimes(2);
  } finally {
    AppState.currentState = previousState;
    jest.useRealTimers();
  }
});

test("reserva un alquiler desde la ficha y permite consultarlo y cancelarlo", async () => {
  const session = { token: "test-token", user };
  fetchCatalog.mockResolvedValue(rentalVinyl);
  createRental.mockResolvedValue(rental);
  listRentals.mockResolvedValue([rental]);
  cancelRental.mockResolvedValue({ ...rental, status: "CANCELLED" });
  const openRentals = jest.fn();
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});

  await render(<CatalogScreen kind="vinyls" selectedId={vinyl.id} onSelect={jest.fn()} onReserve={jest.fn()}
    onAddToCart={jest.fn()} onOpenCart={jest.fn()} cartItems={[]} session={session}
    onOpenAccount={jest.fn()} onSessionExpired={jest.fn()} onOpenRentals={openRentals} />);
  await screen.findByRole("header", { name: vinyl.name });
  await fireEvent.press(screen.getByRole("radio", { name: /ALQUILER/ }));
  await fireEvent.press(screen.getByRole("button", { name: "RESERVAR ALQUILER" }));
  expect(createRental).toHaveBeenCalledWith(session, vinyl.id, "android-ui-rental-key");
  expect((await screen.findByText(/Alquiler reservado durante 48 h/)).props.accessibilityLiveRegion).toBe("polite");
  await fireEvent.press(screen.getByRole("button", { name: "VER MIS ALQUILERES" }));
  expect(openRentals).toHaveBeenCalledTimes(1);

  await render(<RentalScreen session={session} onOpenAccount={jest.fn()} onSessionExpired={jest.fn()} />);
  await screen.findByText("Pendiente de recogida · 7 días");
  await fireEvent.press(screen.getByRole("button", { name: `Cancelar alquiler de ${vinyl.name}` }));
  await act(async () => alert.mock.calls[0][2][1].onPress());
  expect(cancelRental).toHaveBeenCalledWith(session, rental.id);
  await screen.findByText("Alquiler cancelado. El ejemplar vuelve a estar disponible.");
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

test("los discos destacados de Inicio abren el catálogo real", async () => {
  fetchCatalog.mockImplementation(async (kind, id) => kind === "vinyls" ? (id == null ? [vinyl] : vinyl) : services);
  await render(<App />);

  screen.getByRole("header", { name: "DISCOS DESTACADOS" });
  screen.getByText("CATÁLOGO FÍSICO");
  const highlight = screen.getByRole("button", {
    name: "Ver disco destacado Azul Profundo, Marta Salas, 28 € · Alq. 5 €, Disponible",
  });
  await fireEvent.press(highlight);

  await screen.findByLabelText("Buscar por disco o artista");
  expect(fetchCatalog).toHaveBeenCalledWith("vinyls", null, expect.anything());
});

test("añade un vinilo a la cesta desde su ficha y permite volver a abrirla", async () => {
  fetchCatalog.mockImplementation(async (kind, id) => {
    if (kind !== "vinyls") return services;
    return id == null ? [vinyl] : vinyl;
  });
  await render(<App />);
  await fireEvent.press(screen.getByRole("tab", { name: "DISCOS" }));
  await fireEvent.press(await screen.findByRole("button", { name: /Ver Azul Profundo/ }));
  await fireEvent.press(await screen.findByRole("button", { name: "AÑADIR A LA CESTA" }));
  await screen.findByRole("header", { name: "CESTA" });
  await screen.findByText("Azul Profundo se ha añadido a la cesta.");
  await fireEvent.press(screen.getByRole("button", { name: "SEGUIR COMPRANDO" }));
  await screen.findByLabelText("Buscar por disco o artista");
  await fireEvent.press(screen.getByRole("button", { name: "VER CESTA · 1" }));
  await screen.findByRole("button", { name: "Quitar Azul Profundo de la cesta" });
}, 15000);

test("compra con envío, actualiza cantidades y muestra los importes devueltos por la API", async () => {
  const session = { token: "test-token", user };
  const initialItems = [{
    vinyl_id: vinyl.id, name: vinyl.name, author: vinyl.author, unit_price: vinyl.price,
    available_stock: vinyl.stock, quantity: 1,
  }];
  fetchCatalog.mockResolvedValue(vinyl);
  createOrder.mockResolvedValue({
    id: 12, client_id: user.id, delivery_method: "SHIPPING", payment_method: "ONLINE",
    subtotal: 56, shipping_cost: 5, total: 61,
    lines: [{ vinyl_id: vinyl.id, quantity: 2, unit_price: 28, line_total: 56 }],
  });
  createPaymentSession.mockResolvedValue({
    order_id: 12, publishable_key: "pk_test_ui", client_secret: "pi_secret", expires_at: "2099-12-05T12:00:00Z",
  });
  await render(<CartHarness initialItems={initialItems} session={session} />);
  await waitFor(() => expect(screen.queryByLabelText("Actualizando stock y precios")).toBeNull());
  await fireEvent.press(screen.getByRole("button", { name: `Añadir una unidad de ${vinyl.name}` }));
  await fireEvent.press(screen.getByRole("button", { name: "CONTINUAR A ENTREGA" }));
  await fireEvent.press(screen.getByText("Envío a España"));
  await fireEvent.changeText(screen.getByLabelText("Nombre y apellidos"), "Ana Pérez");
  await fireEvent.changeText(screen.getByLabelText("Dirección"), "Carrer de la Música 1");
  await fireEvent.changeText(screen.getByLabelText("Código postal"), "08001");
  await fireEvent.changeText(screen.getByLabelText("Población"), "Barcelona");
  await fireEvent.changeText(screen.getByLabelText("Provincia"), "Barcelona");
  await fireEvent.changeText(screen.getByLabelText("Teléfono"), "600000000");
  await fireEvent.press(screen.getByRole("button", { name: "CONFIRMAR PEDIDO" }));
  const success = await screen.findByText("Pedido creado correctamente.");
  expect(success.props.accessibilityLiveRegion).toBe("polite");
  expect(createOrder).toHaveBeenCalledWith(session, {
    idempotency_key: "android-ui-key",
    items: [{ vinyl_id: vinyl.id, quantity: 2 }],
    delivery_method: "SHIPPING",
    payment_method: "ONLINE",
    shipping_address: {
      name: "Ana Pérez", address: "Carrer de la Música 1", postal_code: "08001", city: "Barcelona",
      province: "Barcelona", phone: "600000000", country: "ES",
    },
  });
  expect(createPaymentSession).toHaveBeenCalledWith(session, 12);
  screen.getByText(/Productos: 56,00\s*€/);
  screen.getByText(/Envío: 5,00\s*€/);
  screen.getByText(/Total: 61,00\s*€/);
}, 15000);

test("un conflicto de stock conserva la cesta, actualiza el límite y reintenta con la misma clave", async () => {
  const session = { token: "test-token", user };
  const initialItems = [{
    vinyl_id: vinyl.id, name: vinyl.name, author: vinyl.author, unit_price: vinyl.price,
    available_stock: 2, quantity: 2,
  }];
  fetchCatalog.mockResolvedValueOnce({ ...vinyl, stock: 2 }).mockResolvedValue({ ...vinyl, stock: 1 });
  createOrder.mockRejectedValueOnce(Object.assign(new Error("El stock ha cambiado: queda 1 unidad."), {
    stockConflict: true, vinylId: vinyl.id, available: 1,
  })).mockResolvedValue({
    id: 13, client_id: user.id, delivery_method: "PICKUP", payment_method: "IN_STORE",
    subtotal: 28, shipping_cost: 0, total: 28,
    lines: [{ vinyl_id: vinyl.id, quantity: 1, unit_price: 28, line_total: 28 }],
  });
  await render(<CartHarness initialItems={initialItems} session={session} />);
  await waitFor(() => expect(screen.queryByLabelText("Actualizando stock y precios")).toBeNull());
  await fireEvent.press(screen.getByRole("button", { name: "CONTINUAR A ENTREGA" }));
  await fireEvent.press(screen.getByRole("button", { name: "CONFIRMAR PEDIDO" }));
  await screen.findByText("El stock ha cambiado: queda 1 unidad.");
  await screen.findByText(/stock disponible ahora es 1/);
  await fireEvent.press(screen.getByRole("button", { name: `Quitar una unidad de ${vinyl.name}` }));
  await fireEvent.press(screen.getByRole("button", { name: "CONTINUAR A ENTREGA" }));
  await fireEvent.press(screen.getByRole("button", { name: "CONFIRMAR PEDIDO" }));
  await screen.findByText("Pedido creado correctamente.");
  expect(createOrder).toHaveBeenCalledTimes(2);
  expect(createOrder.mock.calls.map(([, body]) => body.idempotency_key)).toEqual(["android-ui-key", "android-ui-key"]);
  expect(createOrder.mock.calls[1][1].items).toEqual([{ vinyl_id: vinyl.id, quantity: 1 }]);
  expect(createPaymentSession).not.toHaveBeenCalled();
}, 15000);

test("una sesión caducada vuelve al acceso y recupera la misma cesta al autenticarse", async () => {
  const expiredSession = { token: "expired-token", user };
  const renewedSession = { token: "renewed-token", user };
  SecureStore.getItemAsync.mockResolvedValueOnce(JSON.stringify(expiredSession));
  fetchCatalog.mockImplementation(async (kind, id) => kind === "vinyls" ? (id == null ? [vinyl] : vinyl) : services);
  login.mockResolvedValue(renewedSession);
  createOrder.mockRejectedValueOnce(Object.assign(
    new Error("La sesión ha caducado. Inicia sesión para continuar con la cesta."), { sessionExpired: true },
  )).mockResolvedValue({
    id: 14, client_id: user.id, delivery_method: "PICKUP", payment_method: "IN_STORE",
    subtotal: 28, shipping_cost: 0, total: 28,
    lines: [{ vinyl_id: vinyl.id, quantity: 1, unit_price: 28, line_total: 28 }],
  });
  await render(<App />);
  await screen.findByText(/HOLA,/);
  await fireEvent.press(screen.getByRole("tab", { name: "DISCOS" }));
  await fireEvent.press(await screen.findByRole("button", { name: /Ver Azul Profundo/ }));
  await fireEvent.press(screen.getByRole("button", { name: "AÑADIR A LA CESTA" }));
  await waitFor(() => expect(screen.queryByLabelText("Actualizando stock y precios")).toBeNull());
  await fireEvent.press(screen.getByRole("button", { name: "CONTINUAR A ENTREGA" }));
  await fireEvent.press(screen.getByRole("button", { name: "CONFIRMAR PEDIDO" }));
  await screen.findByText("La sesión ha caducado. Inicia sesión para continuar con la cesta.");
  await fireEvent.changeText(screen.getByLabelText("Correo electrónico"), user.email);
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), "test-password");
  await fireEvent.press(screen.getByRole("button", { name: "INICIAR SESIÓN" }));
  await screen.findByRole("header", { name: "CESTA" });
  await waitFor(() => expect(screen.queryByLabelText("Actualizando stock y precios")).toBeNull());
  await fireEvent.press(screen.getByRole("button", { name: "CONTINUAR A ENTREGA" }));
  await fireEvent.press(screen.getByRole("button", { name: "CONFIRMAR PEDIDO" }));
  await screen.findByText("Pedido creado correctamente.");
  expect(createOrder.mock.calls.map(([, body]) => body.idempotency_key)).toEqual(["android-ui-key", "android-ui-key"]);
  expect(createOrder.mock.calls[1][0]).toEqual(renewedSession);
}, 15000);

test("lista, abre y cancela un pedido mostrando preparación, pago y reembolso", async () => {
  const session = { token: "test-token", user };
  const refunded = {
    ...sampleOrder, id: 42, idempotency_key: "android-ui-order-42", fulfillment_status: "CANCELLED",
    payment_status: "REFUNDED", created_at: "2026-12-04T10:00:00Z",
  };
  listOrders.mockResolvedValue([refunded, sampleOrder]);
  getOrder.mockImplementation(async (_session, id) => id === refunded.id ? refunded : sampleOrder);
  cancelOrder.mockResolvedValue({ ...sampleOrder, fulfillment_status: "CANCELLED", payment_status: "REFUND_PENDING" });
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await render(<OrderHarness session={session} />);

  await screen.findByText("PEDIDO #41");
  screen.getByText("Pago: Reembolso confirmado");
  await fireEvent.press(screen.getByRole("button", { name: /Abrir pedido 41/ }));
  await screen.findByRole("header", { name: "PEDIDO #41" });
  screen.getByText("En preparación");
  screen.getByText("Pagado");
  screen.getByText(vinyl.name);
  screen.getByText(/Productos: 56,00\s*€/);
  screen.getByText(/Envío: 5,00\s*€/);
  screen.getByText(/Total: 61,00\s*€/);
  screen.getByText("Envío a España");
  screen.getByText("Pago online");

  await fireEvent.press(screen.getByRole("button", { name: "CANCELAR PEDIDO" }));
  expect(alert).toHaveBeenCalledWith("Cancelar pedido", "¿Quieres cancelar el pedido #41?", expect.any(Array),
    expect.objectContaining({ cancelable: true, onDismiss: expect.any(Function) }));
  await act(async () => alert.mock.calls[0][2][1].onPress());
  expect(cancelOrder).toHaveBeenCalledWith(session, 41);
  const success = await screen.findByText("Pedido cancelado. Reembolso solicitado.");
  expect(success.props.accessibilityLiveRegion).toBe("polite");
  screen.getByText("Reembolso solicitado. Pendiente de confirmación de Stripe.");
  expect(screen.queryByRole("button", { name: "CANCELAR PEDIDO" })).toBeNull();
}, 15000);

test("anuncia la carga y el historial vacío de pedidos", async () => {
  const session = { token: "test-token", user };
  let resolveOrders;
  listOrders.mockReturnValue(new Promise((resolve) => { resolveOrders = resolve; }));
  await render(<OrderHarness session={session} />);
  const loading = screen.getByLabelText("Cargando pedidos");
  expect(loading.props.accessibilityLiveRegion).toBe("polite");
  expect(loading.props.accessibilityState).toEqual({ busy: true });
  await act(async () => resolveOrders([]));
  const empty = await screen.findByText("Todavía no tienes pedidos.");
  expect(empty.props.accessibilityLiveRegion).toBe("polite");
});
