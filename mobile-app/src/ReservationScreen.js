import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from "react-native";
import { fetchCatalog } from "./catalogApi";
import { cancelReservation, createReservation, listReservations } from "./personalApi";
import { reservationEnd } from "./bookingTime";
import styles from "./formStyles";

const statusNames = { PENDING: "Pendiente", CONFIRMED: "Confirmada", CANCELLED: "Cancelada", COMPLETED: "Completada" };

export default function ReservationScreen({ session, selectedServiceId, onOpenAccount }) {
  const [services, setServices] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [serviceId, setServiceId] = useState(selectedServiceId);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setServiceId(selectedServiceId);
  }, [selectedServiceId]);

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    Promise.all([fetchCatalog("services", null, controller.signal), listReservations(session, controller.signal)])
      .then(([available, items]) => { setServices(available); setReservations(items); setLoading(false); })
      .catch((failure) => {
        if (failure.name !== "AbortError") { setError(failure.message); setLoading(false); }
      });
    return () => controller.abort();
  }, [session?.token, session?.user?.id, attempt]);

  async function submit() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const service = services.find((item) => item.id === serviceId);
      if (!service) throw new Error("Selecciona un servicio disponible.");
      const end = reservationEnd(date, time, service.duration_minutes);
      await createReservation(session, {
        service_id: service.id, reservation_date: date, starts_at: `${time}:00`, ends_at: end,
      });
      setMessage("Reserva creada. Estado: pendiente.");
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(failure.status === 409 ? "La franja ya está ocupada. Elige otra hora." : failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(reservation) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await cancelReservation(session, reservation);
      setMessage("Reserva cancelada.");
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <View>
        <Text style={styles.title}>RESERVAS.</Text>
        <Text style={styles.subtitle}>Inicia sesión para consultar o crear tus reservas.</Text>
        <Pressable onPress={onOpenAccount} style={styles.button} accessibilityRole="button">
          <Text style={styles.buttonText}>IR A MI CUENTA</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      <Text style={styles.title}>RESERVAS.</Text>
      <Text style={styles.subtitle}>Elige un servicio y una franja. Lunes a sábado, de 10:00 a 20:00.</Text>
      {loading && <ActivityIndicator color="#c92a2a" />}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      {message ? <Text style={styles.success}>{message}</Text> : null}
      {error && <Pressable onPress={() => setAttempt((value) => value + 1)} style={styles.secondary} accessibilityRole="button">
        <Text style={styles.secondaryText}>Reintentar carga</Text>
      </Pressable>}
      <Text style={styles.section}>Nueva reserva</Text>
      {!loading && services.length === 0 && <Text style={styles.rowText}>No hay servicios disponibles.</Text>}
      {services.map((service) => (
        <Pressable key={service.id} onPress={() => setServiceId(service.id)}
          style={[styles.row, serviceId === service.id && styles.chosen]}
          accessibilityRole="radio" accessibilityState={{ selected: serviceId === service.id }}>
          <Text style={styles.rowTitle}>{service.name}</Text>
          <Text style={styles.rowText}>{service.duration_minutes} min</Text>
        </Pressable>
      ))}
      <Text style={styles.label}>Fecha (AAAA-MM-DD)</Text>
      <TextInput accessibilityLabel="Fecha" style={styles.input} value={date} onChangeText={setDate} placeholder="2026-12-05" />
      <Text style={styles.label}>Hora de inicio (HH:MM)</Text>
      <TextInput accessibilityLabel="Hora de inicio" style={styles.input} value={time} onChangeText={setTime} placeholder="10:00" />
      <Pressable style={styles.button} onPress={submit} disabled={busy || loading || services.length === 0} accessibilityRole="button">
        <Text style={styles.buttonText}>CONFIRMAR RESERVA</Text>
      </Pressable>
      <View style={styles.divider} />
      <Text style={styles.section}>Mis reservas</Text>
      {!loading && reservations.length === 0 && <Text style={styles.rowText}>Todavía no tienes reservas.</Text>}
      {reservations.map((item) => {
        const service = services.find((candidate) => candidate.id === item.service_id);
        return (
          <View style={styles.row} key={item.id}>
            <Text style={styles.rowTitle}>{service ? service.name : `Servicio #${item.service_id}`}</Text>
            <Text style={styles.rowText}>{item.reservation_date} · {item.starts_at.slice(0, 5)}–{item.ends_at.slice(0, 5)}</Text>
            <Text style={styles.rowText}>{statusNames[item.status] || item.status}</Text>
            {(item.status === "PENDING" || item.status === "CONFIRMED") && (
              <Pressable disabled={busy} style={styles.secondary} accessibilityRole="button"
                onPress={() => Alert.alert("Cancelar reserva", "¿Quieres cancelar esta reserva?", [
                  { text: "Volver", style: "cancel" },
                  { text: "Cancelar reserva", style: "destructive", onPress: () => cancel(item) },
                ])}>
                <Text style={styles.secondaryText}>Cancelar reserva</Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {busy && <ActivityIndicator color="#c92a2a" />}
    </View>
  );
}
