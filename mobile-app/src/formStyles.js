import { StyleSheet } from "react-native";
import { color, font } from "./design";

export default StyleSheet.create({
  subtitle: { color: color.muted, fontFamily: font.body, marginVertical: 16 },
  label: { color: color.muted, fontFamily: font.mono, textTransform: "uppercase", fontSize: 11, marginTop: 16, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: color.muted, padding: 12, color: color.ink, fontFamily: font.body, minHeight: 48 },
  button: { backgroundColor: color.ink, padding: 14, alignItems: "center", justifyContent: "center", minHeight: 52, marginTop: 16 },
  buttonText: { color: color.paper, fontFamily: font.monoBold, fontSize: 13, letterSpacing: 0.6, textAlign: "center" },
  secondary: { borderWidth: 1, borderColor: color.ink, padding: 12, alignItems: "center", justifyContent: "center", minHeight: 48, marginTop: 12 },
  secondaryText: { color: color.ink, fontFamily: font.mono, textAlign: "center" },
  disabled: { opacity: 0.55 },
  error: { color: color.red, fontFamily: font.body, marginTop: 12, lineHeight: 20 },
  success: { color: color.success, fontFamily: font.body, marginTop: 12 },
  divider: { height: 1, backgroundColor: color.border, marginTop: 24, marginBottom: 8 },
  section: { fontFamily: font.bold, color: color.ink, fontSize: 18, marginTop: 16 },
  row: { borderWidth: 1, borderColor: color.border, padding: 14, marginBottom: 8 },
  rowTitle: { fontFamily: font.bold, color: color.ink, marginBottom: 4, fontSize: 16 },
  rowText: { color: color.muted, fontFamily: font.body, marginTop: 3 },
  chosen: { borderColor: color.red, backgroundColor: color.panel },
});
