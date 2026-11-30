import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import styles from "./formStyles";
import { changePassword, getProfile, login, register, updateProfile } from "./personalApi";

function Field({ label, value, onChangeText, secure = false, keyboardType = "default" }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure}
        keyboardType={keyboardType}
        autoCapitalize={keyboardType === "email-address" || secure ? "none" : "sentences"}
        autoCorrect={!secure && keyboardType !== "email-address"}
      />
    </View>
  );
}

function Button({ title, onPress, busy, secondary = false }) {
  return (
    <Pressable onPress={onPress} disabled={busy} style={secondary ? styles.secondary : styles.button} accessibilityRole="button">
      <Text style={secondary ? styles.secondaryText : styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

export default function AccountScreen({ session, onSaveSession, onLogout }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [avatar, setAvatar] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    setProfileReady(false);
    getProfile(session, controller.signal).then((user) => {
      setName(user.name);
      setEmail(user.email);
      setPhone(user.phone || "");
      setAvatar(user.avatar || "");
      setProfileReady(true);
    }).catch((failure) => {
      if (failure.name !== "AbortError") setError(`No se pudo cargar el perfil: ${failure.message}`);
    });
    return () => controller.abort();
  }, [session?.token, session?.user?.id]);

  async function run(action) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function submitCredentials() {
    return run(async () => {
      if (mode === "register") {
        await register({ name, email, password, phone: phone || null });
        setMode("login");
        setPassword("");
        setMessage("Cuenta creada. Inicia sesión.");
      } else {
        const next = await login(email, password);
        await onSaveSession(next);
        setPassword("");
      }
    });
  }

  if (!session) {
    return (
      <View>
        <Text style={styles.title}>{mode === "login" ? "ENTRA EN LA TIENDA." : "CREA TU CUENTA."}</Text>
        <Text style={styles.subtitle}>Tu música, tu espacio.</Text>
        {mode === "register" && <Field label="Nombre" value={name} onChangeText={setName} />}
        <Field label="Correo electrónico" value={email} onChangeText={setEmail} keyboardType="email-address" />
        {mode === "register" && <Field label="Teléfono (opcional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />}
        <Field label="Contraseña" value={password} onChangeText={setPassword} secure />
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        {message ? <Text style={styles.success}>{message}</Text> : null}
        {busy && <ActivityIndicator color="#c92a2a" />}
        <Button title={mode === "login" ? "INICIAR SESIÓN" : "CREAR CUENTA"} onPress={submitCredentials} busy={busy} />
        <Button title={mode === "login" ? "Crear una cuenta" : "Ya tengo cuenta"} secondary busy={busy}
          onPress={() => { setMode(mode === "login" ? "register" : "login"); setError(""); setMessage(""); setPassword(""); }} />
      </View>
    );
  }

  return (
    <View>
      <Text style={styles.title}>MI CUENTA.</Text>
      <Text style={styles.subtitle}>Gestiona tus datos personales.</Text>
      <Field label="Nombre" value={name} onChangeText={setName} />
      <Field label="Correo electrónico" value={email} onChangeText={setEmail} keyboardType="email-address" />
      <Field label="Teléfono" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="URL del avatar" value={avatar} onChangeText={setAvatar} />
      <Button title="GUARDAR PERFIL" busy={busy || !profileReady} onPress={() => run(async () => {
        const user = await updateProfile(session, { name, email, phone: phone || null, avatar: avatar || null });
        await onSaveSession({ ...session, user }, session.token);
        setMessage("Perfil actualizado.");
      })} />
      <View style={styles.divider} />
      <Text style={styles.section}>Cambiar contraseña</Text>
      <Field label="Contraseña actual" value={currentPassword} onChangeText={setCurrentPassword} secure />
      <Field label="Contraseña nueva" value={newPassword} onChangeText={setNewPassword} secure />
      <Button title="CAMBIAR CONTRASEÑA" busy={busy} onPress={() => run(async () => {
        await changePassword(session, { current_password: currentPassword, new_password: newPassword });
        setCurrentPassword("");
        setNewPassword("");
        await onLogout(session.token);
        setMessage("Contraseña cambiada. Inicia sesión de nuevo.");
      })} />
      <Button title="Cerrar sesión" secondary busy={busy} onPress={() => run(() => onLogout(session.token))} />
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      {message ? <Text style={styles.success}>{message}</Text> : null}
      {busy && <ActivityIndicator color="#c92a2a" />}
    </View>
  );
}
