import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, findNodeHandle, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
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
  calendarMonth: new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", month: "long", year: "numeric" }),
};
const price = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const calendarChevron = require("../assets/figma/calendar-chevron.png");
const weekdays = ["L", "M", "X", "J", "V", "S", "D"];

function monthKey(date) {
  return date.slice(0, 7);
}

function shiftMonth(value, amount) {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + amount, 1)).toISOString().slice(0, 7);
}

function calendarDays(value, minimumDate) {
  const [year, month] = value.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const total = Math.ceil((leading + days) / 7) * 7;
  return Array.from({ length: total }, (_, index) => {
    const day = index - leading + 1;
    if (day < 1 || day > days) return null;
    const iso = `${value}-${String(day).padStart(2, "0")}`;
    const parsed = new Date(`${iso}T00:00:00Z`);
    return { day, iso, disabled: iso < minimumDate || parsed.getUTCDay() === 0 };
  });
}

function BookingCalendar({ value, onChange, minimumDate }) {
  const [visibleMonth, setVisibleMonth] = useState(() => monthKey(value || minimumDate));
  const minimumMonth = monthKey(minimumDate);
  const days = calendarDays(visibleMonth, minimumDate);
  const title = formats.calendarMonth.format(new Date(`${visibleMonth}-01T00:00:00Z`));
  const today = shopDateAndTime().slice(0, 10);

  useEffect(() => {
    if (value) setVisibleMonth(monthKey(value));
  }, [value]);

  function move(amount) {
    setVisibleMonth((current) => shiftMonth(current, amount));
  }

  return (
    <View style={local.calendar}>
      <View style={local.calendarHeader}>
        <Text accessibilityRole="header" style={local.calendarMonth}>
          {title.charAt(0).toUpperCase() + title.slice(1)}
        </Text>
        <View style={local.calendarNavigation}>
          <Pressable onPress={() => move(-1)} disabled={visibleMonth <= minimumMonth}
            accessibilityRole="button" accessibilityLabel="Mes anterior"
            accessibilityState={{ disabled: visibleMonth <= minimumMonth }}
            style={[local.calendarNavigationButton, visibleMonth <= minimumMonth && styles.disabled]}>
            <Image source={calendarChevron} style={local.calendarChevronBack} accessible={false} />
          </Pressable>
          <Pressable onPress={() => move(1)} accessibilityRole="button" accessibilityLabel="Mes siguiente"
            style={local.calendarNavigationButton}>
            <Image source={calendarChevron} style={local.calendarChevron} accessible={false} />
          </Pressable>
        </View>
      </View>
      <View style={local.weekdays} accessible={false}>
        {weekdays.map((weekday) => <Text key={weekday} style={local.weekday}>{weekday}</Text>)}
      </View>
      <View style={local.calendarGrid} accessibilityLabel="Calendario de fechas disponibles">
        {days.map((item, index) => item ? (
          <View key={item.iso} style={local.calendarCell}>
            <Pressable onPress={() => onChange(item.iso)} disabled={item.disabled} accessibilityRole="button"
              accessibilityLabel={`${formats.spokenDate.format(new Date(`${item.iso}T00:00:00Z`))}${item.disabled ? ", no disponible" : ""}`}
              accessibilityHint={item.disabled ? "La tienda está cerrada o la fecha ya ha pasado" : "Selecciona esta fecha para la reserva"}
              accessibilityState={{ disabled: item.disabled, selected: value === item.iso }}
              style={[local.calendarDay, item.iso === today && local.calendarToday,
                item.disabled && local.calendarDayDisabled, value === item.iso && local.calendarDaySelected]}>
              <Text style={[local.calendarDayText, value === item.iso && local.calendarDayTextSelected]}>{item.day}</Text>
            </Pressable>
          </View>
        ) : <View key={`empty-${index}`} style={local.calendarCell} importantForAccessibility="no" />)}
      </View>
      <Text style={layout.caption}>{value
        ? `FECHA SELECCIONADA · ${formats.spokenDate.format(new Date(`${value}T00:00:00Z`)).toUpperCase()}`
        : "SELECCIONA UN DÍA DISPONIBLE"}</Text>
    </View>
  );
}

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

