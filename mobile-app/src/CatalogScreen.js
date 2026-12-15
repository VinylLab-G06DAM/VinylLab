import React, { useEffect, useRef, useState } from "react";
import { AppState, Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { fetchCatalog } from "./catalogApi";
import { color, font, Icon, LoadingStatus, PageHeading, styles as layout } from "./design";
import { artworkForService, artworkForVinyl } from "./catalogArtwork";
import { createRental, createRentalKey } from "./rentalApi";
import form from "./formStyles";

const formatPrice = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 0 });
const STOCK_REFRESH_MS = 10000;

function VinylArtwork({ item, style }) {
  const [failed, setFailed] = useState(false);
  const localArtwork = artworkForVinyl(item);
  const remoteArtwork = item?.cover_url && !failed ? { uri: item.cover_url } : null;
  return (
    <View style={[styles.cover, style]}>
      {localArtwork || remoteArtwork
        ? <Image source={localArtwork || remoteArtwork} resizeMode="cover" style={styles.coverImage}
          onError={() => setFailed(true)} accessible={false} />
        : <Icon name="vinyls" />}
    </View>
  );
}

function ServiceArtwork({ item, detail = false }) {
  return (
    <View style={detail ? styles.serviceArtworkDetail : styles.serviceArtworkThumb}>
      <Image source={artworkForService(item)} resizeMode="cover" style={styles.coverImage} accessible={false} />
    </View>
  );
}

function CatalogCard({ item, vinyl, singleColumn, onPress }) {
  const metadata = vinyl ? item.author : `${item.duration_minutes} min`;
  const price = formatPrice.format(item.price);
  const soldOut = vinyl && item.stock <= 0;
  const label = [`Ver ${item.name}`, metadata, price, soldOut && "agotado"].filter(Boolean).join(", ");
  return (
    <Pressable onPress={onPress} style={[styles.card, vinyl && styles.gridCard, vinyl && singleColumn && styles.singleColumn]} accessibilityRole="button"
      accessibilityLabel={label}>
      {vinyl
        ? <VinylArtwork key={`${item.id}:${item.cover_url || "local"}`} item={item} style={styles.gridCover} />
        : <ServiceArtwork item={item} />}
      <View style={styles.cardCopy}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={layout.caption}>{metadata}</Text>
        <Text style={styles.price}>{price}</Text>
        {soldOut && <Text style={styles.soldOut}>AGOTADO</Text>}
      </View>
      {!vinyl && <Icon name="arrow" />}
    </Pressable>
  );
}

function Fact({ label, value }) {
  return (
    <View style={styles.fact}>
      <Text style={layout.caption}>{label}</Text>
      <Text style={styles.cardTitle}>{value}</Text>
    </View>
  );
}

