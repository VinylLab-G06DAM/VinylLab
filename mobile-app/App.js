import React, { useEffect, useRef, useState } from "react";
import { BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
import RentalScreen from "./src/RentalScreen";
import ReservationScreen from "./src/ReservationScreen";
import { addCartItem, reconcileCart, removeCartItem, setCartQuantity } from "./src/cart";
import { createCheckoutKey } from "./src/orderApi";
import { homeServiceHighlights, homeVinylHighlights } from "./src/catalogArtwork";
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
  const monogram = session?.user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "VL";
  return (
    <>
      <PageHeading variant="home" title={firstName ? `HOLA,\n${firstName.toUpperCase()}.` : "HOLA,\nVINYLLAB."}
        description="Explora los discos de la tienda y reserva un servicio." monogram={monogram} />
      <View style={styles.homeActions}>
        {[
          ["services", "Reservar un\nservicio", "Explorar servicios"],
          ["vinyls", "Discos", "Ver discos"],
          ["orders", "La tienda", "Mis pedidos"],
        ].map(([key, label, accessibilityLabel]) => (
          <Pressable key={key} style={styles.homeAction} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
            onPress={() => onNavigate(key)}>
            <Icon name={key} />
            <Text style={styles.homeActionLabel}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.homeSection}>
        <View style={styles.homeSectionHeader}>
          <View>
            <Text style={layout.caption}>LO QUE HACEMOS</Text>
            <Text accessibilityRole="header" style={styles.homeSectionTitle}>SERVICIOS</Text>
          </View>
          <Pressable onPress={() => onNavigate("services")} accessibilityRole="button" accessibilityLabel="Ver todos los servicios">
            <Text style={styles.homeSectionLink}>VER TODOS  →</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.homeHighlights}>
          {homeServiceHighlights.map((item) => (
            <Pressable key={item.id} onPress={() => onNavigate("services")} accessibilityRole="button"
              accessibilityLabel={`Ver ${item.name}`} style={styles.homeHighlight}>
              <Image source={item.artwork} resizeMode="cover" style={styles.homeHighlightImage} accessible={false} />
              <Text style={styles.homeHighlightPrice}>{item.price} €</Text>
              <Text style={styles.homeHighlightTitle}>{item.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <View style={styles.homeVinylSection}>
        <View style={styles.homeSectionHeader}>
          <View>
            <Text style={layout.caption}>CATÁLOGO FÍSICO</Text>
            <Text accessibilityRole="header" style={styles.homeSectionTitle}>DISCOS DESTACADOS</Text>
          </View>
          <Pressable onPress={() => onNavigate("vinyls")} accessibilityRole="button"
            accessibilityLabel="Ver catálogo de discos">
            <Text style={styles.homeSectionLink}>VER DISCOS  →</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.homeVinylHighlights}>
          {homeVinylHighlights.map((item) => (
            <Pressable key={item.id} onPress={() => onNavigate("vinyls")} accessibilityRole="button"
              accessibilityLabel={`Ver disco destacado ${item.name}, ${item.author}, ${item.price}, ${item.availability}`}
              style={styles.homeVinylHighlight}>
              <Image source={item.artwork} resizeMode="cover" style={styles.homeVinylCover} accessible={false} />
              <Text numberOfLines={2} style={styles.homeVinylTitle}>{item.name}</Text>
              <Text numberOfLines={1} style={styles.homeVinylAuthor}>{item.author}</Text>
              <Text numberOfLines={1} style={styles.homeVinylPrice}>{item.price}</Text>
              <View style={styles.homeVinylAvailability} accessible={false}>
                <View style={styles.homeVinylAvailabilityDot} />
                <Text style={styles.homeVinylAvailabilityText}>{item.availability}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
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

  async function handleRentalsSessionExpired(expectedToken, notice) {
    setReturnAfterLogin("rentals");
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
  const personal = kind === "account" || kind === "reservations" || kind === "orders" || kind === "rentals";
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
              onAddToCart={addToCart} onOpenCart={() => navigate("cart")} cartItems={cartItems} session={session}
              onOpenAccount={() => { setReturnAfterLogin("vinyls"); navigate("account"); }}
              onSessionExpired={handleRentalsSessionExpired} onOpenRentals={() => navigate("rentals")} />
          )}
          {!sessionLoading && kind === "account" && (
            <AccountScreen key={session?.token || "guest"} session={session} onSaveSession={saveAccount}
              onLogout={signOut} onExplore={() => selectTab("vinyls")} onOrders={() => navigate("orders")}
              onRentals={() => navigate("rentals")} />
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
          {!sessionLoading && kind === "rentals" && (
            <RentalScreen key={session?.token || "guest"} session={session}
              onOpenAccount={() => { setReturnAfterLogin("rentals"); navigate("account"); }}
              onSessionExpired={handleRentalsSessionExpired} />
          )}
        </ScrollView>
        <Tabs items={tabs} selected={kind === "orders" || kind === "rentals" ? "account" : kind}
          onSelect={selectTab} navigation />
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
  homeActions: { flexDirection: "row", borderBottomWidth: 1, borderColor: color.border },
  homeAction: { flex: 1, minHeight: 102, padding: 14, gap: 10, borderRightWidth: 1, borderColor: color.border },
  homeActionLabel: { fontFamily: font.bold, color: color.ink, fontSize: 14, lineHeight: 17 },
  homeSection: { paddingTop: 28, paddingBottom: 8, borderBottomWidth: 1, borderColor: color.border },
  homeSectionHeader: { paddingHorizontal: 20, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  homeSectionTitle: { marginTop: 4, fontFamily: font.display, color: color.ink, fontSize: 22, letterSpacing: -0.44 },
  homeSectionLink: { paddingVertical: 8, fontFamily: font.mono, color: color.ink, fontSize: 9, textDecorationLine: "underline" },
  homeHighlights: { paddingHorizontal: 20, paddingTop: 14, gap: 12 },
  homeHighlight: { width: 246, minHeight: 184 },
  homeHighlightImage: { width: 246, height: 120, backgroundColor: color.ink },
  homeHighlightPrice: { position: "absolute", left: 0, top: 91, paddingHorizontal: 8, paddingVertical: 5,
    backgroundColor: color.ink, color: color.paper, fontFamily: font.mono, fontSize: 10 },
  homeHighlightTitle: { marginTop: 9, fontFamily: font.bold, color: color.ink, fontSize: 16 },
  homeVinylSection: { paddingTop: 30, paddingBottom: 28, borderBottomWidth: 1, borderColor: color.border },
  homeVinylHighlights: { paddingHorizontal: 20, paddingTop: 14, gap: 14 },
  homeVinylHighlight: { width: 140, minHeight: 224, gap: 4 },
  homeVinylCover: { width: 140, height: 140, marginBottom: 4, backgroundColor: color.ink },
  homeVinylTitle: { minHeight: 17, color: color.ink, fontFamily: font.bold, fontSize: 14, letterSpacing: -0.14 },
  homeVinylAuthor: { color: color.muted, fontFamily: font.body, fontSize: 12 },
  homeVinylPrice: { paddingTop: 4, color: color.ink, fontFamily: font.mono, fontSize: 10 },
  homeVinylAvailability: { flexDirection: "row", alignItems: "center", gap: 5 },
  homeVinylAvailabilityDot: { width: 6, height: 6, backgroundColor: color.ink },
  homeVinylAvailabilityText: { color: color.ink, fontFamily: font.monoBold, fontSize: 8.5,
    letterSpacing: 0.51, textTransform: "uppercase" },
});
