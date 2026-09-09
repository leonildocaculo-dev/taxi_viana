import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useCallback, useEffect, useState } from "react";
import { createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { useRouter } from "expo-router";
import { auth, db } from "../../services/firebase";
import { COLORS, SHADOWS } from "../../utils/constants";
import { UserRole } from "../../types/user.types";
import { fetchDrivers, AppUserProfile } from "../../services/firestore";
import {
  iniciarAutoRegisto,
  terminarAutoRegisto,
} from "../../services/registration_guard";
import { Button } from "../../components/ui/Button";

export default function Register() {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [password, setPassword] = useState("");
  const [tipo, setTipo] = useState<UserRole>("passageiro");
  const [loading, setLoading] = useState(false);

  // Campos adicionais do Motorista (Viatura)
  const [vehicleModelo, setVehicleModelo] = useState("");
  const [vehicleMatricula, setVehicleMatricula] = useState("");
  const [vehicleCapacidade, setVehicleCapacidade] = useState("15");

  // Lista de motoristas cadastrados para o Cobrador se associar.
  //
  // Na prática vem quase sempre vazia: as regras do Firestore só deixam ler
  // `users` a quem já tem sessão iniciada, e no registo ainda não há nenhuma.
  // Por isso existe o campo de contacto abaixo, que funciona sem sessão.
  const [drivers, setDrivers] = useState<AppUserProfile[]>([]);
  const [selectedMotoristaId, setSelectedMotoristaId] = useState<string | null>(null);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [motoristaContacto, setMotoristaContacto] = useState("");

  const loadDriversList = useCallback(async () => {
    setLoadingDrivers(true);
    try {
      const list = await fetchDrivers();
      setDrivers(list);
      if (list.length > 0 && !selectedMotoristaId) {
        setSelectedMotoristaId(list[0].uid);
      }
    } catch (err) {
      console.error("Erro ao carregar lista de motoristas:", err);
    } finally {
      setLoadingDrivers(false);
    }
  }, [selectedMotoristaId]);

  useEffect(() => {
    if (tipo === "cobrador") {
      loadDriversList();
    }
  }, [tipo, loadDriversList]);

  const handleRegister = async () => {
    if (!nome || !email || !password) {
      Alert.alert("Campos obrigatórios", "Por favor preenche o nome, e-mail e senha.");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Senha fraca", "A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    // Validações específicas do Motorista
    if (tipo === "motorista") {
      if (!vehicleModelo.trim() || !vehicleMatricula.trim()) {
        Alert.alert("Dados da Viatura", "O motorista deve informar o modelo e a matrícula da viatura.");
        return;
      }

      const lugares = parseInt(vehicleCapacidade, 10);
      if (!Number.isFinite(lugares) || lugares < 1 || lugares > 60) {
        Alert.alert(
          "Capacidade da viatura",
          "Indica quantos lugares tem a viatura (entre 1 e 60)."
        );
        return;
      }
    }

    // O cobrador tem de identificar o motorista com quem trabalha: sem essa
    // ligação não consegue ver as viagens da tripulação depois de aprovado.
    // Como a lista de motoristas não é legível sem sessão, aceita-se o contacto
    // (e-mail ou telefone) e é o Gestor que o converte no perfil real ao aprovar.
    if (tipo === "cobrador" && !selectedMotoristaId && !motoristaContacto.trim()) {
      Alert.alert(
        "Motorista associado",
        "Indica o e-mail ou o telefone do motorista com quem vais trabalhar."
      );
      return;
    }

    setLoading(true);

    // Enquanto o registo decorre, o AuthContext não pode reagir ao documento
    // deste utilizador (ver services/registration_guard.ts).
    iniciarAutoRegisto();

    try {
      // 1. Criar utilizador no Firebase Authentication
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const uid = userCredential.user.uid;

      // 2. Guardar o perfil no Firestore.
      //
      // Motoristas e cobradores entram como "pendente_aprovacao": os dados da
      // viatura e a associação ao motorista ficam registados como PEDIDO no
      // próprio perfil. É o Gestor que, ao aprovar, cria a viatura e liga a
      // tripulação — só ele tem permissão de escrita na frota, o que impede que
      // qualquer pessoa registe viaturas na base de dados.
      const initialStatus = tipo === "passageiro" ? "ativo" : "pendente_aprovacao";

      const userPayload: any = {
        uid,
        nome: nome.trim(),
        email: email.trim(),
        telefone: telefone.trim(),
        tipo,
        status: initialStatus,
        createdAt: serverTimestamp(),
      };

      if (tipo === "motorista") {
        userPayload.veiculoPendente = {
          modelo: vehicleModelo.trim(),
          matricula: vehicleMatricula.trim().toUpperCase(),
          capacidade: parseInt(vehicleCapacidade) || 15,
        };
      }

      if (tipo === "cobrador") {
        if (selectedMotoristaId) {
          userPayload.motoristaId = selectedMotoristaId;
          const selectedDriver = drivers.find((d) => d.uid === selectedMotoristaId);
          userPayload.motoristaNome = selectedDriver?.nome || selectedDriver?.email || null;
        } else if (motoristaContacto.trim()) {
          // Fica como PEDIDO: é o Gestor que, ao aprovar, procura o motorista
          // por este contacto e faz a ligação de verdade.
          userPayload.motoristaPendente = { contacto: motoristaContacto.trim() };
        }
      }

      await setDoc(doc(db, "users", uid), userPayload);

      // 3. Confirmar que o perfil chegou mesmo ao servidor ANTES de terminar a
      //    sessão. Terminar a sessão com uma escrita ainda em trânsito desliga o
      //    cliente Firestore e descarta-a — era exatamente por isso que as
      //    contas de motorista e cobrador ficavam criadas no Authentication mas
      //    sem perfil no Firestore.
      const confirmacao = await getDoc(doc(db, "users", uid));
      if (!confirmacao.exists()) {
        throw new Error(
          "A conta foi criada mas o perfil não ficou registado. " +
            "Verifica a ligação à internet e inicia sessão para concluir o registo."
        );
      }

      // O Firebase deixa a sessao iniciada logo apos criar a conta. Para contas
      // que ficam a aguardar validacao temos de terminar a sessao NOS antes de
      // navegar: caso contrario o RBAC do layout raiz manda o utilizador para o
      // painel do perfil dele e so depois o AuthContext o expulsa, com dois
      // avisos sobrepostos e um salto de ecra pelo meio.
      await signOut(auth);

      // O aviso passa a ser bloqueante: so seguimos para o login depois de o
      // utilizador confirmar que leu a mensagem.
      await new Promise<void>((resolve) => {
        if (initialStatus === "pendente_aprovacao") {
          Alert.alert(
            "Registo submetido",
            `A tua conta de ${tipo} foi criada com sucesso.

Aguarda a validação do Gestor do Táxi Viana, que vai também associar-te à viatura. Recebes acesso assim que a conta for aprovada.`,
            [{ text: "Entendido", onPress: () => resolve() }],
            { cancelable: false }
          );
        } else {
          Alert.alert(
            "Conta criada",
            "A tua conta de passageiro foi criada com sucesso. Já podes iniciar sessão.",
            [{ text: "Iniciar sessão", onPress: () => resolve() }],
            { cancelable: false }
          );
        }
      });

      router.replace("/login");
    } catch (error: any) {
      console.error("Erro no registo:", error);

      const mensagens: Record<string, string> = {
        "auth/email-already-in-use":
          "Já existe uma conta com este e-mail. Inicia sessão ou usa \"Esqueceu a senha?\".",
        "auth/invalid-email": "O endereço de e-mail não é válido.",
        "auth/weak-password": "A senha é demasiado fraca. Usa pelo menos 6 caracteres.",
        "auth/network-request-failed":
          "Sem ligação à internet. Verifica a rede e tenta novamente.",
      };

      Alert.alert(
        "Erro ao registar",
        mensagens[error?.code] || error?.message || "Não foi possível criar a conta."
      );

      // Se a conta chegou a ser criada no Authentication mas o perfil falhou,
      // terminamos a sessão para o utilizador não ficar num estado a meio.
      try {
        if (auth.currentUser) await signOut(auth);
      } catch {
        // Sem sessão para terminar — nada a fazer.
      }
    } finally {
      terminarAutoRegisto();
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.replace("/login" as any)}>
            <Text style={styles.backText}>Voltar para Login</Text>
          </TouchableOpacity>

          <View style={[styles.card, SHADOWS.large]}>
            <Text style={styles.title}>Criar Conta</Text>
            <Text style={styles.subtitle}>Junta-te à rede Taxi Viana</Text>

            {/* SELETOR DE PERFIL */}
            <Text style={styles.label}>Tipo de Perfil</Text>
            <View style={styles.roleContainer}>
              {(["passageiro", "motorista", "cobrador"] as UserRole[]).map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleChip, tipo === r && styles.roleChipActive]}
                  onPress={() => setTipo(r)}
                >
                  <Text style={[styles.roleText, tipo === r && styles.roleTextActive]}>
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* NOME COMPLETO */}
            <Text style={styles.label}>Nome Completo</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: João Manuel"
              placeholderTextColor={COLORS.textMuted}
              value={nome}
              onChangeText={setNome}
            />

            {/* EMAIL */}
            <Text style={styles.label}>E-mail</Text>
            <TextInput
              style={styles.input}
              placeholder="o.teu@email.com"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />

            {/* TELEFONE */}
            <Text style={styles.label}>Telefone</Text>
            <TextInput
              style={styles.input}
              placeholder="+244 9XX XXX XXX"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="phone-pad"
              value={telefone}
              onChangeText={setTelefone}
            />

            {/* SENHA */}
            <Text style={styles.label}>Senha</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {/* CAMPOS ESPECÍFICOS DO MOTORISTA */}
            {tipo === "motorista" && (
              <View style={styles.extraSection}>
                <Text style={styles.extraSectionTitle}>Dados da Viatura</Text>

                <Text style={styles.label}>Modelo da Viatura</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Toyota Hiace (Candongueiro)"
                  placeholderTextColor={COLORS.textMuted}
                  value={vehicleModelo}
                  onChangeText={setVehicleModelo}
                />

                <Text style={styles.label}>Matrícula</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: LD-00-00-XX"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="characters"
                  value={vehicleMatricula}
                  onChangeText={setVehicleMatricula}
                />

                <Text style={styles.label}>Capacidade (Lugares)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="15"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="numeric"
                  value={vehicleCapacidade}
                  onChangeText={setVehicleCapacidade}
                />
              </View>
            )}

            {/* SELEÇÃO DO MOTORISTA PARA O COBRADOR */}
            {tipo === "cobrador" && (
              <View style={styles.extraSection}>
                <Text style={styles.extraSectionTitle}>Motorista Associado</Text>
                <Text style={styles.extraSectionSub}>
                  Indica com quem vais trabalhar na rota de Viana. O Gestor confirma a
                  associação quando validar a tua conta.
                </Text>

                {loadingDrivers ? (
                  <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 10 }} />
                ) : drivers.length > 0 ? (
                  <View style={styles.driversList}>
                    {drivers.map((driver) => (
                      <TouchableOpacity
                        key={driver.uid}
                        style={[
                          styles.driverCard,
                          selectedMotoristaId === driver.uid && styles.driverCardSelected,
                        ]}
                        onPress={() => setSelectedMotoristaId(driver.uid)}
                      >
                        <Text
                          style={[
                            styles.driverName,
                            selectedMotoristaId === driver.uid && styles.driverNameSelected,
                          ]}
                        >
                          {driver.nome || driver.email}
                        </Text>
                        {driver.telefone ? (
                          <Text style={styles.driverSub}>{driver.telefone}</Text>
                        ) : null}
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : (
                  <>
                    <Text style={styles.label}>E-mail ou telefone do motorista</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="motorista@email.com ou +244 9XX XXX XXX"
                      placeholderTextColor={COLORS.textMuted}
                      autoCapitalize="none"
                      value={motoristaContacto}
                      onChangeText={setMotoristaContacto}
                    />
                    <Text style={styles.pedidoNota}>
                      A lista de motoristas só fica visível depois de iniciares sessão. Escreve
                      o contacto do teu motorista: o Gestor liga-vos automaticamente ao aprovar.
                    </Text>
                  </>
                )}
              </View>
            )}

            <Button
              title="Criar Conta"
              onPress={handleRegister}
              loading={loading}
              style={{ marginTop: 24 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flexGrow: 1, padding: 24, justifyContent: "center" },
  backBtn: { marginBottom: 16 },
  backText: { color: COLORS.primary, fontWeight: "700", fontSize: 15 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
  },
  title: { fontSize: 24, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 4 },
  subtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 20 },
  label: { fontSize: 13, fontWeight: "700", color: COLORS.textSecondary, marginBottom: 6, marginTop: 12 },
  roleContainer: { flexDirection: "row", gap: 8, marginBottom: 12 },
  roleChip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  roleChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  roleText: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary },
  roleTextActive: { color: "#FFF" },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  extraSection: {
    marginTop: 16,
    padding: 16,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  extraSectionTitle: { fontSize: 15, fontWeight: "800", color: COLORS.primary, marginBottom: 4 },
  extraSectionSub: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 12 },
  pedidoNota: { fontSize: 11, color: COLORS.textMuted, marginTop: 8, lineHeight: 16 },
  driversList: { gap: 8, marginTop: 8 },
  driverCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  driverCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  driverName: { fontSize: 14, fontWeight: "700", color: COLORS.textPrimary },
  driverNameSelected: { color: COLORS.primary },
  driverSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
});
