import React from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";

export const color = {
  paper: "#f1ede4", ink: "#111111", muted: "#6b6760", border: "#cfc9bc",
  panel: "#e8e3d7", red: "#c1121f", onInk: "#bdb8ae", success: "#21633a",
};

export const font = {
  display: "ArchivoBlack_400Regular", body: "Archivo_400Regular",
  bold: "Archivo_700Bold", mono: "SpaceMono_400Regular", monoBold: "SpaceMono_700Bold",
};

const icons = {
  home: [require("../assets/design/home.png"), 19.75, 21.75],
  services: [require("../assets/design/services.png"), 19.75, 13.75],
  vinyls: [require("../assets/design/vinyls.png"), 21.75, 21.75],
  reservations: [require("../assets/design/reservations.png"), 19.75, 21.75],
  account: [require("../assets/design/account.png"), 15.75, 19.75],
  arrow: [require("../assets/design/arrow.png"), 9.1875, 9.1875],
};

const grooves = {
  home: require("../assets/design/homeGrooves.png"),
  login: require("../assets/design/loginGrooves.png"),
};

export const cleaningArtwork = require("../assets/design/cleaning.png");

export function Icon({ name }) {
  if (name === "orders") {
    return (
      <View style={styles.icon} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={styles.orderBag}><View style={styles.orderHandle} /></View>
      </View>
    );
  }
  const [source, width, height] = icons[name];
  return (
    <View style={styles.icon} accessible={false} importantForAccessibility="no-hide-descendants">
      <Image source={source} resizeMode="contain" style={{ width, height, tintColor: color.ink }} />
    </View>
  );
}

export function Grooves({ variant }) {
  return <Image source={grooves[variant]} style={styles.grooves} accessible={false} importantForAccessibility="no" />;
}

export function PageHeading({ title, description, variant, monogram }) {
  const dark = Boolean(variant);
  return (
    <View style={[styles.heading, dark && styles.darkHeading]}>
      {dark && <Grooves variant={variant} />}
      {variant === "home" && monogram && (
        <View style={styles.monogram} accessible={false} importantForAccessibility="no">
          <Text style={styles.monogramText}>{monogram}</Text>
        </View>
      )}
      {variant === "login" && <View style={styles.dot} importantForAccessibility="no" />}
      {dark && <Text style={[styles.caption, styles.onInk]}>VINYLLAB · EL RAVAL</Text>}
      <Text accessibilityRole="header" style={[styles.pageTitle, dark && styles.darkTitle]}>{title}</Text>
      {description && <Text style={[styles.description, dark && styles.onInk,
        variant === "home" && styles.homeDescription]}>{description}</Text>}
    </View>
  );
}

export function LoadingStatus({ message }) {
  return (
    <View accessible accessibilityLabel={message} accessibilityLiveRegion="polite"
      accessibilityState={{ busy: true }} style={styles.loadingStatus}>
      <ActivityIndicator color={color.red} accessible={false} importantForAccessibility="no" />
      <Text style={styles.description}>{message}</Text>
    </View>
  );
}

export function Tabs({ items, selected, onSelect, navigation = false }) {
  return (
    <View style={navigation ? styles.navigation : styles.tabs}>
      {items.map(({ key, label }) => (
        <Pressable key={key} onPress={() => onSelect(key)}
          accessibilityRole="tab" accessibilityState={{ selected: key === selected }}
          style={[styles.tab, navigation ? styles.navTab : styles.segmentTab,
            key === selected && (navigation ? styles.selectedNav : styles.selectedSegment)]}>
          {navigation && <Icon name={key} />}
          <Text style={[styles.tabLabel, key === selected && styles.selectedLabel]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.paper },
  content: { flexGrow: 1, paddingBottom: 24 },
  inset: { paddingHorizontal: 20 },
  heading: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 18, borderBottomWidth: 1, borderColor: color.ink },
  darkHeading: { backgroundColor: color.ink, overflow: "hidden", paddingBottom: 28 },
  grooves: { position: "absolute", right: -60, top: -30, width: 240, height: 240 },
  monogram: { position: "absolute", right: 20, top: 58, width: 52, height: 52, borderWidth: 1,
    borderColor: color.paper, alignItems: "center", justifyContent: "center" },
  monogramText: { color: color.paper, fontFamily: font.mono, fontSize: 13 },
  dot: { position: "absolute", right: 46, top: 76, width: 28, height: 28, borderRadius: 14, backgroundColor: color.red },
  onInk: { color: color.onInk },
  caption: { color: color.muted, fontFamily: font.mono, fontSize: 11 },
  pageTitle: { color: color.ink, fontFamily: font.display, fontSize: 34, paddingTop: 4 },
  darkTitle: { color: color.paper, fontSize: 42, lineHeight: 44, marginVertical: 8 },
  description: { color: color.muted, fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  homeDescription: { maxWidth: 290 },
  loadingStatus: { alignItems: "center", paddingVertical: 20, gap: 8 },
  navigation: { flexDirection: "row", backgroundColor: color.paper, borderTopWidth: 1, borderColor: color.ink },
  tabs: { flexDirection: "row", marginTop: 6, marginBottom: 18 },
  tab: { flex: 1, justifyContent: "center" },
  navTab: { minHeight: 60, paddingHorizontal: 2, paddingBottom: 4, paddingTop: 6, alignItems: "center", borderTopWidth: 2, borderTopColor: "transparent" },
  segmentTab: { minHeight: 44, borderBottomWidth: 2, borderColor: color.border, paddingVertical: 6 },
  selectedNav: { borderTopColor: color.red },
  selectedSegment: { borderColor: color.red },
  icon: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  orderBag: { width: 18, height: 16, marginTop: 5, borderWidth: 1.5, borderColor: color.ink },
  orderHandle: { position: "absolute", left: 4, top: -6, width: 7, height: 6, borderWidth: 1.5,
    borderBottomWidth: 0, borderColor: color.ink, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  tabLabel: { fontFamily: font.mono, fontSize: 10, color: color.muted },
  selectedLabel: { color: color.ink },
});
