import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { fetchCatalog } from "./catalogApi";
import { cartHasInvalidQuantity, reconcileCart } from "./cart";
import { createOrder, createPaymentSession } from "./orderApi";
import { color, font, LoadingStatus, PageHeading, styles as layout } from "./design";
import form from "./formStyles";

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const emptyAddress = { name: "", address: "", postal_code: "", city: "", province: "", phone: "" };

function Choice({ label, description, selected, disabled, onPress }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }}
      disabled={disabled} onPress={onPress} style={[styles.choice, selected && form.chosen, disabled && form.disabled]}>
      <Text style={styles.choiceTitle}>{label}</Text>
      <Text style={layout.description}>{description}</Text>
    </Pressable>
  );
}

function CartLine({ item, onQuantity, onRemove }) {
  const invalid = item.quantity > item.available_stock || item.available_stock <= 0;
  return (
    <View style={styles.line} accessibilityLabel={`${item.name}, cantidad ${item.quantity}, ${money.format(item.unit_price)} por unidad`}>
      <View style={styles.lineCopy}>
        <Text style={styles.lineTitle}>{item.name}</Text>
        <Text style={layout.description}>{item.author}</Text>
        <Text style={styles.price}>{money.format(item.unit_price)} · stock {item.available_stock}</Text>
        {invalid && <Text style={form.error} accessibilityRole="alert">
          {item.available_stock > 0 ? `Reduce la cantidad a ${item.available_stock} o menos.` : "Este disco está agotado."}
        </Text>}
      </View>
      <View style={styles.quantity}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar una unidad de ${item.name}`}
          accessibilityState={{ disabled: item.quantity <= 1 }} disabled={item.quantity <= 1}
          onPress={() => onQuantity(item.vinyl_id, item.quantity - 1)} style={[styles.quantityButton, item.quantity <= 1 && form.disabled]}>
          <Text style={styles.quantityText}>−</Text>
        </Pressable>
        <Text style={styles.quantityValue}>{item.quantity}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Añadir una unidad de ${item.name}`}
          accessibilityState={{ disabled: item.quantity >= item.available_stock || item.quantity >= 99 }}
          disabled={item.quantity >= item.available_stock || item.quantity >= 99}
          onPress={() => onQuantity(item.vinyl_id, item.quantity + 1)} style={[styles.quantityButton,
            (item.quantity >= item.available_stock || item.quantity >= 99) && form.disabled]}>
          <Text style={styles.quantityText}>+</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${item.name} de la cesta`}
        onPress={() => onRemove(item.vinyl_id)} style={styles.remove}>
        <Text style={styles.removeText}>QUITAR</Text>
      </Pressable>
    </View>
  );
}

function AddressFields({ value, onChange }) {
  const fields = [
    ["name", "Nombre y apellidos", "name"],
    ["address", "Dirección", "street-address"],
    ["postal_code", "Código postal", "postal-code"],
    ["city", "Población", "address-level2"],
    ["province", "Provincia", "address-level1"],
    ["phone", "Teléfono", "tel"],
  ];
  return (
    <View>
      <Text style={form.section}>Dirección de envío</Text>
      {fields.map(([key, label, contentType]) => (
        <View key={key}>
          <Text style={form.label}>{label}</Text>
          <TextInput value={value[key]} onChangeText={(text) => onChange({ ...value, [key]: text })}
            accessibilityLabel={label} autoComplete={contentType}
            keyboardType={key === "postal_code" || key === "phone" ? "phone-pad" : "default"}
            maxLength={key === "postal_code" ? 5 : key === "phone" ? 30 : key === "address" ? 240 : 120}
            style={form.input} />
        </View>
      ))}
      <Text style={form.label}>País</Text>
      <Text style={[form.input, styles.readOnly]} accessibilityLabel="País, España">España</Text>
    </View>
  );
}

function validateAddress(address) {
  const missing = Object.entries(address).filter(([, value]) => !value.trim()).map(([key]) => key);
  if (missing.length) return "Completa todos los datos de envío.";
  if (!/^\d{5}$/.test(address.postal_code)) return "El código postal debe tener 5 cifras.";
  return "";
}

export default function CartScreen({
  items, session, checkoutKey, initialNotice, initialNoticeError = false, onClearNotice, onUpdateQuantity, onRemove,
  onReconcile, onBrowse, onOpenAccount, onSessionExpired, onOrderComplete, onViewOrders,
}) {
  const [phase, setPhase] = useState("cart");
  const [delivery, setDelivery] = useState("PICKUP");
  const [payment, setPayment] = useState("IN_STORE");
  const [address, setAddress] = useState(emptyAddress);
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changes, setChanges] = useState([]);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [completed, setCompleted] = useState(null);

  useEffect(() => {
    if (!items.length) return undefined;
    let active = true;
    setRefreshing(true);
    Promise.all(items.map((item) => fetchCatalog("vinyls", item.vinyl_id))).then((vinyls) => {
      if (!active) return;
      const result = reconcileCart(items, vinyls);
      setChanges(result.notices);
      onReconcile(result.items);
    }).catch((failure) => {
      if (active) setError(`No se pudo actualizar la cesta. ${failure.message}`);
    }).finally(() => {
      if (active) setRefreshing(false);
    });
    return () => { active = false; };
    // La actualización se ejecuta al abrir la cesta y en reintentos explícitos.
  }, [refreshAttempt]);

  function changeQuantity(vinylId, quantity) {
    setError("");
    try {
      onUpdateQuantity(vinylId, quantity);
    } catch (failure) {
      setError(failure.message);
    }
  }

  function continueToCheckout() {
    setError("");
    onClearNotice();
    if (!session) {
      onOpenAccount();
      return;
    }
    if (cartHasInvalidQuantity(items)) {
      setError("Revisa las cantidades y el stock antes de continuar.");
      return;
    }
    setPhase("checkout");
  }

  function selectDelivery(next) {
    setDelivery(next);
    if (next === "SHIPPING") setPayment("ONLINE");
    setError("");
  }

  async function confirmOrder() {
    setError("");
    if (!session) {
      onOpenAccount();
      return;
    }
    if (delivery === "SHIPPING") {
      const validation = validateAddress(address);
      if (validation) {
        setError(validation);
        return;
      }
    }
    if (cartHasInvalidQuantity(items)) {
      setError("Revisa las cantidades y el stock antes de confirmar.");
      setPhase("cart");
      return;
    }

    setBusy(true);
    try {
      const order = createdOrder || await createOrder(session, {
        idempotency_key: checkoutKey,
        items: items.map((item) => ({ vinyl_id: item.vinyl_id, quantity: item.quantity })),
        delivery_method: delivery,
        payment_method: payment,
        ...(delivery === "SHIPPING" ? { shipping_address: { ...address, country: "ES" } } : {}),
      });
      setCreatedOrder(order);
      let paymentSession = null;
      if (payment === "ONLINE") paymentSession = await createPaymentSession(session, order.id);
      setCompleted({ order, paymentSession });
      setPhase("complete");
      onOrderComplete();
    } catch (failure) {
      if (failure.sessionExpired) {
        await onSessionExpired(session.token, failure.message);
        return;
      }
      setError(failure.message || "No se pudo confirmar el pedido.");
      if (failure.stockConflict) {
        setPhase("cart");
        setRefreshAttempt((value) => value + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  if (completed) {
    const { order, paymentSession } = completed;
    return (
      <>
        <PageHeading title="PEDIDO CONFIRMADO" description={`PEDIDO #${order.id}`} />
        <View style={layout.inset}>
          <Text style={form.success} accessibilityRole="alert" accessibilityLiveRegion="polite">
            Pedido creado correctamente.
          </Text>
          <View style={styles.totals}>
            <Text style={styles.totalRow}>Productos: {money.format(order.subtotal)}</Text>
            <Text style={styles.totalRow}>Envío: {money.format(order.shipping_cost)}</Text>
            <Text style={styles.total}>Total: {money.format(order.total)}</Text>
          </View>
          <Text style={layout.description} accessibilityLiveRegion="polite">
            {order.payment_method === "IN_STORE"
              ? "Pagarás en la tienda cuando recojas el pedido."
              : `Pago online pendiente en Stripe. La sesión de prueba está preparada hasta ${new Date(paymentSession.expires_at).toLocaleString("es-ES")}.`}
          </Text>
          {onViewOrders && <Pressable onPress={onViewOrders} style={form.button} accessibilityRole="button">
            <Text style={form.buttonText}>VER MIS PEDIDOS</Text>
          </Pressable>}
          <Pressable onPress={onBrowse} style={form.button} accessibilityRole="button">
            <Text style={form.buttonText}>SEGUIR EXPLORANDO</Text>
          </Pressable>
        </View>
      </>
    );
  }

  if (!items.length) {
    return (
      <>
        <PageHeading title="CESTA" description="TU SELECCIÓN" />
        <View style={[layout.inset, styles.empty]}>
          <Text style={layout.description} accessibilityLiveRegion="polite">La cesta está vacía.</Text>
          <Pressable onPress={onBrowse} style={form.button} accessibilityRole="button">
            <Text style={form.buttonText}>VER DISCOS</Text>
          </Pressable>
        </View>
      </>
    );
  }

  if (phase === "checkout") {
    return (
      <>
        <Pressable accessibilityRole="button" onPress={() => setPhase("cart")} style={styles.back}>
          <Text style={layout.caption}>← VOLVER A LA CESTA</Text>
        </Pressable>
        <PageHeading title="ENTREGA Y PAGO" description="REVISA CÓMO QUIERES RECIBIRLO" />
        <View style={layout.inset}>
          <Text style={form.section}>Entrega</Text>
          <View accessibilityRole="radiogroup">
            <Choice label="Recogida en tienda" description="Sin gastos de envío" selected={delivery === "PICKUP"}
              onPress={() => selectDelivery("PICKUP")} />
            <Choice label="Envío a España" description="5 € calculados por la API" selected={delivery === "SHIPPING"}
              onPress={() => selectDelivery("SHIPPING")} />
          </View>
          <Text style={form.section}>Pago</Text>
          <View accessibilityRole="radiogroup">
            <Choice label="Pago en tienda" description="Disponible solo para recogida" selected={payment === "IN_STORE"}
              disabled={delivery === "SHIPPING"} onPress={() => setPayment("IN_STORE")} />
            <Choice label="Pago online" description="Sesión segura de Stripe en modo de pruebas" selected={payment === "ONLINE"}
              onPress={() => setPayment("ONLINE")} />
          </View>
          {delivery === "SHIPPING" && <AddressFields value={address} onChange={setAddress} />}
          {!!error && <Text style={form.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text>}
          {busy ? <LoadingStatus message={createdOrder ? "Preparando pago online" : "Confirmando pedido"} /> : (
            <Pressable onPress={confirmOrder} style={form.button} accessibilityRole="button">
              <Text style={form.buttonText}>{createdOrder ? "REINTENTAR PAGO" : "CONFIRMAR PEDIDO"}</Text>
            </Pressable>
          )}
        </View>
      </>
    );
  }

  return (
    <>
      <PageHeading title="CESTA" description={`${items.length} ${items.length === 1 ? "ARTÍCULO" : "ARTÍCULOS"}`} />
      <View style={layout.inset}>
        {!!initialNotice && <Text style={initialNoticeError ? form.error : form.success}
          accessibilityRole={initialNoticeError ? "alert" : undefined}
          accessibilityLiveRegion={initialNoticeError ? "assertive" : "polite"}>{initialNotice}</Text>}
        {changes.map((notice) => <Text key={notice} style={form.error} accessibilityRole="alert"
          accessibilityLiveRegion="assertive">{notice}</Text>)}
        {!!error && <Text style={form.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text>}
        {refreshing && <LoadingStatus message="Actualizando stock y precios" />}
        {items.map((item) => <CartLine key={item.vinyl_id} item={item} onQuantity={changeQuantity} onRemove={onRemove} />)}
        <Pressable onPress={continueToCheckout} style={[form.button, refreshing && form.disabled]}
          disabled={refreshing} accessibilityRole="button" accessibilityState={{ disabled: refreshing }}>
          <Text style={form.buttonText}>{session ? "CONTINUAR A ENTREGA" : "INICIAR SESIÓN PARA CONTINUAR"}</Text>
        </Pressable>
        {!!error && <Pressable onPress={() => { setError(""); setRefreshAttempt((value) => value + 1); }}
          style={form.secondary} accessibilityRole="button">
          <Text style={form.secondaryText}>ACTUALIZAR CESTA</Text>
        </Pressable>}
        <Pressable onPress={onBrowse} style={form.secondary} accessibilityRole="button">
          <Text style={form.secondaryText}>SEGUIR COMPRANDO</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 48, paddingHorizontal: 20, justifyContent: "center" },
  empty: { paddingVertical: 28 },
  line: { paddingVertical: 18, borderBottomWidth: 1, borderColor: color.border, gap: 12 },
  lineCopy: { gap: 3 },
  lineTitle: { color: color.ink, fontFamily: font.bold, fontSize: 17 },
  price: { color: color.ink, fontFamily: font.monoBold, fontSize: 12 },
  quantity: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start" },
  quantityButton: { width: 48, height: 48, borderWidth: 1, borderColor: color.ink, alignItems: "center", justifyContent: "center" },
  quantityText: { color: color.ink, fontFamily: font.bold, fontSize: 22 },
  quantityValue: { minWidth: 52, textAlign: "center", color: color.ink, fontFamily: font.monoBold, fontSize: 16 },
  remove: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center" },
  removeText: { color: color.red, fontFamily: font.monoBold, fontSize: 12 },
  choice: { borderWidth: 1, borderColor: color.border, padding: 14, marginTop: 8, gap: 4, minHeight: 68 },
  choiceTitle: { color: color.ink, fontFamily: font.bold, fontSize: 16 },
  readOnly: { backgroundColor: color.panel },
  totals: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.border, paddingVertical: 14, marginVertical: 18, gap: 6 },
  totalRow: { color: color.ink, fontFamily: font.body },
  total: { color: color.ink, fontFamily: font.bold, fontSize: 19 },
});
