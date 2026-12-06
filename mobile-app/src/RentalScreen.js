import React, { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { cancelRental, listRentals } from "./rentalApi";
import { color, font, LoadingStatus, PageHeading, styles as layout } from "./design";
import form from "./formStyles";

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const dateTime = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" });
const statusNames = { RESERVED: "Pendiente de recogida", CANCELLED: "Cancelado", EXPIRED: "Reserva caducada" };

export default function RentalScreen({ session, onOpenAccount, onSessionExpired }) {
  const [rentals, setRentals] = useState([]);
  const [loading, setLoading] = useState(Boolean(session));
  const [busyId, setBusyId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function reportFailure(failure) {
    if (failure.sessionExpired) {
      await onSessionExpired(session.token, failure.message);
      return;
    }
    setError(failure.message || "No se pudieron consultar tus alquileres.");
  }

  useEffect(() => {
    if (!session) { setLoading(false); return undefined; }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    listRentals(session, controller.signal).then((items) => {
      if (!controller.signal.aborted) setRentals(items);
    }).catch((failure) => {
      if (!controller.signal.aborted) reportFailure(failure);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [session?.token, session?.user?.id, attempt]);

  async function cancel(item) {
    setBusyId(item.id);
    setError("");
    setMessage("");
    try {
      const next = await cancelRental(session, item.id);
      setRentals((current) => current.map((rental) => rental.id === next.id ? next : rental));
      setMessage(next.status === "EXPIRED" ? "La reserva ya había caducado." :
        "Alquiler cancelado. El ejemplar vuelve a estar disponible.");
    } catch (failure) {
      await reportFailure(failure);
    } finally {
      setBusyId(null);
    }
  }

  function confirmCancel(item) {
    Alert.alert("Cancelar alquiler", `¿Quieres cancelar la reserva de ${item.vinyl_name}?`, [
      { text: "Volver", style: "cancel" },
      { text: "Cancelar alquiler", style: "destructive", onPress: () => cancel(item) },
    ], { cancelable: true });
  }

  if (!session) {
    return <><PageHeading title="MIS ALQUILERES" /><View style={layout.inset}>
      <Text style={layout.description}>Inicia sesión para reservar discos y consultar tus alquileres.</Text>
      <Pressable onPress={onOpenAccount} style={form.button} accessibilityRole="button">
        <Text style={form.buttonText}>INICIAR SESIÓN</Text>
      </Pressable>
    </View></>;
  }

  return (
    <>
      <PageHeading title="MIS ALQUILERES" description="RECOGIDA Y PAGO EN TIENDA" />
      <View style={layout.inset}>
        {loading && <LoadingStatus message="Cargando alquileres" />}
        {!!error && <Text style={form.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text>}
        {!!message && <Text style={form.success} accessibilityLiveRegion="polite">{message}</Text>}
        {!loading && !!error && <Pressable onPress={() => setAttempt((value) => value + 1)} style={form.secondary}
          accessibilityRole="button"><Text style={form.secondaryText}>VOLVER A INTENTAR</Text></Pressable>}
        {!loading && !error && !rentals.length && <Text style={styles.empty} accessibilityLiveRegion="polite">
          Todavía no tienes alquileres.
        </Text>}
        {!loading && !error && rentals.map((item) => (
          <View key={item.id} style={styles.card} accessible={false}>
            <View style={styles.cardHeader}>
              <Text accessibilityRole="header" style={styles.title}>{item.vinyl_name}</Text>
              <Text style={styles.price}>{money.format(item.price)}</Text>
            </View>
            <Text style={styles.status}>{statusNames[item.status]} · {item.rental_days} días</Text>
            {item.status === "RESERVED" && <Text style={styles.expiry}>
              Recógelo antes del {dateTime.format(new Date(item.hold_expires_at))}. Después se libera automáticamente.
            </Text>}
            {item.status === "RESERVED" && <Pressable onPress={() => confirmCancel(item)} disabled={busyId === item.id}
              style={[form.secondary, busyId === item.id && form.disabled]} accessibilityRole="button"
              accessibilityLabel={`Cancelar alquiler de ${item.vinyl_name}`} accessibilityState={{ disabled: busyId === item.id }}>
              <Text style={form.secondaryText}>CANCELAR ALQUILER</Text>
            </Pressable>}
          </View>
        ))}
        {busyId !== null && <LoadingStatus message="Cancelando alquiler" />}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  empty: { color: color.muted, fontFamily: font.body, paddingVertical: 28 },
  card: { paddingVertical: 18, borderBottomWidth: 1, borderColor: color.border },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  title: { flex: 1, color: color.ink, fontFamily: font.bold, fontSize: 17 },
  price: { color: color.ink, fontFamily: font.display, fontSize: 18 },
  status: { marginTop: 6, color: color.red, fontFamily: font.monoBold, fontSize: 10, textTransform: "uppercase" },
  expiry: { marginTop: 10, color: color.muted, fontFamily: font.body, lineHeight: 20 },
});
