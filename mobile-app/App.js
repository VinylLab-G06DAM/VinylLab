import React, { useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { useFonts } from "expo-font";
import { Archivo_400Regular, Archivo_700Bold } from "@expo-google-fonts/archivo";
import { ArchivoBlack_400Regular } from "@expo-google-fonts/archivo-black";
import { SpaceMono_400Regular, SpaceMono_700Bold } from "@expo-google-fonts/space-mono";
import AccountScreen from "./src/AccountScreen";
import CatalogScreen from "./src/CatalogScreen";
import ReservationScreen from "./src/ReservationScreen";
import { color, font, Icon, LoadingStatus, PageHeading, styles as layout, Tabs } from "./src/design";
import form from "./src/formStyles";

const tabs = [
  { key: "home", label: "INICIO" },
  { key: "services", label: "SERVICIOS" },
  { key: "vinyls", label: "DISCOS" },
  { key: "reservations", label: "RESERVAS" },
  { key: "account", label: "PERFIL" },
];
const SESSION_KEY = "vinyllab_session";

function HomeScreen({ session, onNavigate }) {
  const firstName = session?.user.name.trim().split(/\s+/)[0];
  return (
    <>
      <PageHeading variant="home" title={firstName ? `HOLA,\n${firstName.toUpperCase()}.` : "VINYLLAB."}
        description="Explora los discos de la tienda y reserva un servicio." />
      <View style={layout.inset}>
        {[
          ["services", "Explorar servicios"],
          ["vinyls", "Ver discos"],
          ["reservations", "Mis reservas"],
        ].map(([key, label]) => (
          <Pressable key={key} style={styles.shortcut} accessibilityRole="button" onPress={() => onNavigate(key)}>
            <Icon name={key} />
            <Text style={styles.shortcutLabel}>{label}</Text>
            <Icon name="arrow" />
          </Pressable>
        ))}
      </View>
    </>
  );
}

function MobileApp() {
  const [kind, setKind] = useState("home");
  const [selectedId, setSelectedId] = useState(null);
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState("");
  const [bookingService, setBookingService] = useState(null);
  const [returnToReservations, setReturnToReservations] = useState(false);
  const sessionRef = useRef(null);
  const storageQueue = useRef(Promise.resolve());
  const contentRef = useRef(null);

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
      if (active) setSessionNotice("No se pudo recuperar la sesión segura. Inicia sesión de nuevo.");
    }).finally(() => {
      if (active) setSessionLoading(false);
    });
    return () => { active = false; };
  }, []);

  function persistSession(next, expectedToken) {
    const operation = storageQueue.current.then(async () => {
      if (expectedToken && sessionRef.current?.token !== expectedToken) return false;
      if (next) await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(next));
      else await SecureStore.deleteItemAsync(SESSION_KEY);
      sessionRef.current = next;
      setSession(next);
      setSessionNotice("");
      return true;
    });
    storageQueue.current = operation.catch(() => {});
    return operation;
  }

  function navigate(nextKind) {
    setSelectedId(null);
    setKind(nextKind);
  }

  useEffect(() => {
    contentRef.current?.scrollTo({ y: 0, animated: false });
  }, [selectedId]);

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (selectedId !== null) setSelectedId(null);
      else if (kind !== "home") navigate("home");
      else return false;
      return true;
    });
    return () => back.remove();
  }, [kind, selectedId]);

  function selectTab(nextKind) {
    setReturnToReservations(false);
    navigate(nextKind);
  }

  function startBooking(serviceId) {
    setBookingService(serviceId);
    navigate("reservations");
  }

  async function saveAccount(next, expectedToken) {
    const saved = await persistSession(next, expectedToken);
    if (saved && !expectedToken && returnToReservations) {
      setReturnToReservations(false);
      navigate("reservations");
    }
  }

  async function signOut(expectedToken, notice = "") {
    const saved = await persistSession(null, expectedToken);
    if (saved && notice) setSessionNotice(notice);
  }

  const darkStatus = kind === "home" || (kind === "account" && !session);
  const personal = kind === "account" || kind === "reservations";
  return (
    <View style={layout.safe}>
      <StatusBar style={darkStatus ? "light" : "dark"} />
      <SafeAreaView edges={["top"]} style={darkStatus ? styles.darkStatus : styles.lightStatus} />
      <SafeAreaView edges={["left", "right", "bottom"]} style={layout.safe}>
        <ScrollView key={kind} ref={contentRef} contentContainerStyle={layout.content}
          keyboardShouldPersistTaps="handled">
          {!!sessionNotice && personal && <Text style={[layout.inset, form.error]} accessibilityRole="alert"
            accessibilityLiveRegion="assertive">{sessionNotice}</Text>}
          {sessionLoading && personal && <LoadingStatus message="Cargando sesión" />}
          {kind === "home" && <HomeScreen session={session} onNavigate={selectTab} />}
          {(kind === "vinyls" || kind === "services") && (
            <CatalogScreen kind={kind} selectedId={selectedId} onSelect={setSelectedId} onReserve={startBooking} />
          )}
          {!sessionLoading && kind === "account" && (
            <AccountScreen key={session?.token || "guest"} session={session} onSaveSession={saveAccount}
              onLogout={signOut} onExplore={() => selectTab("vinyls")} />
          )}
          {!sessionLoading && kind === "reservations" && (
            <ReservationScreen key={session?.token || "guest"} session={session} selectedServiceId={bookingService}
              onOpenAccount={() => { setReturnToReservations(true); navigate("account"); }} onLogout={signOut}
              onBookingFinished={() => setBookingService(null)} />
          )}
        </ScrollView>
        <Tabs items={tabs} selected={kind} onSelect={selectTab} navigation />
      </SafeAreaView>
    </View>
  );
}

export default function App() {
  const [loaded, fontError] = useFonts({
    Archivo_400Regular, Archivo_700Bold, ArchivoBlack_400Regular, SpaceMono_400Regular, SpaceMono_700Bold,
  });
  if (!loaded && !fontError) return <View style={[layout.safe, styles.loading]}><LoadingStatus message="Cargando aplicación" /></View>;
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><MobileApp /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  darkStatus: { backgroundColor: color.ink },
  lightStatus: { backgroundColor: color.paper },
  loading: { alignItems: "center", justifyContent: "center" },
  shortcut: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 16, borderBottomWidth: 1, borderColor: color.border },
  shortcutLabel: { flex: 1, fontFamily: font.bold, color: color.ink, fontSize: 16 },
});
