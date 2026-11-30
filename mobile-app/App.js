import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import AccountScreen from "./src/AccountScreen";
import ReservationScreen from "./src/ReservationScreen";
import { fetchCatalog } from "./src/catalogApi";

const tabs = [
  { key: "vinyls", label: "DISCOS" },
  { key: "services", label: "SERVICIOS" },
  { key: "reservations", label: "RESERVAS" },
  { key: "account", label: "CUENTA" },
];
const SESSION_KEY = "vinyllab_session";

function price(value) {
  return `${Number(value).toFixed(2).replace(".", ",")} €`;
}

function Artwork({ url, large = false }) {
  return (
    <View style={[styles.artwork, large && styles.artworkLarge]}>
      {url ? (
        <Image source={{ uri: url }} style={styles.artworkImage} accessibilityLabel="Portada del disco" />
      ) : (
        <View style={styles.record}><View style={styles.recordCenter} /></View>
      )}
    </View>
  );
}

function CatalogCard({ item, kind, onPress }) {
  const soldOut = kind === "vinyls" && item.stock <= 0;
  return (
    <Pressable
      style={styles.card}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ver ${item.name}`}
    >
      <Artwork url={kind === "vinyls" ? item.cover_url : null} />
      <View style={styles.cardContent}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={styles.muted}>{kind === "vinyls" ? item.author : `${item.duration_minutes} min`}</Text>
        <View style={styles.cardBottom}>
          <Text style={styles.cardPrice}>{price(item.price)}</Text>
          {soldOut && <Text style={styles.soldOut}>AGOTADO</Text>}
        </View>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

export default function App() {
  const [kind, setKind] = useState("vinyls");
  const [selectedId, setSelectedId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
  const [bookingService, setBookingService] = useState(null);
  const sessionRef = useRef(null);
  const storageQueue = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(SESSION_KEY).then((value) => {
      if (!active || !value) return;
      const restored = JSON.parse(value);
      if (!restored || typeof restored.token !== "string" || !restored.token ||
          !restored.user || !Number.isInteger(restored.user.id) ||
          typeof restored.user.name !== "string" || typeof restored.user.email !== "string") {
        throw new Error("Sesión guardada inválida");
      }
      sessionRef.current = restored;
      setSession(restored);
    }).catch(() => {
      if (active) setStorageError("No se pudo recuperar la sesión segura. Inicia sesión de nuevo.");
    }).finally(() => {
      if (active) setSessionLoading(false);
    });
    return () => { active = false; };
  }, []);

  function persistSession(next, expectedToken) {
    const operation = storageQueue.current.then(async () => {
      if (expectedToken && sessionRef.current?.token !== expectedToken) return;
      if (next) await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(next));
      else await SecureStore.deleteItemAsync(SESSION_KEY);
      sessionRef.current = next;
      setSession(next);
      setStorageError("");
    });
    storageQueue.current = operation.catch(() => {});
    return operation;
  }

  useEffect(() => {
    if (kind !== "vinyls" && kind !== "services") return;
    const controller = new AbortController();
    setState({ loading: true, data: null, error: null });
    fetchCatalog(kind, selectedId, controller.signal)
      .then((data) => setState({ loading: false, data, error: null }))
      .catch((error) => {
        if (error.name !== "AbortError") {
          setState({ loading: false, data: null, error: error.message });
        }
      });
    return () => controller.abort();
  }, [kind, selectedId, attempt]);

  function selectTab(nextKind) {
    setSelectedId(null);
    setKind(nextKind);
  }

  const title = kind === "vinyls" ? "DISCOS" : "SERVICIOS";

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" backgroundColor="#151515" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>VINYLLAB<Text style={styles.brandDot}>.</Text></Text>
          <Text style={styles.headerCaption}>TU TIENDA DE DISCOS</Text>
        </View>
        <Text style={styles.headerMark}>VL / 01</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {sessionLoading && <View style={styles.message}><ActivityIndicator color="#c92a2a" /><Text style={styles.muted}>Cargando sesión...</Text></View>}
        {storageError ? <Text style={styles.errorTitle} accessibilityRole="alert">{storageError}</Text> : null}
        {!sessionLoading && kind === "account" && (
          <AccountScreen key={session?.token || "guest"} session={session} onSaveSession={persistSession} onLogout={(expected) => persistSession(null, expected)} />
        )}
        {!sessionLoading && kind === "reservations" && (
          <ReservationScreen key={session?.token || "guest"} session={session} selectedServiceId={bookingService} onOpenAccount={() => selectTab("account")} />
        )}
        {(kind === "vinyls" || kind === "services") && (
        <>
        {selectedId !== null ? (
          <Pressable onPress={() => setSelectedId(null)} accessibilityRole="button">
            <Text style={styles.back}>← VOLVER A {title}</Text>
          </Pressable>
        ) : (
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>VINYLLAB / CATÁLOGO</Text>
            <Text style={styles.pageTitle}>{title}<Text style={styles.red}>.</Text></Text>
            <Text style={styles.intro}>
              {kind === "vinyls" ? "Encuentra tu próxima escucha." : "Todo lo que tu música necesita."}
            </Text>
          </View>
        )}

        {state.loading && <View style={styles.message}><ActivityIndicator color="#c92a2a" /><Text style={styles.muted}>Cargando catálogo...</Text></View>}
        {state.error && (
          <View style={styles.message} accessibilityRole="alert">
            <Text style={styles.errorTitle}>NO HEMOS PODIDO CARGAR EL CATÁLOGO</Text>
            <Text style={styles.muted}>{state.error}</Text>
            <Pressable onPress={() => setAttempt(attempt + 1)} style={styles.retry} accessibilityRole="button">
              <Text style={styles.retryText}>VOLVER A INTENTAR</Text>
            </Pressable>
          </View>
        )}
        {!state.loading && !state.error && selectedId === null && (
          state.data.length ? state.data.map((item) => (
            <CatalogCard key={item.id} item={item} kind={kind} onPress={() => setSelectedId(item.id)} />
          )) : <Text style={styles.empty}>Todavía no hay {kind === "vinyls" ? "discos" : "servicios"} disponibles.</Text>
        )}
        {!state.loading && !state.error && selectedId !== null && state.data && (
          <View style={styles.detail}>
            <Artwork url={kind === "vinyls" ? state.data.cover_url : null} large />
            <Text style={styles.eyebrow}>{kind === "vinyls" ? "VINILO" : "SERVICIO"}</Text>
            <Text style={styles.detailTitle}>{state.data.name}</Text>
            {kind === "vinyls" && <Text style={styles.detailSubtitle}>{state.data.author}</Text>}
            <Text style={styles.detailPrice}>{price(state.data.price)}</Text>
            {kind === "vinyls" && state.data.stock <= 0 && <Text style={styles.soldOut}>AGOTADO</Text>}
            {kind === "services" && <Text style={styles.detailSubtitle}>Duración: {state.data.duration_minutes} min</Text>}
            {state.data.description ? <Text style={styles.description}>{state.data.description}</Text> : null}
            {kind === "services" && (
              <Pressable onPress={() => { setBookingService(state.data.id); selectTab("reservations"); }}
                style={styles.retry} accessibilityRole="button">
                <Text style={styles.retryText}>RESERVAR SERVICIO</Text>
              </Pressable>
            )}
          </View>
        )}
        </>
        )}
      </ScrollView>
      <View style={styles.navigation}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.key}
            onPress={() => selectTab(tab.key)}
            style={styles.navItem}
            accessibilityRole="tab"
            accessibilityState={{ selected: kind === tab.key }}
          >
            <Text style={[styles.navLabel, kind === tab.key && styles.navSelected]}>{tab.label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#f0ece3" },
  header: { backgroundColor: "#151515", paddingHorizontal: 22, paddingVertical: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { color: "#fff", fontSize: 24, fontWeight: "900", letterSpacing: -1 },
  brandDot: { color: "#dc3535" },
  headerCaption: { color: "#b9b9b9", fontSize: 9, letterSpacing: 1.5, marginTop: 3 },
  headerMark: { color: "#aaa", fontSize: 10, letterSpacing: 1 },
  content: { padding: 22, paddingBottom: 36, flexGrow: 1 },
  heading: { marginBottom: 24 },
  eyebrow: { color: "#ba2d2d", fontWeight: "700", fontSize: 10, letterSpacing: 1.1, marginBottom: 7 },
  pageTitle: { color: "#171717", fontSize: 36, fontWeight: "900", letterSpacing: -1.5 },
  red: { color: "#c92a2a" },
  intro: { color: "#5c5955", marginTop: 4, fontSize: 14 },
  card: { flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: "#cac5bc", paddingVertical: 14 },
  artwork: { width: 80, height: 80, backgroundColor: "#1d1d1d", alignItems: "center", justifyContent: "center" },
  artworkLarge: { width: "100%", height: 240, marginBottom: 24 },
  artworkImage: { width: "100%", height: "100%", resizeMode: "cover" },
  record: { width: "70%", aspectRatio: 1, maxWidth: 190, borderRadius: 100, backgroundColor: "#353535", borderWidth: 2, borderColor: "#555", alignItems: "center", justifyContent: "center" },
  recordCenter: { width: "23%", aspectRatio: 1, borderRadius: 50, backgroundColor: "#dbd4c9" },
  cardContent: { flex: 1, paddingHorizontal: 14 },
  cardTitle: { fontWeight: "800", color: "#171717", fontSize: 15 },
  muted: { color: "#6d6963", fontSize: 13, marginTop: 4 },
  cardBottom: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 12 },
  cardPrice: { fontWeight: "800", color: "#171717" },
  soldOut: { color: "#b52d2d", fontWeight: "800", fontSize: 10, letterSpacing: 0.5 },
  chevron: { color: "#171717", fontSize: 25 },
  message: { alignItems: "center", paddingVertical: 36, gap: 10 },
  errorTitle: { color: "#a32828", fontWeight: "800", textAlign: "center" },
  retry: { backgroundColor: "#171717", padding: 14, marginTop: 8 },
  retryText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  empty: { color: "#6d6963", paddingVertical: 30, textAlign: "center" },
  back: { color: "#171717", fontWeight: "800", fontSize: 11, marginBottom: 20 },
  detail: { paddingBottom: 10 },
  detailTitle: { color: "#171717", fontSize: 28, fontWeight: "900" },
  detailSubtitle: { color: "#6d6963", fontSize: 15, marginTop: 6 },
  detailPrice: { color: "#171717", fontSize: 22, fontWeight: "900", marginVertical: 14 },
  description: { color: "#4b4844", lineHeight: 21, marginTop: 20 },
  navigation: { flexDirection: "row", borderTopWidth: 1, borderColor: "#d0cbc1", backgroundColor: "#f0ece3" },
  navItem: { flex: 1, alignItems: "center", paddingVertical: 18 },
  navLabel: { color: "#78736d", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  navSelected: { color: "#c92a2a" },
});
