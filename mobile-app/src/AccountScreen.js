import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import styles from "./formStyles";
import { changePassword, getProfile, login, register, updateProfile } from "./personalApi";
import { color, font, PageHeading, styles as layout, Tabs } from "./design";

function Field({ label, value, onChangeText, secure = false, keyboardType = "default", autoComplete }) {
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.input, local.field]}>
        <TextInput
          accessibilityLabel={label}
          style={local.fieldInput}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secure && !visible}
          keyboardType={keyboardType}
          autoComplete={autoComplete}
          autoCapitalize={keyboardType === "email-address" || keyboardType === "url" || secure ? "none" : "sentences"}
          autoCorrect={!secure && keyboardType === "default"}
        />
        {secure && (
          <Pressable onPress={() => setVisible((previous) => !previous)} style={local.show}
            accessibilityRole="button" accessibilityLabel={`${visible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}>
            <Text style={layout.caption}>{visible ? "OCULTAR" : "MOSTRAR"}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Button({ title, onPress, busy = false, secondary = false }) {
  return (
    <Pressable onPress={onPress} disabled={busy} style={[secondary ? styles.secondary : styles.button, busy && styles.disabled]}
      accessibilityRole="button" accessibilityState={{ disabled: busy }}>
      <Text style={secondary ? styles.secondaryText : styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

export default function AccountScreen({ session, onSaveSession, onLogout, onExplore }) {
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
  const [profileLoading, setProfileLoading] = useState(Boolean(session));
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const writing = useRef(false);

  async function reportFailure(failure) {
    if (failure.sessionExpired && session) {
      try {
        await onLogout(session.token, failure.message);
      } catch {
        setError("La sesión ha caducado. No se pudo borrar del dispositivo. Intenta cerrar sesión.");
      }
    } else {
      setError(failure.message);
    }
  }

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    setProfileReady(false);
    setProfileLoading(true);
    setError("");
    getProfile(session, controller.signal).then((user) => {
      if (controller.signal.aborted) return;
      setName(user.name);
      setEmail(user.email);
      setPhone(user.phone || "");
      setAvatar(user.avatar || "");
      setProfileReady(true);
    }).catch((failure) => {
      if (!controller.signal.aborted) return reportFailure(failure);
    }).finally(() => {
      if (!controller.signal.aborted) setProfileLoading(false);
    });
    return () => controller.abort();
  }, [session?.token, session?.user?.id, attempt]);

  async function run(action) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (failure) {
      await reportFailure(failure);
    } finally {
      writing.current = false;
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
      <>
        <PageHeading variant="login" title={mode === "login" ? "ENTRA EN\nLA TIENDA." : "CREA TU\nCUENTA."}
          description="Inicia sesión para reservar y consultar tus citas." />
        <View style={layout.inset}>
          <Tabs selected={mode} items={[{ key: "login", label: "Iniciar sesión" }, { key: "register", label: "Crear una cuenta" }]}
            onSelect={(next) => {
              if (busy || next === mode) return;
              setMode(next);
              setError("");
              setMessage("");
              setPassword("");
            }} />
          {mode === "register" && <Field label="Nombre" value={name} onChangeText={setName} />}
          <Field label="Correo electrónico" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
          {mode === "register" && <Field label="Teléfono (opcional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />}
          <Field key={mode} label="Contraseña" value={password} onChangeText={setPassword}
            autoComplete={mode === "login" ? "current-password" : "new-password"} secure />
          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          {message ? <Text style={styles.success} accessibilityLiveRegion="polite">{message}</Text> : null}
          {busy && <ActivityIndicator color={color.red} />}
          <Button title={mode === "login" ? "INICIAR SESIÓN" : "CREAR CUENTA"} onPress={submitCredentials} busy={busy} />
          {onExplore && <Button title="EXPLORAR SIN CUENTA" secondary onPress={onExplore} busy={busy} />}
        </View>
      </>
    );
  }

  return (
    <>
      <PageHeading title="PERFIL" />
      <View style={layout.inset}>
        {profileLoading && <ActivityIndicator color={color.red} accessibilityLabel="Cargando perfil" />}
        {profileReady && <>
          <Field label="Nombre" value={name} onChangeText={setName} />
          <Field label="Correo electrónico" value={email} onChangeText={setEmail} keyboardType="email-address" />
          <Field label="Teléfono" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Field label="URL del avatar" value={avatar} onChangeText={setAvatar} keyboardType="url" />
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
            await onLogout(session.token, "Contraseña cambiada. Inicia sesión de nuevo.");
          })} />
          </>}
        {!profileLoading && !profileReady && <Button title="Volver a cargar el perfil" secondary busy={busy}
          onPress={() => setAttempt((value) => value + 1)} />}
        <Button title="Cerrar sesión" secondary busy={busy} onPress={() => run(() => onLogout(session.token))} />
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        {message ? <Text style={styles.success} accessibilityLiveRegion="polite">{message}</Text> : null}
        {busy && <ActivityIndicator color={color.red} />}
      </View>
    </>
  );
}

const local = StyleSheet.create({
  field: { alignItems: "center", flexDirection: "row", padding: 0 },
  fieldInput: { flex: 1, minHeight: 46, paddingHorizontal: 14, color: color.ink, fontFamily: font.body },
  show: { minHeight: 46, justifyContent: "center", paddingHorizontal: 10 },
});
