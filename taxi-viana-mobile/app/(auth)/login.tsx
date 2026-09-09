import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useState } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { COLORS } from "../../utils/constants";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Traduz os códigos de erro do Firebase Auth para mensagens úteis ao utilizador. */
function describeAuthError(error: any): string {
  switch (error?.code) {
    case "auth/invalid-email":
      return "O endereço de e-mail não é válido.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "E-mail ou senha incorretos.";
    case "auth/user-disabled":
      return "Esta conta foi desativada. Contacta a gestão do Táxi Viana.";
    case "auth/too-many-requests":
      return "Demasiadas tentativas falhadas. Aguarda alguns minutos e tenta novamente.";
    case "auth/network-request-failed":
      return "Sem ligação à internet. Verifica a tua rede e tenta novamente.";
    default:
      return error?.message || "Não foi possível iniciar sessão.";
  }
}

export default function Login() {
  const router = useRouter();
  const { login, resetPassword, loading } = useAuth();
  const { showSuccess, showError } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  const handleLogin = async () => {
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      showError("Preenche o e-mail e a senha.");
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      showError("Escreve um endereço de e-mail válido.");
      return;
    }

    try {
      await login(trimmedEmail, password);
      router.replace("/");
    } catch (error: any) {
      console.warn("Falha no início de sessão:", error?.code);
      showError(describeAuthError(error));
    }
  };

  const handleResetPassword = async () => {
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      showError("Escreve primeiro o teu e-mail para receberes o link de recuperação.");
      return;
    }

    try {
      await resetPassword(trimmedEmail);
      showSuccess("E-mail de recuperação enviado. Verifica a tua caixa de entrada.");
    } catch (error: any) {
      showError(describeAuthError(error));
    }
  };

  const isAnyLoading = loading;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* LOGO */}
          <Image
            source={require("../../assets/images/Logo_TaxiViana.png")}
            style={styles.logo}
            resizeMode="contain"
          />

          {/* CARD */}
          <View style={styles.card}>
            <Text style={styles.title}>Bem-vindo</Text>
            <Text style={styles.subtitle}>Acede à plataforma Taxi Viana</Text>

            {/* EMAIL */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email</Text>
              <View
                style={[
                  styles.inputWrapper,
                  emailFocused && styles.inputWrapperFocused,
                ]}
              >
                <Text style={styles.inputIcon}>✉️</Text>
                <TextInput
                  style={styles.input}
                  placeholder="o.teu@email.com"
                  placeholderTextColor="#B0BEC5"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
              </View>
            </View>

            {/* SENHA */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Senha</Text>
              <View
                style={[
                  styles.inputWrapper,
                  passwordFocused && styles.inputWrapperFocused,
                ]}
              >
                <Text style={styles.inputIcon}>🔒</Text>
                <TextInput
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor="#B0BEC5"
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.eyeIcon}>
                    {showPassword ? "🙈" : "👁️"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* ESQUECEU SENHA */}
            <TouchableOpacity
              onPress={handleResetPassword}
              style={styles.forgotWrapper}
            >
              <Text style={styles.forgotText}>Esqueceu a senha?</Text>
            </TouchableOpacity>

            {/* BOTÃO LOGIN EMAIL */}
            <TouchableOpacity
              style={[styles.loginBtn, isAnyLoading && styles.loginBtnDisabled]}
              onPress={handleLogin}
              disabled={isAnyLoading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.loginBtnText}>Entrar</Text>
              )}
            </TouchableOpacity>

            {/* CRIAR CONTA */}
            <TouchableOpacity
              style={{ marginTop: 20, alignItems: "center" }}
              onPress={() => router.push("/(auth)/register" as any)}
            >
              <Text style={{ fontSize: 14, color: COLORS.primary, fontWeight: "600" }}>
                Não tens conta? Criar conta agora
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#EEF2FF",
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  logo: {
    width: 280,
    height: 140,
    marginBottom: 8,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 28,
    width: "100%",
    maxWidth: 440,
    shadowColor: "#3B5BDB",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 10,
    ...Platform.select({
      web: {
        boxShadow: "0px 8px 32px rgba(59,91,219,0.14)",
      } as any,
    }),
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: "#1A1D2E",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: "#8A94A6",
    marginBottom: 20,
  },
  inputGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#3D4A5C",
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7F9FC",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#DDE3F0",
    paddingHorizontal: 16,
    paddingVertical: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
    ...Platform.select({
      web: {
        boxShadow: "0px 1px 4px rgba(0,0,0,0.05)",
      } as any,
    }),
  },
  inputWrapperFocused: {
    borderColor: COLORS.primary,
    backgroundColor: "#FFFFFF",
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
    ...Platform.select({
      web: {
        boxShadow: "0px 0px 0px 3px rgba(0,71,171,0.15), 0px 2px 8px rgba(0,71,171,0.12)",
      } as any,
    }),
  },
  inputIcon: {
    fontSize: 17,
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 15,
    fontSize: 15,
    color: "#1A1D2E",
  },
  eyeIcon: {
    fontSize: 17,
    paddingLeft: 6,
  },
  forgotWrapper: {
    alignSelf: "flex-end",
    marginBottom: 20,
    marginTop: -4,
  },
  forgotText: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: "600",
  },
  loginBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 17,
    alignItems: "center",
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 7,
    ...Platform.select({
      web: {
        boxShadow: "0px 4px 16px rgba(0,71,171,0.38)",
      } as any,
    }),
  },
  loginBtnDisabled: {
    opacity: 0.65,
  },
  loginBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
});