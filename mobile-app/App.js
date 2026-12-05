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
import CartScreen from "./src/CartScreen";
import CatalogScreen from "./src/CatalogScreen";
import OrderScreen from "./src/OrderScreen";
import ReservationScreen from "./src/ReservationScreen";
import { addCartItem, reconcileCart, removeCartItem, setCartQuantity } from "./src/cart";
import { createCheckoutKey } from "./src/orderApi";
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
          ["orders", "Mis pedidos"],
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
  const [returnAfterLogin, setReturnAfterLogin] = useState(null);
  const [cartItems, setCartItems] = useState([]);
  const [cartNotice, setCartNotice] = useState("");
  const [cartNoticeError, setCartNoticeError] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState(createCheckoutKey);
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
      else if (kind === "cart") navigate("vinyls");
      else if (kind !== "home") navigate("home");
      else return false;
      return true;
    });
    return () => back.remove();
  }, [kind, selectedId]);

  function selectTab(nextKind) {
    setReturnAfterLogin(null);
    navigate(nextKind);
  }

  function startBooking(serviceId) {
    setBookingService(serviceId);
    navigate("reservations");
  }

  async function saveAccount(next, expectedToken) {
    const saved = await persistSession(next, expectedToken);
    if (saved && !expectedToken && returnAfterLogin) {
      const destination = returnAfterLogin;
      setReturnAfterLogin(null);
      navigate(destination);
    }
  }

  async function signOut(expectedToken, notice = "") {
    const saved = await persistSession(null, expectedToken);
    if (saved && notice) setSessionNotice(notice);
  }

  function addToCart(vinyl) {
    try {
      setCartItems(addCartItem(cartItems, vinyl));
      setCartNotice(`${vinyl.name} se ha añadido a la cesta.`);
      setCartNoticeError(false);
    } catch (failure) {
      setCartNotice(failure.message);
      setCartNoticeError(true);
    }
    navigate("cart");
  }

  function updateCartQuantity(vinylId, quantity) {
    setCartItems((current) => setCartQuantity(current, vinylId, quantity));
  }

  function reconcileCartItems(items) {
    setCartItems((current) => reconcileCart(current, items.map((item) => ({
      id: item.vinyl_id, name: item.name, author: item.author, price: item.unit_price, stock: item.available_stock,
    }))).items);
  }

  async function handleCartSessionExpired(expectedToken, notice) {
    setReturnAfterLogin("cart");
    await signOut(expectedToken, notice);
    navigate("account");
  }

  async function handleOrdersSessionExpired(expectedToken, notice) {
    setReturnAfterLogin("orders");
    await signOut(expectedToken, notice);
    navigate("account");
  }

  function finishOrder() {
    setCartItems([]);
    setCartNotice("");
    setCartNoticeError(false);
    setCheckoutKey(createCheckoutKey());
  }

  const darkStatus = kind === "home" || (kind === "account" && !session);
  const personal = kind === "account" || kind === "reservations" || kind === "orders";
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
            <CatalogScreen kind={kind} selectedId={selectedId} onSelect={setSelectedId} onReserve={startBooking}
              onAddToCart={addToCart} onOpenCart={() => navigate("cart")} cartItems={cartItems} />
          )}
          {!sessionLoading && kind === "account" && (
            <AccountScreen key={session?.token || "guest"} session={session} onSaveSession={saveAccount}
              onLogout={signOut} onExplore={() => selectTab("vinyls")} onOrders={() => navigate("orders")} />
          )}
          {!sessionLoading && kind === "reservations" && (
            <ReservationScreen key={session?.token || "guest"} session={session} selectedServiceId={bookingService}
              onOpenAccount={() => { setReturnAfterLogin("reservations"); navigate("account"); }} onLogout={signOut}
              onBookingFinished={() => setBookingService(null)} />
          )}
          {!sessionLoading && kind === "cart" && (
            <CartScreen items={cartItems} session={session} checkoutKey={checkoutKey} initialNotice={cartNotice}
              initialNoticeError={cartNoticeError}
              onClearNotice={() => { setCartNotice(""); setCartNoticeError(false); }} onUpdateQuantity={updateCartQuantity}
              onRemove={(vinylId) => setCartItems((current) => removeCartItem(current, vinylId))}
              onReconcile={reconcileCartItems} onBrowse={() => selectTab("vinyls")}
              onOpenAccount={() => { setReturnAfterLogin("cart"); navigate("account"); }}
              onSessionExpired={handleCartSessionExpired} onOrderComplete={finishOrder}
              onViewOrders={() => navigate("orders")} />
          )}
          {!sessionLoading && kind === "orders" && (
            <OrderScreen key={session?.token || "guest"} session={session} selectedId={selectedId} onSelect={setSelectedId}
              onOpenAccount={() => { setReturnAfterLogin("orders"); navigate("account"); }}
              onSessionExpired={handleOrdersSessionExpired} />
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