function ReservationCard({ item, service, busy, onOpen, onCancel, cancelControlRef }) {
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
        <Action title="VER DETALLE" label={`Ver detalle de reserva de ${name}`} secondary disabled={busy}
          onPress={() => onOpen(item)} />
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

function reservationDuration(item) {
  const [startHour, startMinute] = item.starts_at.slice(0, 5).split(":").map(Number);
  const [endHour, endMinute] = item.ends_at.slice(0, 5).split(":").map(Number);
  return endHour * 60 + endMinute - startHour * 60 - startMinute;
}

function ReservationDetail({ item, service, busy, onCancel, cancelControlRef }) {
  const name = service?.name || `Servicio #${item.service_id}`;
  const date = formats.spokenDate.format(new Date(`${item.reservation_date}T00:00:00Z`));
  const duration = service?.duration_minutes || reservationDuration(item);
  return (
    <>
      <View style={local.detailHero} accessible accessibilityLabel={`${name}. ${statusNames[item.status]}`}>
        <Text style={layout.caption}>RESERVA #{item.id}</Text>
        <Text accessibilityRole="header" style={local.detailTitle}>{name}</Text>
        <Text style={[local.detailStatus, !active(item) && local.detailStatusInactive]}>{statusNames[item.status]}</Text>
      </View>
      <View style={local.detailRows}>
        <BookingSummary label="SERVICIO RESERVADO" value={name} />
        <BookingSummary label="FECHA" value={date} />
        <BookingSummary label="HORARIO" value={`${item.starts_at.slice(0, 5)}–${item.ends_at.slice(0, 5)}`} />
        <BookingSummary label="DURACIÓN" value={`${duration} min`} />
        {service && <BookingSummary label="PRECIO ORIENTATIVO" value={price.format(service.price)} />}
        <BookingSummary label="ESTADO" value={statusNames[item.status]} />
      </View>
      {!!service?.description && <View style={local.detailNote}>
        <Text style={layout.caption}>SOBRE EL SERVICIO</Text>
        <Text style={layout.description}>{service.description}</Text>
      </View>}
      <View style={local.detailNote}>
        <Text style={layout.caption}>NOTAS DE LA RESERVA</Text>
        <Text style={layout.description}>{item.notes || "Sin notas adicionales."}</Text>
      </View>
      {active(item) && <Action title="CANCELAR RESERVA" label={`Cancelar reserva de ${name}`}
        controlRef={cancelControlRef} secondary disabled={busy} onPress={() => onCancel(item)} />}
    </>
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
  const [selectedReservationId, setSelectedReservationId] = useState(null);
  const [detailOrigin, setDetailOrigin] = useState("upcoming");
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
  const detailBackControl = useRef(null);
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
        const cancelled = await cancelReservation(session, item);
        setReservations((current) => current.map((reservation) => reservation.id === cancelled.id ? cancelled : reservation));
        setMessage("Reserva cancelada.");
        setAttempt((value) => value + 1);
        focusAfterDialog(() => section === "detail" ? detailBackControl.current : newReservationControl.current);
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
  const viewingDetail = section === "detail";
  const items = section === "history" ? history : upcoming;
  const error = creating ? servicesError : listError;
  const loading = creating ? loadingServices : loadingList;
  const sections = [{ key: "upcoming", label: "PRÓXIMAS" }, { key: "history", label: "HISTORIAL" }];
  const selectedService = services.find((item) => item.id === serviceId);
  const selectedReservation = reservations.find((item) => item.id === selectedReservationId);
  const selectedReservationService = selectedReservation
    ? services.find((item) => item.id === selectedReservation.service_id)
    : null;
  const bookingTitles = { service: "ELIGE SERVICIO", date: "ELIGE FECHA", time: "ELIGE HORA", confirm: "CONFIRMA TU RESERVA" };

  return (
    <>
      <PageHeading title={creating ? bookingTitles[bookingStep] : viewingDetail ? "DETALLE DE RESERVA" : "RESERVAS"} />
      <View style={layout.inset}>
        {viewingDetail
          ? <Action title="VOLVER A MIS RESERVAS" controlRef={detailBackControl} secondary disabled={busy}
            onPress={() => { setSection(detailOrigin); setSelectedReservationId(null); setActionError(""); setMessage(""); }} />
          : creating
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
        {viewingDetail ? (
          !loading && !error && selectedReservation
            ? <ReservationDetail item={selectedReservation} service={selectedReservationService} busy={busy}
              onCancel={confirmCancel} cancelControlRef={(control) => {
                if (control) cancelControls.current.set(selectedReservation.id, control);
                else cancelControls.current.delete(selectedReservation.id);
              }} />
            : !loading && !error && <Text style={styles.rowText}>La reserva ya no está disponible.</Text>
        ) : creating ? (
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
              <BookingCalendar value={date} minimumDate={shopDateAndTime().slice(0, 10)} onChange={(next) => {
                setDate(next);
                setActionError("");
              }} />
              <Action title="CONTINUAR A HORA" onPress={continueToTime}
                disabled={busy || loading || !!error || !selectedService || !date} />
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
                busy={busy} onOpen={(reservation) => {
                  setDetailOrigin(section);
                  setSelectedReservationId(reservation.id);
                  setSection("detail");
                  setActionError("");
                  setMessage("");
                }} onCancel={confirmCancel} cancelControlRef={(control) => {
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
  detailHero: { marginTop: 14, padding: 18, gap: 7, backgroundColor: color.ink },
  detailTitle: { color: color.paper, fontFamily: font.display, fontSize: 26, textTransform: "uppercase" },
  detailStatus: { alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 5, color: color.paper,
    backgroundColor: color.success, fontFamily: font.monoBold, fontSize: 10, textTransform: "uppercase" },
  detailStatusInactive: { backgroundColor: color.muted },
  detailRows: { marginTop: 8, borderTopWidth: 1, borderColor: color.border },
  detailNote: { marginTop: 16, padding: 14, gap: 7, backgroundColor: color.panel },
  calendar: { marginTop: 18, gap: 10 },
  calendarHeader: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  calendarMonth: { flex: 1, color: color.ink, fontFamily: font.bold, fontSize: 16 },
  calendarNavigation: { flexDirection: "row", gap: 4 },
  calendarNavigationButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  calendarChevron: { width: 18, height: 18 },
  calendarChevronBack: { width: 18, height: 18, transform: [{ rotate: "180deg" }] },
  weekdays: { flexDirection: "row" },
  weekday: { width: "14.285714%", color: color.muted, fontFamily: font.mono, fontSize: 10, textAlign: "center" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarCell: { width: "14.285714%", height: 44, alignItems: "center", justifyContent: "center" },
  calendarDay: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  calendarToday: { borderWidth: 1, borderColor: color.border },
  calendarDayDisabled: { opacity: 0.35 },
  calendarDaySelected: { backgroundColor: color.ink, borderColor: color.ink },
  calendarDayText: { color: color.ink, fontFamily: font.mono, fontSize: 12 },
  calendarDayTextSelected: { color: color.paper },
});
