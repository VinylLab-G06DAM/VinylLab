import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { fetchCatalog } from "./catalogApi";
import { cancelReservation, createReservation, listReservations } from "./personalApi";
import { reservationEnd, shopDateAndTime } from "./bookingTime";
import { color, font, PageHeading, styles as layout, Tabs } from "./design";
import styles from "./formStyles";

const statusNames = { PENDING: "Pendiente", CONFIRMED: "Confirmada", CANCELLED: "Cancelada", COMPLETED: "Completada" };
const active = (item) => item.status === "PENDING" || item.status === "CONFIRMED";
const startKey = (item) => `${item.reservation_date}T${item.starts_at}`;
const formats = {
  day: new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", day: "2-digit" }),
  month: new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", month: "short" }),
  spokenDate: new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", dateStyle: "long" }),
};

function Action({ title, onPress, disabled = false, secondary = false, label }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      accessibilityLabel={label} accessibilityState={{ disabled }}
      style={[secondary ? styles.secondary : styles.button, disabled && styles.disabled]}>
      <Text style={secondary ? styles.secondaryText : styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

function ReservationCard({ item, service, busy, onCancel }) {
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
          secondary disabled={busy} onPress={() => onCancel(item)} />}
      </View>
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
  const [attempt, setAttempt] = useState(0);
  const [loadingList, setLoadingList] = useState(Boolean(session));
  const [loadingServices, setLoadingServices] = useState(Boolean(session));
  const [listError, setListError] = useState("");
  const [servicesError, setServicesError] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const writing = useRef(false);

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
      onBookingFinished?.();
      setSection("upcoming");
      setMessage("Reserva creada. Estado: pendiente.");
      setAttempt((value) => value + 1);
    });
  }

  function confirmCancel(item) {
    Alert.alert("Cancelar reserva", "¿Quieres cancelar esta reserva?", [
      { text: "Volver", style: "cancel" },
      { text: "Cancelar reserva", style: "destructive", onPress: () => write(async () => {
        await cancelReservation(session, item);
        setMessage("Reserva cancelada.");
        setAttempt((value) => value + 1);
      }) },
    ]);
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

  return (
    <>
      <PageHeading title={creating ? "FECHA Y HORA" : "RESERVAS"} />
      <View style={layout.inset}>
        {creating
          ? <Action title="Volver a mis reservas" onPress={() => { setSection("upcoming"); setActionError(""); }} secondary disabled={busy} />
          : <Tabs items={sections} selected={section} onSelect={(next) => {
            if (!busy) { setSection(next); setActionError(""); }
          }} />}
        {loading && <ActivityIndicator color={color.red} accessibilityLabel={creating ? "Cargando servicios" : "Cargando reservas"} />}
        {!!error && (
          <>
            <Text style={styles.error} accessibilityRole="alert">{error}</Text>
            <Action title="Volver a cargar" onPress={() => setAttempt((value) => value + 1)} secondary disabled={busy || loading} />
          </>
        )}
        {creating ? (
          <>
            <Text style={styles.subtitle}>Horario de Madrid. Lunes a sábado, de 10:00 a 20:00.</Text>
            {!loading && !error && !services.length && <Text style={styles.rowText}>No hay servicios disponibles.</Text>}
            {!loading && !error && services.map((service) => (
              <Pressable key={service.id} onPress={() => setServiceId(service.id)}
                style={[styles.row, serviceId === service.id && styles.chosen]}
                accessibilityRole="radio" accessibilityState={{ checked: serviceId === service.id }}>
                <Text style={styles.rowTitle}>{service.name}</Text>
                <Text style={layout.caption}>{service.duration_minutes} min</Text>
              </Pressable>
            ))}
            <Text style={styles.label}>Fecha (AAAA-MM-DD)</Text>
            <TextInput accessibilityLabel="Fecha" style={styles.input} value={date} onChangeText={setDate}
              autoCorrect={false} autoCapitalize="none" placeholder="AAAA-MM-DD" placeholderTextColor={color.muted} maxLength={10} />
            <Text style={styles.label}>Hora de inicio (HH:MM)</Text>
            <TextInput accessibilityLabel="Hora de inicio" style={styles.input} value={time} onChangeText={setTime}
              autoCorrect={false} placeholder="10:00" placeholderTextColor={color.muted} maxLength={5} />
            <Action title="CONFIRMAR RESERVA" onPress={submit} disabled={busy || loading || !!error || !services.length} />
          </>
        ) : (
          <>
            {!loading && !error && !items.length && <Text style={styles.rowText}>
              {section === "history" ? "Tu historial está vacío." : "No tienes reservas próximas."}
            </Text>}
            {!loading && !error && items.map((item) => (
              <ReservationCard key={item.id} item={item} service={services.find(({ id }) => id === item.service_id)}
                busy={busy} onCancel={confirmCancel} />
            ))}
            <Action title="NUEVA RESERVA" onPress={() => { setSection("new"); setMessage(""); setActionError(""); }} disabled={busy} />
          </>
        )}
        {!!actionError && <Text style={styles.error} accessibilityRole="alert">{actionError}</Text>}
        {!!message && <Text style={styles.success} accessibilityLiveRegion="polite">{message}</Text>}
        {busy && <ActivityIndicator color={color.red} accessibilityLabel="Guardando reserva" />}
      </View>
    </>
  );
}

const local = StyleSheet.create({
  card: { flexDirection: "row", marginBottom: 12, borderWidth: 1, borderColor: color.border },
  dateTile: { backgroundColor: color.panel, minWidth: 62, paddingHorizontal: 8, justifyContent: "center", alignItems: "center" },
  day: { fontFamily: font.display, fontSize: 24, color: color.ink },
  cardBody: { flex: 1, padding: 12, justifyContent: "center" },
});
