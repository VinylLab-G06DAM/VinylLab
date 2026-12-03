import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, findNodeHandle, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { fetchCatalog } from "./catalogApi";
import { cancelReservation, createReservation, listReservations } from "./personalApi";
import { reservationEnd, shopDateAndTime } from "./bookingTime";
import { color, font, LoadingStatus, PageHeading, styles as layout, Tabs } from "./design";
import styles from "./formStyles";

const statusNames = { PENDING: "Pendiente", CONFIRMED: "Confirmada", CANCELLED: "Cancelada", COMPLETED: "Completada" };
const active = (item) => item.status === "PENDING" || item.status === "CONFIRMED";
const startKey = (item) => `${item.reservation_date}T${item.starts_at}`;
const formats = {
  day: new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", day: "2-digit" }),
  month: new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", month: "short" }),
  spokenDate: new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", dateStyle: "long" }),
};
const price = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

function validateDate(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error("Introduce una fecha con formato AAAA-MM-DD.");
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() !== Number(match[1]) ||
      parsed.getUTCMonth() + 1 !== Number(match[2]) || parsed.getUTCDate() !== Number(match[3])) {
    throw new Error("La fecha no es válida.");
  }
  if (parsed.getUTCDay() === 0) throw new Error("VinylLab cierra los domingos. Elige otra fecha.");
  if (date < shopDateAndTime().slice(0, 10)) throw new Error("Elige una fecha futura.");
}