function CatalogDetail({
  item, vinyl, onReserve, onAddToCart, cartQuantity, session, onOpenAccount, onSessionExpired, onOpenRentals,
}) {
  const [mode, setMode] = useState("purchase");
  const [rentalBusy, setRentalBusy] = useState(false);
  const [rentalError, setRentalError] = useState("");
  const [rentalMessage, setRentalMessage] = useState("");
  const [rentalReserved, setRentalReserved] = useState(false);
  const rentalKey = useRef(createRentalKey());

  useEffect(() => {
    setMode("purchase");
    setRentalError("");
    setRentalMessage("");
    setRentalReserved(false);
    rentalKey.current = createRentalKey();
  }, [item.id, vinyl]);

  if (!vinyl) {
    return (
      <View style={layout.inset}>
        <ServiceArtwork item={item} detail />
        <Text accessibilityRole="header" style={styles.serviceTitle}>{item.name}</Text>
        {!!item.description && <Text style={layout.description}>{item.description}</Text>}
        <View style={styles.facts}>
          <Fact label="DURACIÓN" value={`${item.duration_minutes} min`} />
          <Fact label="PRECIO ORIENTATIVO" value={formatPrice.format(item.price)} />
        </View>
        <Pressable onPress={() => onReserve(item.id)} style={form.button} accessibilityRole="button">
          <Text style={form.buttonText}>ELEGIR DÍA Y HORA</Text>
        </Pressable>
      </View>
    );
  }
  const facts = [
    ["AÑO", item.release_year], ["SELLO", item.label], ["GÉNERO", item.genre],
  ].filter(([, value]) => value != null && value !== "");
  const rentalAvailable = item.rental_available !== false && typeof item.rental_price === "number";
  const rentalDays = item.rental_days || 7;
  const renting = mode === "rental" && rentalAvailable;
  const displayedPrice = renting ? item.rental_price : item.price;

  function chooseMode(next) {
    setMode(next);
    setRentalError("");
  }

  async function reserveRental() {
    if (!session) {
      onOpenAccount();
      return;
    }
    setRentalBusy(true);
    setRentalError("");
    setRentalMessage("");
    try {
      const rental = await createRental(session, item.id, rentalKey.current);
      rentalKey.current = createRentalKey();
      setRentalReserved(true);
      setRentalMessage(`Alquiler reservado durante 48 h. Recógelo antes del ${new Date(rental.hold_expires_at).toLocaleString("es-ES", {
        dateStyle: "medium", timeStyle: "short",
      })}.`);
    } catch (failure) {
      if (failure.sessionExpired) await onSessionExpired(session.token, failure.message);
      else setRentalError(failure.message);
    } finally {
      setRentalBusy(false);
    }
  }

  return (
    <>
      <View style={styles.vinylHero}>
        <VinylArtwork key={`${item.id}:${item.cover_url || "local"}`} item={item} />
        <View style={styles.vinylCopy}>
          <Text accessibilityRole="header" style={styles.vinylTitle}>{item.name}</Text>
          <Text style={[layout.description, layout.onInk]}>{item.author}</Text>
          <View style={styles.vinylPriceRow}>
            <Text style={styles.vinylPrice}>{formatPrice.format(displayedPrice)}</Text>
            {renting && <Text style={styles.vinylRentalPeriod}>/ {rentalDays} DÍAS</Text>}
          </View>
        </View>
      </View>
      <View style={layout.inset}>
        <View style={styles.facts}>
          {facts.map(([label, value]) => <Fact key={label} label={label} value={value} />)}
        </View>
        {item.description ? <View style={styles.note}><Text style={layout.description}>{item.description}</Text></View> : null}
        <Text style={item.stock <= 0 ? styles.soldOut : styles.stock}>
          {item.stock <= 0 ? "AGOTADO" : `${item.stock} ${item.stock === 1 ? "ejemplar disponible" : "ejemplares disponibles"}`}
        </Text>
        {rentalAvailable && <>
          <View style={styles.modeHeader}>
            <Text style={layout.caption}>¿CÓMO LO QUIERES?</Text>
            <Text style={styles.modeStock}>{item.stock} {item.stock === 1 ? "EJEMPLAR" : "EJEMPLARES"} DISPONIBLE{item.stock === 1 ? "" : "S"}</Text>
          </View>
          <View style={styles.modeOptions} accessibilityRole="radiogroup">
            <Pressable onPress={() => chooseMode("purchase")} accessibilityRole="radio"
              accessibilityState={{ checked: mode === "purchase" }}
              style={[styles.modeOption, mode === "purchase" && styles.modeOptionSelected]}>
              <Text style={[styles.modeName, mode === "purchase" && styles.modeTextSelected]}>□ COMPRA</Text>
              <Text style={[styles.modePrice, mode === "purchase" && styles.modeTextSelected]}>{formatPrice.format(item.price)}</Text>
              <Text style={[styles.modeDetail, mode === "purchase" && styles.modeDetailSelected]}>Pagas y recoges en tienda</Text>
            </Pressable>
            <Pressable onPress={() => chooseMode("rental")} accessibilityRole="radio"
              accessibilityState={{ checked: mode === "rental" }}
              style={[styles.modeOption, mode === "rental" && styles.modeOptionSelected]}>
              <Text style={[styles.modeName, mode === "rental" && styles.modeTextSelected]}>□ ALQUILER</Text>
              <Text style={[styles.modePrice, mode === "rental" && styles.modeTextSelected]}>
                {formatPrice.format(item.rental_price)} / {rentalDays} días
              </Text>
              <Text style={[styles.modeDetail, mode === "rental" && styles.modeDetailSelected]}>Devuélvelo {rentalDays} días después de recogerlo</Text>
            </Pressable>
          </View>
        </>}
        {!renting && !!cartQuantity && <Text style={styles.inCart} accessibilityLiveRegion="polite">
          {cartQuantity} {cartQuantity === 1 ? "unidad" : "unidades"} en la cesta
        </Text>}
        {renting ? <>
          <Text style={styles.rentalNotice}>Reservamos el ejemplar 48 h. La fecha límite de devolución se confirma al recogerlo.</Text>
          <Pressable onPress={reserveRental}
            style={[form.button, (item.stock <= 0 || rentalBusy || rentalReserved) && form.disabled]}
            disabled={item.stock <= 0 || rentalBusy || rentalReserved} accessibilityRole="button"
            accessibilityState={{ disabled: item.stock <= 0 || rentalBusy || rentalReserved }}>
            <Text style={form.buttonText}>{item.stock <= 0 ? "SIN STOCK" : !session ? "INICIAR SESIÓN PARA ALQUILAR" :
              rentalBusy ? "RESERVANDO ALQUILER" : rentalReserved ? "ALQUILER RESERVADO" : "RESERVAR ALQUILER"}</Text>
          </Pressable>
          {!!rentalMessage && <>
            <Text style={form.success} accessibilityLiveRegion="polite">{rentalMessage}</Text>
            <Pressable onPress={onOpenRentals} style={form.secondary} accessibilityRole="button">
              <Text style={form.secondaryText}>VER MIS ALQUILERES</Text>
            </Pressable>
          </>}
          {!!rentalError && <Text style={form.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{rentalError}</Text>}
        </> : <Pressable onPress={() => onAddToCart(item)} style={[form.button, item.stock <= 0 && form.disabled]}
          disabled={item.stock <= 0} accessibilityRole="button" accessibilityState={{ disabled: item.stock <= 0 }}>
          <Text style={form.buttonText}>{item.stock <= 0 ? "SIN STOCK" : "AÑADIR A LA CESTA"}</Text>
        </Pressable>}
      </View>
    </>
  );
}

function VinylResults({ items, query, onQuery, genre, onGenre, sort, onSort, onSelect }) {
  const { fontScale, width } = useWindowDimensions();
  const genres = [...new Set(items.map((item) => item.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const filter = query.trim().toLocaleLowerCase("es");
  const activeGenre = genres.includes(genre) ? genre : "";
  const matching = items.filter((item) => (!activeGenre || item.genre === activeGenre) &&
    `${item.name} ${item.author}`.toLocaleLowerCase("es").includes(filter)).sort((left, right) => {
      if (sort === "price") return left.price - right.price;
      if (sort === "title") return left.name.localeCompare(right.name, "es");
      return 0;
    });
  return (
    <>
      <TextInput value={query} onChangeText={onQuery} accessibilityLabel="Buscar por disco o artista"
        placeholder="Buscar por disco o artista" placeholderTextColor={color.muted}
        style={[form.input, styles.search]} returnKeyType="search" />
      {!!genres.length && (
        <View style={styles.filters}>
          {["", ...genres].map((value) => (
            <Pressable key={value} onPress={() => onGenre(value)} accessibilityRole="button"
              accessibilityState={{ selected: activeGenre === value }}
              style={[styles.filter, activeGenre === value && styles.filterSelected]}>
              <Text style={layout.caption}>{value || "Todos"}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.resultsRow}>
        <Text accessibilityLiveRegion="polite" style={layout.caption}>
          {matching.length === 0 ? "No encontramos discos con esos filtros." :
            `${matching.length} ${matching.length === 1 ? "disco" : "discos"}`}
        </Text>
        <Pressable onPress={() => onSort(sort === "relevance" ? "title" : sort === "title" ? "price" : "relevance")}
          accessibilityRole="button" accessibilityLabel={`Cambiar orden. Actual: ${sort === "price" ? "precio" : sort === "title" ? "título" : "catálogo"}`}
          style={styles.order}>
          <Text style={layout.caption}>ORDEN: {sort === "price" ? "PRECIO" : sort === "title" ? "TÍTULO" : "CATÁLOGO"}</Text>
        </Pressable>
      </View>
      <View style={styles.grid}>
        {matching.map((item) => <CatalogCard key={item.id} item={item} vinyl
          singleColumn={fontScale > 1.35 || width < 330} onPress={() => onSelect(item.id)} />)}
      </View>
    </>
  );
}

export default function CatalogScreen({
  kind, selectedId, onSelect, onReserve, onAddToCart, onOpenCart, cartItems = [], session,
  onOpenAccount, onSessionExpired, onOpenRentals,
}) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState("relevance");
  const vinyl = kind === "vinyls";
  const detail = selectedId !== null;
  const key = `${kind}:${selectedId}:${attempt}`;
  const current = result?.key === key ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;

    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const data = await fetchCatalog(kind, selectedId, controller.signal);
        if (!controller.signal.aborted) setResult({ key, data });
      } catch (failure) {
        if (!controller.signal.aborted) setResult({ key, error: failure.message });
      } finally {
        loading = false;
      }
    }

    refresh();
    const timer = vinyl ? setInterval(() => {
      if (AppState.currentState === "active") refresh();
    }, STOCK_REFRESH_MS) : null;
    const subscription = vinyl ? AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    }) : null;

    return () => {
      clearInterval(timer);
      subscription?.remove();
      controller.abort();
    };
  }, [kind, selectedId, key, vinyl]);

  return (
    <>
      {detail ? (
        <Pressable accessibilityRole="button" onPress={() => onSelect(null)} style={styles.back}>
          <Text style={layout.caption}>← {vinyl ? "VOLVER A DISCOS" : "VOLVER A SERVICIOS"}</Text>
        </Pressable>
      ) : <PageHeading title={vinyl ? "DISCOS" : "SERVICIOS"}
        description={vinyl ? "CATÁLOGO DE VINILOS" : "SERVICIOS DISPONIBLES"} />}
      {vinyl && cartItems.length > 0 && (
        <View style={layout.inset}>
          <Pressable onPress={onOpenCart} accessibilityRole="button" style={styles.cartLink}>
            <Text style={styles.cartLinkText}>VER CESTA · {cartItems.reduce((sum, item) => sum + item.quantity, 0)}</Text>
            <Icon name="arrow" />
          </Pressable>
        </View>
      )}
      {!current && <LoadingStatus message={`Cargando ${detail ? "ficha" : "catálogo"}`} />}
      {current?.error && (
        <View style={[layout.inset, styles.state]}>
          <Text style={form.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{current.error}</Text>
          <Pressable onPress={() => setAttempt((value) => value + 1)} style={form.button} accessibilityRole="button">
            <Text style={form.buttonText}>VOLVER A INTENTAR</Text>
          </Pressable>
        </View>
      )}
      {current?.data && (detail
        ? <CatalogDetail item={current.data} vinyl={vinyl} onReserve={onReserve} onAddToCart={onAddToCart}
          cartQuantity={vinyl ? cartItems.find((item) => item.vinyl_id === current.data.id)?.quantity : 0}
          session={session} onOpenAccount={onOpenAccount} onSessionExpired={onSessionExpired} onOpenRentals={onOpenRentals} />
        : (
          <View style={layout.inset}>
            {!current.data.length && <Text style={[layout.description, styles.state]} accessibilityLiveRegion="polite">
              Todavía no hay {vinyl ? "discos" : "servicios"} disponibles.
            </Text>}
            {current.data.length > 0 && (vinyl
              ? <VinylResults items={current.data} query={query} onQuery={setQuery} genre={genre} onGenre={setGenre}
                sort={sort} onSort={setSort} onSelect={onSelect} />
              : current.data.map((item) => <CatalogCard key={item.id} item={item} onPress={() => onSelect(item.id)} />))}
          </View>
        ))}
    </>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: "center", paddingVertical: 28, gap: 8 },
  back: { minHeight: 48, paddingHorizontal: 20, justifyContent: "center" },
  card: { minHeight: 96, paddingVertical: 15, gap: 14, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderColor: color.border },
  cardCopy: { flex: 1, gap: 4 },
  search: { marginTop: 16 },
  filters: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, gap: 8 },
  filter: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderWidth: 1, borderColor: color.border },
  filterSelected: { borderColor: color.red, backgroundColor: color.panel },
  resultsRow: { minHeight: 44, marginVertical: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  order: { minHeight: 44, justifyContent: "center", alignItems: "flex-end" },
  cartLink: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderColor: color.border },
  cartLinkText: { color: color.ink, fontFamily: font.monoBold, fontSize: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  gridCard: { width: "48%", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start", gap: 8, paddingTop: 0 },
  singleColumn: { width: "100%" },
  gridCover: { width: "100%" },
  cover: { width: 72, aspectRatio: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.panel },
  coverImage: { width: "100%", height: "100%" },
  serviceArtworkThumb: { width: 86, height: 66, overflow: "hidden", backgroundColor: color.ink },
  serviceArtworkDetail: { width: "100%", aspectRatio: 86 / 66, overflow: "hidden", backgroundColor: color.ink },
  cardTitle: { color: color.ink, fontFamily: font.bold, fontSize: 16 },
  price: { color: color.ink, fontFamily: font.monoBold, fontSize: 13 },
  soldOut: { color: color.red, fontFamily: font.monoBold, fontSize: 12, marginTop: 6 },
  stock: { color: color.ink, fontFamily: font.mono, fontSize: 12, marginTop: 16 },
  inCart: { color: color.success, fontFamily: font.monoBold, fontSize: 12, marginTop: 8 },
  vinylHero: { backgroundColor: color.ink, padding: 20, flexDirection: "row", alignItems: "center", gap: 16 },
  vinylCopy: { flex: 1, gap: 4 },
  vinylTitle: { color: color.paper, fontFamily: font.display, fontSize: 26, textTransform: "uppercase" },
  vinylPrice: { color: color.paper, fontFamily: font.display, fontSize: 23 },
  vinylPriceRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  vinylRentalPeriod: { color: color.onInk, fontFamily: font.mono, fontSize: 9 },
  serviceTitle: { color: color.ink, fontFamily: font.display, fontSize: 30, textTransform: "uppercase", marginTop: 18, marginBottom: 12 },
  facts: { flexDirection: "row", flexWrap: "wrap", marginTop: 16 },
  fact: { minWidth: "48%", flexGrow: 1, padding: 12, gap: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: color.border },
  note: { marginTop: 18, padding: 14, borderLeftWidth: 2, borderLeftColor: color.red, backgroundColor: color.panel },
  modeHeader: { marginTop: 22, marginBottom: 10, flexDirection: "row", justifyContent: "space-between", gap: 8 },
  modeStock: { color: color.ink, fontFamily: font.monoBold, fontSize: 8.5 },
  modeOptions: { flexDirection: "row", gap: 10 },
  modeOption: { flex: 1, minHeight: 95, paddingHorizontal: 14, paddingVertical: 12, gap: 4,
    borderWidth: 1, borderColor: color.border },
  modeOptionSelected: { backgroundColor: color.ink, borderColor: color.ink },
  modeName: { color: color.ink, fontFamily: font.monoBold, fontSize: 9 },
  modePrice: { color: color.ink, fontFamily: font.display, fontSize: 20 },
  modeDetail: { color: color.muted, fontFamily: font.mono, fontSize: 8.5, lineHeight: 12 },
  modeTextSelected: { color: color.paper },
  modeDetailSelected: { color: color.onInk },
  rentalNotice: { marginTop: 20, color: color.muted, fontFamily: font.mono, fontSize: 9, lineHeight: 14 },
});
