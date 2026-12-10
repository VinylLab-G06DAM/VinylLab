import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo, Alert, findNodeHandle, Pressable, StyleSheet, Text, View,
} from "react-native";
import { cancelOrder, getOrder, listOrders } from "./orderApi";
import { color, font, LoadingStatus, PageHeading, styles as layout } from "./design";
import form from "./formStyles";

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const fulfillmentNames = {
  PENDING: "Pendiente", PREPARING: "En preparación", READY: "Listo para entregar",
  DELIVERED: "Entregado", CANCELLED: "Cancelado",
};
const paymentNames = {
  PENDING: "Pendiente", PAID: "Pagado", REFUND_PENDING: "Reembolso solicitado",
  REFUNDED: "Reembolso confirmado", CANCELLED: "Cancelado",
};

function dateLabel(value) {
  return new Date(value).toLocaleString("es-ES", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function deliveryLabel(order) {
  return order.delivery_method === "SHIPPING" ? "Envío a España" : "Recogida en tienda";
}

function paymentMethodLabel(order) {
  return order.payment_method === "ONLINE" ? "Pago online" : "Pago en tienda";
}

function refundMessage(order) {
  if (order.payment_status === "REFUND_PENDING") {
    return "Reembolso solicitado. Pendiente de confirmación de Stripe.";
  }
  if (order.payment_status === "REFUNDED") return "Reembolso confirmado.";
  return "";
}

function Status({ label, value }) {
  return (
    <View style={styles.status} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Text style={styles.statusValue}>{value}</Text>
    </View>
  );
}

export default function OrderScreen({ session, selectedId, onSelect, onOpenAccount, onSessionExpired }) {
  const [orders, setOrders] = useState([]);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const cancelControl = useRef(null);
  const backControl = useRef(null);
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

  async function reportFailure(failure) {
    if (failure.sessionExpired) {
      try {
        await onSessionExpired(session.token, failure.message);
      } catch {
        setError("La sesión ha caducado. No se pudo borrar del dispositivo. Intenta cerrar sesión.");
      }
      return;
    }
    setError(failure.message || "No se pudieron consultar tus pedidos.");
  }

  useEffect(() => {
    if (!session) {
      setLoading(false);
      setOrders([]);
      setOrder(null);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setMessage("");
    const request = selectedId === null
      ? listOrders(session, controller.signal)
      : getOrder(session, selectedId, controller.signal);
    request.then((data) => {
      if (controller.signal.aborted) return;
      if (selectedId === null) {
        setOrders([...data].sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at)));
        setOrder(null);
      } else {
        setOrder(data);
      }
    }).catch((failure) => {
      if (!controller.signal.aborted) return reportFailure(failure);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [session?.token, session?.user?.id, selectedId, attempt]);

  async function cancelSelected() {
    if (busy || !order) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const cancelled = await cancelOrder(session, order.id);
      setOrder(cancelled);
      const nextMessage = cancelled.payment_status === "REFUND_PENDING"
        ? "Pedido cancelado. Reembolso solicitado."
        : cancelled.payment_status === "REFUNDED"
          ? "Pedido cancelado. Reembolso confirmado."
          : "Pedido cancelado.";
      setMessage(nextMessage);
      focusAfterDialog(() => backControl.current);
    } catch (failure) {
      if (failure.sessionExpired) {
        await reportFailure(failure);
      } else {
        try {
          const current = await getOrder(session, order.id);
          setOrder(current);
        } catch (refreshFailure) {
          if (refreshFailure.sessionExpired) {
            await reportFailure(refreshFailure);
            return;
          }
        }
        setError(failure.message || "No se pudo cancelar el pedido. Actualiza su estado.");
        focusAfterDialog(() => cancelControl.current || backControl.current);
      }
    } finally {
      setBusy(false);
    }
  }

  function confirmCancel() {
    const restoreCancelControl = () => focusAfterDialog(() => cancelControl.current);
    Alert.alert("Cancelar pedido", `¿Quieres cancelar el pedido #${order.id}?`, [
      { text: "Volver", style: "cancel", onPress: restoreCancelControl },
      { text: "Cancelar pedido", style: "destructive", onPress: cancelSelected },
    ], { cancelable: true, onDismiss: restoreCancelControl });
  }

  if (!session) {
    return (
      <>
        <PageHeading title="MIS PEDIDOS" description="HISTORIAL DE COMPRAS" />
        <View style={[layout.inset, styles.empty]}>
          <Text style={layout.description}>Inicia sesión para consultar y cancelar tus pedidos.</Text>
          <Pressable onPress={onOpenAccount} style={form.button} accessibilityRole="button">
            <Text style={form.buttonText}>INICIAR SESIÓN</Text>
          </Pressable>
        </View>
      </>
    );
  }

  if (selectedId !== null) {
    return (
      <>
        <PageHeading title={order ? `PEDIDO #${order.id}` : "DETALLE DEL PEDIDO"}
          description={order ? dateLabel(order.created_at) : "CONSULTA DEL PEDIDO"} />
        <View style={layout.inset}>
          <Pressable ref={backControl} onPress={() => onSelect(null)} style={form.secondary}
            accessibilityRole="button">
            <Text style={form.secondaryText}>VOLVER A MIS PEDIDOS</Text>
          </Pressable>
          {loading && <LoadingStatus message="Cargando detalle del pedido" />}
          {error ? <Text style={form.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text> : null}
          {message ? <Text style={form.success} accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</Text> : null}
          {!loading && !order && (
            <Pressable onPress={() => setAttempt((value) => value + 1)} style={form.button} accessibilityRole="button">
              <Text style={form.buttonText}>VOLVER A INTENTAR</Text>
            </Pressable>
          )}
          {order && <>
            <View style={styles.statuses}>
              <Status label="Preparación" value={fulfillmentNames[order.fulfillment_status]} />
              <Status label="Pago" value={paymentNames[order.payment_status]} />
            </View>
            {refundMessage(order) ? (
              <Text style={styles.refund} accessibilityLiveRegion="polite">{refundMessage(order)}</Text>
            ) : null}
            <Text style={form.section}>Artículos</Text>
            {order.lines.map((line) => (
              <View key={line.id} style={styles.line} accessible
                accessibilityLabel={`${line.vinyl_name}, ${line.quantity} unidades, ${money.format(line.line_total)}`}>
                <View style={styles.lineCopy}>
                  <Text style={styles.lineTitle}>{line.vinyl_name}</Text>
                  <Text style={layout.description}>{line.quantity} × {money.format(line.unit_price)}</Text>
                </View>
                <Text style={styles.lineTotal}>{money.format(line.line_total)}</Text>
              </View>
            ))}
            <View style={styles.summary}>
              <Text style={styles.summaryRow}>Productos: {money.format(order.subtotal)}</Text>
              <Text style={styles.summaryRow}>Envío: {money.format(order.shipping_cost)}</Text>
              <Text style={styles.total}>Total: {money.format(order.total)}</Text>
            </View>
            <Text style={form.section}>Entrega y pago</Text>
            <Text style={layout.description}>{deliveryLabel(order)}</Text>
            <Text style={layout.description}>{paymentMethodLabel(order)}</Text>
            {order.shipping_address && (
              <Text style={[layout.description, styles.address]}>
                {order.shipping_address.name}{"\n"}{order.shipping_address.address}{"\n"}
                {order.shipping_address.postal_code} {order.shipping_address.city}, {order.shipping_address.province}
              </Text>
            )}
            {order.fulfillment_status !== "DELIVERED" && order.fulfillment_status !== "CANCELLED" && (
              <Pressable ref={cancelControl} onPress={confirmCancel} disabled={busy}
                accessibilityRole="button" accessibilityState={{ disabled: busy }}
                style={[form.secondary, busy && form.disabled]}>
                <Text style={form.secondaryText}>CANCELAR PEDIDO</Text>
              </Pressable>
            )}
            {busy && <LoadingStatus message="Cancelando pedido" />}
          </>}
        </View>
      </>
    );
  }

  return (
    <>
      <PageHeading title="MIS PEDIDOS" description="HISTORIAL DE COMPRAS" />
      <View style={layout.inset}>
        {loading && <LoadingStatus message="Cargando pedidos" />}
        {error ? <Text style={form.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text> : null}
        {!loading && error ? (
          <Pressable onPress={() => setAttempt((value) => value + 1)} style={form.button} accessibilityRole="button">
            <Text style={form.buttonText}>VOLVER A INTENTAR</Text>
          </Pressable>
        ) : null}
        {!loading && !error && !orders.length ? (
          <Text style={[layout.description, styles.empty]} accessibilityLiveRegion="polite">Todavía no tienes pedidos.</Text>
        ) : null}
        {!loading && !error && orders.map((item) => (
          <Pressable key={item.id} onPress={() => onSelect(item.id)} style={form.row} accessibilityRole="button"
            accessibilityLabel={`Abrir pedido ${item.id}, ${dateLabel(item.created_at)}, ${deliveryLabel(item)}, preparación ${fulfillmentNames[item.fulfillment_status]}, pago ${paymentNames[item.payment_status]}, total ${money.format(item.total)}`}>
            <View style={styles.cardHeading}>
              <Text style={form.rowTitle}>PEDIDO #{item.id}</Text>
              <Text style={styles.cardTotal}>{money.format(item.total)}</Text>
            </View>
            <Text style={form.rowText}>{dateLabel(item.created_at)}</Text>
            <Text style={form.rowText}>{deliveryLabel(item)}</Text>
            <Text style={form.rowText}>Preparación: {fulfillmentNames[item.fulfillment_status]}</Text>
            <Text style={form.rowText}>Pago: {paymentNames[item.payment_status]}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 28 },
  statuses: { flexDirection: "row", gap: 8, marginTop: 18 },
  status: { flex: 1, borderWidth: 1, borderColor: color.border, padding: 12, gap: 5 },
  statusLabel: { color: color.muted, fontFamily: font.mono, fontSize: 10, textTransform: "uppercase" },
  statusValue: { color: color.ink, fontFamily: font.bold, fontSize: 15 },
  refund: { color: color.success, fontFamily: font.bold, lineHeight: 21, marginTop: 12 },
  line: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: color.border },
  lineCopy: { flex: 1, gap: 4 },
  lineTitle: { color: color.ink, fontFamily: font.bold, fontSize: 16 },
  lineTotal: { color: color.ink, fontFamily: font.monoBold, fontSize: 12 },
  summary: { borderBottomWidth: 1, borderColor: color.border, paddingVertical: 16, gap: 6 },
  summaryRow: { color: color.muted, fontFamily: font.body },
  total: { color: color.ink, fontFamily: font.bold, fontSize: 19, marginTop: 2 },
  address: { marginTop: 8 },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardTotal: { marginLeft: "auto", color: color.ink, fontFamily: font.monoBold },
});
