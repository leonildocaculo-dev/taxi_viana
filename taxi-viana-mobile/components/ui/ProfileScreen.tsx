import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { auth } from "../../services/firebase";
import { updateUserRoleOrStatus } from "../../services/firestore";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { COLORS, SHADOWS } from "../../utils/constants";
import { PassengerHeaderNav } from "./PassengerHeaderNav";

const ROLE_LABEL: Record<string, string> = {
  passageiro: "👤 Passageiro",
  motorista: "🚘 Motorista",
  cobrador: "🎟️ Cobrador",
  gestor: "👑 Gestor da Frota",
};

/**
 * Ecrã de perfil partilhado por todos os papéis.
 *
 * Cada perfil edita apenas os seus dados pessoais e a sua senha — o papel
 * (`tipo`) e o estado da conta (`status`) são de leitura, porque só o Gestor os
 * pode alterar (imposto também pelas regras do Firestore).
 */
export function ProfileScreen() {
  const { user, logout } = useAuth();
  const { showSuccess, showError } = useToast();

  const [nome, setNome] = useState(user?.nome || "");
  const [telefone, setTelefone] = useState(user?.telefone || "");
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveProfile = async () => {
    if (!user?.uid) return;

    if (!nome.trim()) {
      showError("Escreve o teu nome completo.");
      return;
    }

    setSaving(true);
    try {
      await updateUserRoleOrStatus(user.uid, {
        nome: nome.trim(),
        telefone: telefone.trim(),
      });
      showSuccess("Dados pessoais atualizados.");
    } catch (err: any) {
      console.error("Erro ao guardar perfil:", err);
      showError(
        err?.code === "permission-denied"
          ? "Sem permissão para alterar estes dados."
          : "Não foi possível guardar os dados. Verifica a ligação."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showError("Preenche a senha atual, a nova senha e a confirmação.");
      return;
    }
    if (newPassword.length < 6) {
      showError("A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showError("A nova senha e a confirmação não coincidem.");
      return;
    }

    const firebaseUser = auth.currentUser;
    if (!firebaseUser?.email) {
      showError("Sessão inválida. Inicia sessão novamente.");
      return;
    }

    setSavingPassword(true);
    try {
      // O Firebase exige reautenticação recente para alterar a senha.
      const credential = EmailAuthProvider.credential(firebaseUser.email, currentPassword);
      await reauthenticateWithCredential(firebaseUser, credential);
      await updatePassword(firebaseUser, newPassword);

      showSuccess("Senha alterada com sucesso.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      console.warn("Erro ao alterar senha:", err?.code);
      if (err?.code === "auth/wrong-password" || err?.code === "auth/invalid-credential") {
        showError("A senha atual não está correta.");
      } else if (err?.code === "auth/too-many-requests") {
        showError("Demasiadas tentativas. Aguarda alguns minutos.");
      } else {
        showError(err?.message || "Não foi possível alterar a senha.");
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Terminar sessão", "Tens a certeza que queres sair?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: logout },
    ]);
  };

  return (
    <View style={styles.root}>
      <PassengerHeaderNav
        title="Meu Perfil"
        subtitle="Dados pessoais e segurança da conta"
        showBack
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* IDENTIDADE */}
        <View style={[styles.card, SHADOWS.small, styles.identityCard]}>
          <View style={styles.avatar}>
            <Text style={{ fontSize: 32 }}>👤</Text>
          </View>
          <Text style={styles.name}>{user?.nome || "Utilizador"}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>
              {ROLE_LABEL[user?.tipo || ""] || user?.tipo}
            </Text>
          </View>
        </View>

        {/* DADOS PESSOAIS */}
        <View style={[styles.card, SHADOWS.small]}>
          <Text style={styles.cardTitle}>Dados pessoais</Text>

          <Text style={styles.label}>Nome completo</Text>
          <TextInput
            style={styles.input}
            value={nome}
            onChangeText={setNome}
            placeholder="O teu nome"
            placeholderTextColor={COLORS.textMuted}
          />

          <Text style={styles.label}>E-mail (não editável)</Text>
          <TextInput
            style={[styles.input, styles.inputDisabled]}
            value={user?.email || ""}
            editable={false}
          />

          <Text style={styles.label}>Telefone</Text>
          <TextInput
            style={styles.input}
            value={telefone}
            onChangeText={setTelefone}
            placeholder="+244 9XX XXX XXX"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="phone-pad"
          />

          <TouchableOpacity
            style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
            onPress={handleSaveProfile}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Guardar alterações</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* SENHA */}
        <View style={[styles.card, SHADOWS.small]}>
          <Text style={styles.cardTitle}>🔑 Alterar senha</Text>

          <Text style={styles.label}>Senha atual</Text>
          <TextInput
            style={styles.input}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={COLORS.textMuted}
          />

          <Text style={styles.label}>Nova senha</Text>
          <TextInput
            style={styles.input}
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="Mínimo 6 caracteres"
            placeholderTextColor={COLORS.textMuted}
          />

          <Text style={styles.label}>Confirmar nova senha</Text>
          <TextInput
            style={styles.input}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholder="Repete a nova senha"
            placeholderTextColor={COLORS.textMuted}
          />

          <TouchableOpacity
            style={[styles.primaryBtn, savingPassword && { opacity: 0.6 }]}
            onPress={handleChangePassword}
            disabled={savingPassword}
          >
            {savingPassword ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Atualizar senha</Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>🚪 Terminar sessão</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  identityCard: { alignItems: "center" },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  name: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary },
  email: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  roleBadge: {
    marginTop: 10,
    backgroundColor: COLORS.accentLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  roleBadgeText: { fontSize: 12, fontWeight: "800", color: COLORS.primaryDark },
  cardTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  inputDisabled: { opacity: 0.6 },
  primaryBtn: {
    marginTop: 18,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  logoutBtn: {
    backgroundColor: COLORS.dangerBg,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  logoutText: { color: COLORS.danger, fontWeight: "800", fontSize: 14 },
});
