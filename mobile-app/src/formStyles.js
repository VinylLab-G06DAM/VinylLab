import { StyleSheet } from "react-native";

export default StyleSheet.create({
  title: { color: "#171717", fontSize: 30, fontWeight: "900", marginBottom: 8 },
  subtitle: { color: "#625e58", marginBottom: 16 },
  label: { color: "#33302d", fontWeight: "700", fontSize: 12, marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: "#aaa49a", backgroundColor: "#faf8f3", padding: 12, color: "#171717", minHeight: 46 },
  button: { backgroundColor: "#171717", padding: 14, alignItems: "center", marginTop: 16 },
  buttonText: { color: "#fff", fontWeight: "800", fontSize: 12, letterSpacing: 0.6 },
  secondary: { borderWidth: 1, borderColor: "#171717", padding: 12, alignItems: "center", marginTop: 12 },
  secondaryText: { color: "#171717", fontWeight: "700" },
  error: { color: "#a32828", marginTop: 12, lineHeight: 20 },
  success: { color: "#21633a", marginTop: 12 },
  divider: { height: 1, backgroundColor: "#cac5bc", marginTop: 24, marginBottom: 8 },
  section: { fontWeight: "800", color: "#171717", fontSize: 18, marginTop: 16 },
  row: { borderBottomWidth: 1, borderColor: "#cac5bc", paddingVertical: 14 },
  rowTitle: { fontWeight: "800", color: "#171717", marginBottom: 4 },
  rowText: { color: "#625e58", marginTop: 3 },
  chosen: { borderColor: "#bd2a2a", borderWidth: 2 },
});