function Action({ title, onPress, disabled = false, secondary = false, label, controlRef }) {
  return (
    <Pressable ref={controlRef} onPress={onPress} disabled={disabled} accessibilityRole="button"
      accessibilityLabel={label} accessibilityState={{ disabled }}
      style={[secondary ? styles.secondary : styles.button, disabled && styles.disabled]}>
      <Text style={secondary ? styles.secondaryText : styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

function ReservationCard({ item, service, busy, onCancel, cancelControlRef }) {
  const date = new Date(`${item.reservation_date}T00:00:00Z`);
  const name = service?.name || `Servicio #${item.service_id}`;
  return (
    <View style={local.card}>
      <View style={local.dateTile} accessible accessibilityLabel={formats.spokenDate.format(date)}>
        <Text style={local.day}>{formats.day.format(date)}</Text>
        <Text style={layout.caption}>{formats.month.format(date).toUpperCase()}</Text>
      </View>
      <View style={local.cardBody}>
        <Text style={styles.rowTitle}>{name}</Text>
        <Text style={layout.caption}>{item.starts_at.slice(0, 5)}–{item.ends_at.slice(0, 5)} · {statusNames[item.status]}</Text>
        {active(item) && <Action title="Cancelar reserva" label={`Cancelar reserva de ${name}`}
          controlRef={cancelControlRef} secondary disabled={busy} onPress={() => onCancel(item)} />}
      </View>
    </View>
  );
}

function BookingSummary({ label, value }) {
  return (
    <View style={local.summaryRow}>
      <Text style={layout.caption}>{label}</Text>
      <Text style={styles.rowTitle}>{value}</Text>
    </View>
  );
}

export default function ReservationScreen({ session, selectedServiceId, onOpenAccount, onLogout, onBookingFinished }) {
  const [services, setServices] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [serviceId, setServiceId] = useState(selectedServiceId);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [section, setSection] = useState(selectedServiceId == null ? "upcoming" : "new");
  const [bookingStep, setBookingStep] = useState(selectedServiceId == null ? "service" : "date");
  const [attempt, setAttempt] = useState(0);
  const [loadingList, setLoadingList] = useState(Boolean(session));
  const [loadingServices, setLoadingServices] = useState(Boolean(session));
  const [listError, setListError] = useState("");
  const [servicesError, setServicesError] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const writing = useRef(false);
  const cancelControls = useRef(new Map());
  const newReservationControl = useRef(null);
  const focusTimer = useRef(null);

  useEffect(() => () => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, []);

  function focusAfterDialog(resolveControl) {
    if (focusTimer.current) clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => {
      const control = resolveControl();
      const reactTag = control ? findNodeHandle(control) : null;
      if (reactTag) AccessibilityInfo.setAccessibilityFocus(reactTag);
      focusTimer.current = null;
    }, 300);
  }

  async function reportFailure(failure, showError) {
    if (failure.sessionExpired) {
      try {
        await onLogout(session.token, failure.message);
        return;
      } catch {
        showError("La sesión ha caducado. Abre Perfil para cerrar sesión e inténtalo de nuevo.");
        return;
      }
    }
    showError(failure.message);
  }

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    setLoadingList(true);
    setLoadingServices(true);
    setListError("");
    setServicesError("");
    listReservations(session, controller.signal).then((items) => {
      if (!controller.signal.aborted) setReservations(items);
    }).catch((failure) => {
      if (!controller.signal.aborted) return reportFailure(failure, setListError);
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingList(false);
    });
    fetchCatalog("services", null, controller.signal).then((items) => {
      if (!controller.signal.aborted) setServices(items);
    }).catch((failure) => {
      if (!controller.signal.aborted) setServicesError(failure.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingServices(false);
    });
    return () => controller.abort();
  }, [session?.token, session?.user?.id, attempt]);

  useEffect(() => {
    if (selectedServiceId == null) return;
    setServiceId(selectedServiceId);
    setSection("new");
    setBookingStep("date");
    setActionError("");
    setMessage("");
  }, [selectedServiceId]);

  async function write(action) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      await action();
    } catch (failure) {
      await reportFailure(failure, setActionError);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  function submit() {
    return write(async () => {
      const service = services.find((item) => item.id === serviceId);
      if (!service) throw new Error("Selecciona un servicio disponible.");
      const end = reservationEnd(date, time, service.duration_minutes);
      await createReservation(session, {
        service_id: service.id, reservation_date: date, starts_at: `${time}:00`, ends_at: end,
      });
      setDate("");
      setTime("");
      setServiceId(null);
      setBookingStep("service");
      onBookingFinished?.();
      setSection("upcoming");
      setMessage("Reserva creada. Estado: pendiente.");
      setAttempt((value) => value + 1);
    });
  }

  function continueToTime() {
    setActionError("");
    try {
      if (!services.some((item) => item.id === serviceId)) throw new Error("Selecciona un servicio disponible.");
      validateDate(date);
      setBookingStep("time");
    } catch (failure) {
      setActionError(failure.message);
    }
  }

  function continueToConfirmation() {
    setActionError("");
    try {
      const service = services.find((item) => item.id === serviceId);
      if (!service) throw new Error("Selecciona un servicio disponible.");
      validateDate(date);
      reservationEnd(date, time, service.duration_minutes);
      setBookingStep("confirm");
    } catch (failure) {
      setActionError(failure.message);
    }
  }

  function previousBookingStep() {
    setActionError("");
    setMessage("");
    if (bookingStep === "confirm") setBookingStep("time");
    else if (bookingStep === "time") setBookingStep("date");
    else if (bookingStep === "date") setBookingStep("service");
    else setSection("upcoming");
  }

  function confirmCancel(item) {
    const restoreCancelControl = () => focusAfterDialog(() => cancelControls.current.get(item.id));
    Alert.alert("Cancelar reserva", "¿Quieres cancelar esta reserva?", [
      { text: "Volver", style: "cancel", onPress: restoreCancelControl },
      { text: "Cancelar reserva", style: "destructive", onPress: () => write(async () => {
        await cancelReservation(session, item);
        setMessage("Reserva cancelada.");
        setAttempt((value) => value + 1);
        focusAfterDialog(() => newReservationControl.current);
      }) },
    ], { cancelable: true, onDismiss: restoreCancelControl });
  }

  if (!session) {
    return (
      <>
        <PageHeading title="RESERVAS" />
        <View style={layout.inset}>
          <Text style={styles.subtitle}>Inicia sesión para consultar o crear tus reservas.</Text>
          <Action title="INICIAR SESIÓN" onPress={onOpenAccount} />
        </View>
      </>
    );
  }

  const now = shopDateAndTime();
  const upcoming = [];
  const history = [];
  for (const item of reservations) {
    const stillActive = active(item) && `${item.reservation_date}T${item.ends_at}` > now;
    (stillActive ? upcoming : history).push(item);
  }
  upcoming.sort((left, right) => startKey(left).localeCompare(startKey(right)));
  history.sort((left, right) => startKey(right).localeCompare(startKey(left)));
  const creating = section === "new";
  const items = section === "history" ? history : upcoming;
  const error = creating ? servicesError : listError;
  const loading = creating ? loadingServices : loadingList;
  const sections = [{ key: "upcoming", label: "PRÓXIMAS" }, { key: "history", label: "HISTORIAL" }];
  const selectedService = services.find((item) => item.id === serviceId);
  const bookingTitles = { service: "ELIGE SERVICIO", date: "ELIGE FECHA", time: "ELIGE HORA", confirm: "CONFIRMA TU RESERVA" };

  return (
    <>
      <PageHeading title={creating ? bookingTitles[bookingStep] : "RESERVAS"} />
      <View style={layout.inset}>
        {creating
          ? <Action title={bookingStep === "service" ? "Volver a mis reservas" : "Volver al paso anterior"}
            onPress={previousBookingStep} secondary disabled={busy} />
          : <Tabs items={sections} selected={section} onSelect={(next) => {
            if (!busy) { setSection(next); setActionError(""); }
          }} />}
        {loading && <LoadingStatus message={creating ? "Cargando servicios" : "Cargando reservas"} />}
        {!!error && (
          <>
            <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text>
            <Action title="Volver a cargar" onPress={() => setAttempt((value) => value + 1)} secondary disabled={busy || loading} />
          </>
        )}
        {creating ? (
          <>
            {bookingStep === "service" && <>
              <Text style={styles.subtitle}>Elige el servicio que quieres reservar.</Text>
              {!loading && !error && !services.length && <Text style={styles.rowText}>No hay servicios disponibles.</Text>}
              {!loading && !error && services.map((service) => (
                <Pressable key={service.id} onPress={() => setServiceId(service.id)}
                  style={[styles.row, serviceId === service.id && styles.chosen]}
                  accessibilityRole="radio" accessibilityState={{ checked: serviceId === service.id }}>
                  <Text style={styles.rowTitle}>{service.name}</Text>
                  <Text style={layout.caption}>{service.duration_minutes} min · {price.format(service.price)}</Text>
                </Pressable>
              ))}
              <Action title="CONTINUAR A FECHA" onPress={() => {
                if (selectedService) { setActionError(""); setBookingStep("date"); }
                else setActionError("Selecciona un servicio disponible.");
              }} disabled={busy || loading || !!error || !services.length} />
            </>}
            {bookingStep === "date" && <>
              <Text style={styles.subtitle}>Horario de Madrid. Lunes a sábado, de 10:00 a 20:00.</Text>
              {selectedService && <BookingSummary label="SERVICIO" value={`${selectedService.name} · ${selectedService.duration_minutes} min`} />}
              <Text style={styles.label}>Fecha (AAAA-MM-DD)</Text>
              <TextInput accessibilityLabel="Fecha" style={styles.input} value={date} onChangeText={setDate}
                autoCorrect={false} autoCapitalize="none" placeholder="AAAA-MM-DD" placeholderTextColor={color.muted} maxLength={10} />
              <Action title="CONTINUAR A HORA" onPress={continueToTime}
                disabled={busy || loading || !!error || !selectedService} />
            </>}
            {bookingStep === "time" && <>
              {selectedService && <BookingSummary label="SERVICIO" value={selectedService.name} />}
              {!!date && <BookingSummary label="FECHA" value={formats.spokenDate.format(new Date(`${date}T00:00:00Z`))} />}
              <Text style={styles.label}>Hora de inicio (HH:MM)</Text>
              <TextInput accessibilityLabel="Hora de inicio" style={styles.input} value={time} onChangeText={setTime}
                autoCorrect={false} placeholder="10:00" placeholderTextColor={color.muted} maxLength={5} />
              <Action title="REVISAR RESERVA" onPress={continueToConfirmation}
                disabled={busy || loading || !!error || !selectedService} />
            </>}
            {bookingStep === "confirm" && selectedService && <>
              <View style={local.confirmation}>
                <BookingSummary label="SERVICIO" value={selectedService.name} />
                <BookingSummary label="FECHA" value={formats.spokenDate.format(new Date(`${date}T00:00:00Z`))} />
                <BookingSummary label="HORA" value={`${time}–${reservationEnd(date, time, selectedService.duration_minutes).slice(0, 5)}`} />
                <BookingSummary label="PRECIO ORIENTATIVO" value={price.format(selectedService.price)} />
              </View>
              <Text style={styles.subtitle}>La API volverá a validar la franja al confirmar. Si se ha ocupado, podrás elegir otra hora.</Text>
              <Action title="CONFIRMAR RESERVA" onPress={submit} disabled={busy || loading || !!error} />
              <Action title="CAMBIAR HORA" onPress={() => { setBookingStep("time"); setActionError(""); }} secondary disabled={busy} />
            </>}
          </>
        ) : (
          <>
            {!loading && !error && !items.length && <Text style={styles.rowText}>
              {section === "history" ? "Tu historial está vacío." : "No tienes reservas próximas."}
            </Text>}
            {!loading && !error && items.map((item) => (
              <ReservationCard key={item.id} item={item} service={services.find(({ id }) => id === item.service_id)}
                busy={busy} onCancel={confirmCancel} cancelControlRef={(control) => {
                  if (control) cancelControls.current.set(item.id, control);
                  else cancelControls.current.delete(item.id);
                }} />
            ))}
            <Action title="NUEVA RESERVA" onPress={() => {
              setSection("new"); setBookingStep(serviceId == null ? "service" : "date"); setMessage(""); setActionError("");
            }} disabled={busy} controlRef={newReservationControl} />
          </>
        )}
        {!!actionError && <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{actionError}</Text>}
        {!!message && <Text style={styles.success} accessibilityLiveRegion="polite">{message}</Text>}
        {busy && <LoadingStatus message="Procesando reserva" />}
      </View>
    </>
  );
}

const local = StyleSheet.create({
  card: { flexDirection: "row", marginBottom: 12, borderWidth: 1, borderColor: color.border },
  dateTile: { backgroundColor: color.panel, minWidth: 62, paddingHorizontal: 8, justifyContent: "center", alignItems: "center" },
  day: { fontFamily: font.display, fontSize: 24, color: color.ink },
  cardBody: { flex: 1, padding: 12, justifyContent: "center" },
  summaryRow: { paddingVertical: 12, borderBottomWidth: 1, borderColor: color.border, gap: 4 },
  confirmation: { marginTop: 16, borderTopWidth: 1, borderColor: color.border },
});
