import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Alert,
  TextInput,
  Modal,
  ScrollView,
  Dimensions,
  Platform,
} from "react-native";
import {
  fetchUsers,
  updateUserRoleOrStatus,
  deactivateUser,
  fetchDrivers,
  encontrarEmailsDuplicados,
  saveVehicle,
  assignDriverToVehicle,
  assignConductorToVehicle,
  AppUserProfile,
} from "../../services/firestore";
import { COLORS, SHADOWS } from "../../utils/constants";
import { doc, setDoc, serverTimestamp, collection, onSnapshot } from "firebase/firestore";
import { auth, db } from "../../services/firebase";
import { sendPasswordResetEmail } from "firebase/auth";
import {
  createAuthUserAsAdmin,
  linkExistingAuthUserAsAdmin,
} from "../../services/admin_user.service";
import { useToast } from "../../context/ToastContext";
import { Button } from "../../components/ui/Button";
import { SidebarNav } from "../../components/ui/SidebarNav";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FilterRole = "todos" | "passageiro" | "motorista" | "cobrador" | "gestor" | "pendente";

export default function GestorUsers() {
  const { showSuccess, showError } = useToast();
  const [usersList, setUsersList] = useState<AppUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<FilterRole>("todos");

  // Estados dos Modais
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUserProfile | null>(null);

  // Formulário de Criação
  const [createNome, setCreateNome] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createTelefone, setCreateTelefone] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createTipo, setCreateTipo] = useState<"passageiro" | "motorista" | "cobrador" | "gestor">("passageiro");
  const [createStatus, setCreateStatus] = useState<"ativo" | "pendente_aprovacao">("ativo");
  const [submittingCreate, setSubmittingCreate] = useState(false);

  // Viatura do Motorista na Criação
  const [vehicleModelo, setVehicleModelo] = useState("");
  const [vehicleMatricula, setVehicleMatricula] = useState("");
  const [vehicleCapacidade, setVehicleCapacidade] = useState("15");

  // Motorista para o Cobrador na Criação
  const [driversList, setDriversList] = useState<AppUserProfile[]>([]);
  const [selectedMotoristaId, setSelectedMotoristaId] = useState<string | null>(null);

  // Formulário de Edição
  const [editNome, setEditNome] = useState("");
  const [editTelefone, setEditTelefone] = useState("");
  const [editTipo, setEditTipo] = useState<"passageiro" | "motorista" | "cobrador" | "gestor">("passageiro");
  const [editStatus, setEditStatus] = useState<"ativo" | "inativo" | "pendente_aprovacao">("ativo");
  const [submittingEdit, setSubmittingEdit] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const data = await fetchUsers();
      setUsersList(data || []);
    } catch (err) {
      console.error("Erro ao buscar utilizadores:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Listener em Tempo Real da Coleção 'users' no Firestore
    const unsub = onSnapshot(
      collection(db, "users"),
      async () => {
        const data = await fetchUsers();
        setUsersList(data || []);
        setLoading(false);
      },
      (err) => {
        console.warn("Aviso ao escutar utilizadores em tempo real:", err);
        loadUsers();
      }
    );

    return () => unsub();
  }, [loadUsers]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadUsers();
    setRefreshing(false);
  };

  const loadDrivers = async () => {
    try {
      const list = await fetchDrivers();
      setDriversList(list);
      if (list.length > 0 && !selectedMotoristaId) {
        setSelectedMotoristaId(list[0].uid);
      }
    } catch (err) {
      console.error("Erro ao buscar motoristas:", err);
    }
  };

  const handleOpenCreateModal = () => {
    setCreateNome("");
    setCreateEmail("");
    setCreateTelefone("");
    setCreatePassword("");
    setCreateTipo("passageiro");
    setCreateStatus("ativo");
    setVehicleModelo("");
    setVehicleMatricula("");
    setVehicleCapacidade("15");
    loadDrivers();
    setIsCreateModalOpen(true);
  };

  const handleCreateUser = async () => {
    if (!createNome || !createEmail || !createPassword) {
      Alert.alert("Campos Obrigatórios", "Preenche o nome, e-mail e senha.");
      return;
    }

    if (!EMAIL_REGEX.test(createEmail.trim())) {
      showError("Escreve um endereço de e-mail válido.");
      return;
    }

    if (createPassword.length < 6) {
      showError("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    if (createTipo === "motorista" && (!vehicleModelo.trim() || !vehicleMatricula.trim())) {
      Alert.alert("Viatura Necessária", "Insere o modelo e a matrícula da viatura do motorista.");
      return;
    }

    if (createTipo === "cobrador" && !selectedMotoristaId) {
      Alert.alert("Motorista Necessário", "Seleciona o motorista associado ao cobrador.");
      return;
    }

    setSubmittingCreate(true);
    try {
      // 1. Criar utilizador no Auth através de uma app Firebase secundária,
      //    para não terminar a sessão do Gestor que está a fazer o registo.
      const uid = await createAuthUserAsAdmin(createEmail.trim(), createPassword);

      let createdVeiculoId: string | undefined = undefined;
      let associatedMotoristaId: string | undefined = undefined;

      if (createTipo === "motorista") {
        createdVeiculoId = await saveVehicle({
          modelo: vehicleModelo.trim(),
          matricula: vehicleMatricula.trim().toUpperCase(),
          capacidade: parseInt(vehicleCapacidade) || 15,
          status: "ativo",
        });
      }

      if (createTipo === "cobrador" && selectedMotoristaId) {
        associatedMotoristaId = selectedMotoristaId;
        const driver = driversList.find((d) => d.uid === selectedMotoristaId);
        if (driver?.veiculoId) {
          createdVeiculoId = driver.veiculoId;
        }
      }

      // 2. Criar documento no Firestore
      const userPayload: any = {
        uid,
        nome: createNome.trim(),
        email: createEmail.trim(),
        telefone: createTelefone.trim(),
        tipo: createTipo,
        status: createStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (createdVeiculoId) userPayload.veiculoId = createdVeiculoId;
      if (associatedMotoristaId) userPayload.motoristaId = associatedMotoristaId;

      await setDoc(doc(db, "users", uid), userPayload);

      // 3. Fechar a ligação entre utilizador e viatura nos dois sentidos, para que
      //    os painéis do motorista e do cobrador encontrem a viatura da tripulação.
      if (createTipo === "motorista" && createdVeiculoId) {
        await assignDriverToVehicle(createdVeiculoId, uid);
      }
      if (createTipo === "cobrador" && createdVeiculoId) {
        await assignConductorToVehicle(createdVeiculoId, uid, createNome.trim());
      }

      Alert.alert("✅ Sucesso", `Utilizador ${createNome} registado com sucesso!`);
      setIsCreateModalOpen(false);
      loadUsers();
    } catch (err: any) {
      console.error("Erro ao criar utilizador:", err);

      // Conta ja existente no Authentication sem perfil no Firestore: em vez de
      // um beco sem saida, oferecemos associar o perfil a conta que ja existe.
      if (String(err?.message || "").includes("Já existe uma conta com este e-mail")) {
        Alert.alert(
          "Conta já existente",
          `Já existe uma conta de autenticação com ${createEmail.trim()}.\n\n` +
            "Se a senha que escreveste for a dessa conta, posso associar-lhe agora o perfil " +
            "em falta. Caso contrário, procura o utilizador na lista.",
          [
            { text: "Cancelar", style: "cancel" },
            { text: "Associar perfil", onPress: () => handleLinkExisting() },
          ]
        );
      } else {
        Alert.alert("Erro ao criar", err.message || "Falha ao registar o utilizador.");
      }
    } finally {
      setSubmittingCreate(false);
    }
  };

  /**
   * Cria o perfil em falta para uma conta que ja existe no Authentication.
   * Precisa da senha correta dessa conta, verificada numa app Firebase
   * secundaria para nao terminar a sessao do Gestor.
   */
  const handleLinkExisting = async () => {
    setSubmittingCreate(true);
    try {
      const uid = await linkExistingAuthUserAsAdmin(createEmail.trim(), createPassword);

      const userPayload: any = {
        uid,
        nome: createNome.trim(),
        email: createEmail.trim(),
        telefone: createTelefone.trim(),
        tipo: createTipo,
        status: createStatus,
        updatedAt: serverTimestamp(),
      };

      if (createTipo === "motorista" && vehicleModelo.trim() && vehicleMatricula.trim()) {
        const veiculoId = await saveVehicle({
          modelo: vehicleModelo.trim(),
          matricula: vehicleMatricula.trim().toUpperCase(),
          capacidade: parseInt(vehicleCapacidade) || 15,
          status: "ativo",
        });
        userPayload.veiculoId = veiculoId;
        await setDoc(doc(db, "users", uid), userPayload, { merge: true });
        await assignDriverToVehicle(veiculoId, uid);
      } else {
        if (createTipo === "cobrador" && selectedMotoristaId) {
          userPayload.motoristaId = selectedMotoristaId;
          const driver = driversList.find((d) => d.uid === selectedMotoristaId);
          if (driver?.veiculoId) userPayload.veiculoId = driver.veiculoId;
        }
        await setDoc(doc(db, "users", uid), userPayload, { merge: true });
        if (createTipo === "cobrador" && userPayload.veiculoId) {
          await assignConductorToVehicle(userPayload.veiculoId, uid, createNome.trim());
        }
      }

      showSuccess(`Perfil associado à conta existente de ${createNome || createEmail}.`);
      setIsCreateModalOpen(false);
      loadUsers();
    } catch (err: any) {
      console.error("Erro ao associar conta existente:", err);
      showError(err?.message || "Não foi possível associar o perfil.");
    } finally {
      setSubmittingCreate(false);
    }
  };


  const handleOpenEditModal = (userItem: AppUserProfile) => {
    setEditingUser(userItem);
    setEditNome(userItem.nome || "");
    setEditTelefone(userItem.telefone || "");
    setEditTipo(userItem.tipo || "passageiro");
    setEditStatus(userItem.status || "ativo");
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    setSubmittingEdit(true);
    try {
      await updateUserRoleOrStatus(editingUser.uid, {
        nome: editNome.trim(),
        telefone: editTelefone.trim(),
        tipo: editTipo,
        status: editStatus,
      });

      Alert.alert("✅ Perfil Atualizado", `Os dados de ${editNome || editingUser.email} foram atualizados.`);
      setIsEditModalOpen(false);
      setEditingUser(null);
      loadUsers();
    } catch (err: any) {
      console.error("Erro ao editar utilizador:", err);
      Alert.alert("Erro", "Não foi possível atualizar o perfil.");
    } finally {
      setSubmittingEdit(false);
    }
  };

  /**
   * Envia ao utilizador um link para definir uma nova senha.
   * O Gestor não consegue (nem deve) ver ou alterar senhas de terceiros — o
   * Firebase só permite a redefinição pelo próprio, por e-mail.
   */
  const handleSendPasswordReset = (userItem: AppUserProfile) => {
    if (!userItem.email) {
      showError("Este utilizador não tem e-mail registado.");
      return;
    }

    Alert.alert(
      "Recuperar senha",
      `Enviar para ${userItem.email} um link para definir uma nova senha?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Enviar",
          onPress: async () => {
            try {
              await sendPasswordResetEmail(auth, userItem.email!);
              showSuccess(`Link de recuperação enviado para ${userItem.email}.`);
            } catch (err: any) {
              console.warn("Erro ao enviar recuperação:", err?.code);
              showError(
                err?.code === "auth/user-not-found"
                  ? "Não existe conta de autenticação com este e-mail."
                  : "Não foi possível enviar o e-mail de recuperação."
              );
            }
          },
        },
      ]
    );
  };

  const handleToggleStatus = async (userItem: AppUserProfile) => {
    const newStatus = userItem.status === "inativo" ? "ativo" : "inativo";
    const actionLabel = newStatus === "ativo" ? "ativar" : "bloquear";
    const confirmMsg = `Tens a certeza que queres ${actionLabel} o utilizador ${userItem.nome || userItem.email}?`;

    const performToggle = async () => {
      try {
        await updateUserRoleOrStatus(userItem.uid, { status: newStatus });

        // Aprovar um motorista que se registou com dados de viatura: é neste
        // momento que a viatura entra na frota e a tripulação fica ligada.
        // O auto-registo não pode criar viaturas (só o Gestor tem essa permissão).
        let approvedVehicleId: string | undefined;
        if (newStatus === "ativo" && userItem.tipo === "motorista" && userItem.veiculoPendente) {
          approvedVehicleId = await saveVehicle({
            modelo: userItem.veiculoPendente.modelo,
            matricula: userItem.veiculoPendente.matricula,
            capacidade: userItem.veiculoPendente.capacidade || 15,
            status: "ativo",
          });
          await assignDriverToVehicle(approvedVehicleId, userItem.uid);
          await updateUserRoleOrStatus(userItem.uid, { veiculoPendente: null });
        }

        // Aprovar um cobrador que indicou o motorista com quem trabalha.
        if (newStatus === "ativo" && userItem.tipo === "cobrador" && userItem.motoristaId) {
          const driver = usersList.find((u) => u.uid === userItem.motoristaId);
          if (driver?.veiculoId) {
            await assignConductorToVehicle(
              driver.veiculoId,
              userItem.uid,
              userItem.nome || userItem.email
            );
          }
        }

        // Atualizar estado local instantaneamente
        setUsersList((prev) =>
          prev.map((u) => (u.uid === userItem.uid ? { ...u, status: newStatus } : u))
        );

        const msg = approvedVehicleId
          ? `O utilizador ${userItem.nome || userItem.email} está agora ativo e a viatura ${userItem.veiculoPendente?.matricula} foi registada na frota.`
          : `O utilizador ${userItem.nome || userItem.email} está agora ${newStatus}.`;
        if (Platform.OS === "web") {
          window.alert(msg);
        } else {
          Alert.alert("Status Atualizado", msg);
        }
      } catch (err) {
        console.error("Erro ao alterar status:", err);
        Alert.alert("Erro", "Falha ao alterar o status do utilizador.");
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm(confirmMsg)) {
        await performToggle();
      }
    } else {
      await performToggle();
    }
  };

  const handleDeleteUser = (userItem: AppUserProfile) => {
    // NAO apagamos o documento: o SDK cliente do Firebase nao consegue eliminar
    // a conta do Authentication, e um utilizador sem perfil conseguia continuar
    // a entrar na aplicacao (era tratado como passageiro). Desativar e o que
    // bloqueia mesmo o acesso — o AuthContext termina a sessao de contas inativas.
    const confirmMessage = `Desativar a conta de ${userItem.nome || userItem.email}? O acesso à aplicação fica bloqueado imediatamente. Podes reativar mais tarde.`;

    const performDelete = async () => {
      try {
        await deactivateUser(userItem.uid);
        setUsersList((prev) =>
          prev.map((u) => (u.uid === userItem.uid ? { ...u, status: "inativo" } : u))
        );

        if (Platform.OS === "web") {
          window.alert("Conta desativada. O acesso foi bloqueado.");
        } else {
          Alert.alert("Conta desativada", "O acesso à aplicação foi bloqueado.");
        }
      } catch (err) {
        console.error("Erro ao eliminar:", err);
        showError("Falha ao desativar a conta.");
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm(confirmMessage)) {
        performDelete();
      }
    } else {
      Alert.alert("Desativar conta", confirmMessage, [
        { text: "Cancelar", style: "cancel" },
        { text: "Desativar", style: "destructive", onPress: performDelete },
      ]);
    }
  };

  // Filtragem Dinâmica por Busca e Perfil
  // Perfis repetidos para o mesmo e-mail. Antes eram silenciosamente colapsados
  // num só pela `fetchUsers`, o que os tornava invisíveis para a gestão apesar
  // de continuarem a poder entrar na aplicação.
  const emailsDuplicados = useMemo(() => encontrarEmailsDuplicados(usersList), [usersList]);

  const filteredUsers = usersList.filter((u) => {
    const matchesSearch =
      (u.nome || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (selectedFilter === "todos") return true;
    if (selectedFilter === "pendente") return u.status === "pendente_aprovacao";
    return u.tipo === selectedFilter;
  });

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const { width } = Dimensions.get("window");
  const isLargeScreen = width >= 768;

  return (
    <SafeAreaView style={styles.container}>
      <View style={{ flex: 1, flexDirection: isLargeScreen ? "row" : "column" }}>
        <SidebarNav />
        <View style={{ flex: 1 }}>
          {/* No telemovel o SidebarNav nao aparece: e este cabecalho que
              da acesso ao menu completo do Gestor. */}
          <PassengerHeaderNav title="👥 Gestão de Utilizadores" subtitle="Criar, aprovar e gerir contas" />
      {/* HEADER PRINCIPAL */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Gestão de Utilizadores (CRUD)</Text>
        <TouchableOpacity style={styles.addHeaderBtn} onPress={handleOpenCreateModal}>
          <Text style={styles.addHeaderBtnText}>+ Novo</Text>
        </TouchableOpacity>
      </View>

      {/* BARRA DE PESQUISA */}
      <View style={styles.searchSection}>
        <View style={styles.searchInputWrapper}>
          <Text style={{ fontSize: 16, marginRight: 8 }}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Procurar por nome ou e-mail..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {/* CHIPS DE FILTRO POR PAPEL */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          {(["todos", "passageiro", "motorista", "cobrador", "gestor", "pendente"] as FilterRole[]).map((f) => (
            <TouchableOpacity
              key={f}
              style={[styles.filterChip, selectedFilter === f && styles.filterChipActive]}
              onPress={() => setSelectedFilter(f)}
            >
              <Text style={[styles.filterChipText, selectedFilter === f && styles.filterChipTextActive]}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* AVISO DE CONTAS REPETIDAS */}
      {emailsDuplicados.size > 0 && (
        <View style={styles.avisoDuplicados}>
          <Text style={styles.avisoTitulo}>
            {emailsDuplicados.size} e-mail(s) com mais do que um perfil
          </Text>
          <Text style={styles.avisoTexto}>
            {Array.from(emailsDuplicados.keys()).join(", ")}
          </Text>
          <Text style={styles.avisoNota}>
            A mesma pessoa tem perfis repetidos. Cada um e uma conta separada e continua a poder
            entrar: desativa os que nao usa, para nao ficarem acessos por controlar.
          </Text>
        </View>
      )}

      {/* LISTA DE UTILIZADORES */}
      <FlatList
        data={filteredUsers}
        keyExtractor={(item) => item.uid}
        contentContainerStyle={filteredUsers.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>👥</Text>
            <Text style={styles.emptyTitle}>Sem informação disponível</Text>
            <Text style={styles.emptySubtitle}>
              Nenhum utilizador encontrado na Firestore para o filtro selecionado.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, SHADOWS.small]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{item.nome || "Sem Nome"}</Text>
              <Text style={styles.userEmail}>{item.email || "Sem e-mail"}</Text>
              {item.telefone ? <Text style={styles.userSubInfo}>📞 {item.telefone}</Text> : null}

              {item.veiculoPendente ? (
                <Text style={styles.pendingInfo}>
                  🚘 Viatura pedida: {item.veiculoPendente.modelo} ({item.veiculoPendente.matricula}) ·{" "}
                  {item.veiculoPendente.capacidade} lugares — registada ao aprovar
                </Text>
              ) : null}

              {item.tipo === "cobrador" && item.motoristaNome ? (
                <Text style={styles.pendingInfo}>👨‍✈️ Motorista indicado: {item.motoristaNome}</Text>
              ) : null}

              <View style={styles.badgeRow}>
                <View style={[styles.roleBadge, { backgroundColor: COLORS.primary }]}>
                  <Text style={styles.badgeText}>{item.tipo || "passageiro"}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor:
                        item.status === "pendente_aprovacao"
                          ? COLORS.warning
                          : item.status === "inativo"
                          ? COLORS.danger
                          : COLORS.success,
                    },
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {item.status === "pendente_aprovacao" ? "pendente" : item.status || "ativo"}
                  </Text>
                </View>
              </View>
            </View>

            {/* AÇÕES CRUD */}
            <View style={styles.cardActions}>
              <View style={styles.actionRowTop}>
                <TouchableOpacity onPress={() => handleOpenEditModal(item)} style={styles.editBtn}>
                  <Text style={styles.actionBtnText}>✏️ Editar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleSendPasswordReset(item)}
                  style={styles.resetBtn}
                >
                  <Text style={styles.resetBtnText}>Senha</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDeleteUser(item)} style={styles.deleteBtn}>
                  <Text style={styles.deleteBtnText}>Desativar</Text>
                </TouchableOpacity>
              </View>

              {item.status === "pendente_aprovacao" ? (
                <TouchableOpacity
                  onPress={() => handleToggleStatus(item)}
                  style={[styles.statusBtn, { backgroundColor: COLORS.warningBg, borderColor: COLORS.warning, borderWidth: 1 }]}
                >
                  <Text style={{ color: COLORS.warning, fontSize: 12, fontWeight: "800" }}>
                    ✅ Aprovar
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => handleToggleStatus(item)}
                  style={[
                    styles.statusBtn,
                    { backgroundColor: item.status === "inativo" ? COLORS.successBg : COLORS.dangerBg },
                  ]}
                >
                  <Text
                    style={{
                      color: item.status === "inativo" ? COLORS.success : COLORS.danger,
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    {item.status === "inativo" ? "Ativar" : "Bloquear"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      />

      {/* MODAL DE CRIAÇÃO (+ NOVO UTILIZADOR) */}
      <Modal visible={isCreateModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>+ Registar Novo Utilizador</Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 450 }}>
              <Text style={styles.inputLabel}>Perfil / Role</Text>
              <View style={styles.roleContainerModal}>
                {(["passageiro", "motorista", "cobrador", "gestor"] as const).map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.modalRoleChip, createTipo === r && styles.modalRoleChipActive]}
                    onPress={() => setCreateTipo(r)}
                  >
                    <Text style={[styles.modalRoleText, createTipo === r && styles.modalRoleTextActive]}>
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Nome Completo</Text>
              <TextInput style={styles.modalInput} value={createNome} onChangeText={setCreateNome} placeholder="Ex: António Silva" />

              <Text style={styles.inputLabel}>E-mail</Text>
              <TextInput style={styles.modalInput} value={createEmail} onChangeText={setCreateEmail} placeholder="exemplo@email.com" keyboardType="email-address" autoCapitalize="none" />

              <Text style={styles.inputLabel}>Telefone</Text>
              <TextInput style={styles.modalInput} value={createTelefone} onChangeText={setCreateTelefone} placeholder="+244 9XX XXX XXX" keyboardType="phone-pad" />

              <Text style={styles.inputLabel}>Senha</Text>
              <TextInput style={styles.modalInput} value={createPassword} onChangeText={setCreatePassword} placeholder="••••••••" secureTextEntry />

              <Text style={styles.inputLabel}>Status Inicial</Text>
              <View style={styles.roleContainerModal}>
                <TouchableOpacity
                  style={[styles.modalRoleChip, createStatus === "ativo" && styles.modalRoleChipActive]}
                  onPress={() => setCreateStatus("ativo")}
                >
                  <Text style={[styles.modalRoleText, createStatus === "ativo" && styles.modalRoleTextActive]}>Ativo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalRoleChip, createStatus === "pendente_aprovacao" && styles.modalRoleChipActive]}
                  onPress={() => setCreateStatus("pendente_aprovacao")}
                >
                  <Text style={[styles.modalRoleText, createStatus === "pendente_aprovacao" && styles.modalRoleTextActive]}>Pendente</Text>
                </TouchableOpacity>
              </View>

              {/* DADOS ADICIONAIS DE MOTORISTA */}
              {createTipo === "motorista" && (
                <View style={styles.extraModalBox}>
                  <Text style={styles.extraBoxTitle}>🚘 Dados da Viatura</Text>
                  <TextInput style={styles.modalInput} value={vehicleModelo} onChangeText={setVehicleModelo} placeholder="Modelo (ex: Toyota Hiace)" />
                  <TextInput style={styles.modalInput} value={vehicleMatricula} onChangeText={setVehicleMatricula} placeholder="Matrícula (ex: LD-00-00-XX)" />
                  <TextInput style={styles.modalInput} value={vehicleCapacidade} onChangeText={setVehicleCapacidade} placeholder="Capacidade (15)" keyboardType="numeric" />
                </View>
              )}

              {/* SELEÇÃO DE MOTORISTA PARA COBRADOR */}
              {createTipo === "cobrador" && (
                <View style={styles.extraModalBox}>
                  <Text style={styles.extraBoxTitle}>👥 Motorista Associado</Text>
                  {driversList.map((d) => (
                    <TouchableOpacity
                      key={d.uid}
                      style={[styles.driverSelectChip, selectedMotoristaId === d.uid && styles.driverSelectChipActive]}
                      onPress={() => setSelectedMotoristaId(d.uid)}
                    >
                      <Text style={{ fontWeight: "700", color: selectedMotoristaId === d.uid ? "#FFF" : COLORS.textPrimary }}>
                        🚘 {d.nome || d.email}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button title="Cancelar" variant="secondary" onPress={() => setIsCreateModalOpen(false)} style={{ flex: 1 }} />
              <Button title="Criar Conta" onPress={handleCreateUser} loading={submittingCreate} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL DE EDIÇÃO (✏️ EDITAR UTILIZADOR) */}
      <Modal visible={isEditModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>✏️ Editar Perfil de Utilizador</Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
              <Text style={styles.inputLabel}>Nome Completo</Text>
              <TextInput style={styles.modalInput} value={editNome} onChangeText={setEditNome} />

              <Text style={styles.inputLabel}>Telefone</Text>
              <TextInput style={styles.modalInput} value={editTelefone} onChangeText={setEditTelefone} keyboardType="phone-pad" />

              <Text style={styles.inputLabel}>Perfil / Role</Text>
              <View style={styles.roleContainerModal}>
                {(["passageiro", "motorista", "cobrador", "gestor"] as const).map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.modalRoleChip, editTipo === r && styles.modalRoleChipActive]}
                    onPress={() => setEditTipo(r)}
                  >
                    <Text style={[styles.modalRoleText, editTipo === r && styles.modalRoleTextActive]}>
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Status da Conta</Text>
              <View style={styles.roleContainerModal}>
                {(["ativo", "inativo", "pendente_aprovacao"] as const).map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.modalRoleChip, editStatus === s && styles.modalRoleChipActive]}
                    onPress={() => setEditStatus(s)}
                  >
                    <Text style={[styles.modalRoleText, editStatus === s && styles.modalRoleTextActive]}>
                      {s === "pendente_aprovacao" ? "Pendente" : s.charAt(0).toUpperCase() + s.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button title="Cancelar" variant="secondary" onPress={() => setIsEditModalOpen(false)} style={{ flex: 1 }} />
              <Button title="Guardar Alterações" onPress={handleSaveEdit} loading={submittingEdit} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  avisoDuplicados: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warning,
  },
  avisoTitulo: { fontSize: 13, fontWeight: "800", color: COLORS.warning },
  avisoTexto: { fontSize: 12, color: COLORS.textPrimary, marginTop: 4 },
  avisoNota: { fontSize: 11, color: COLORS.textSecondary, marginTop: 6, lineHeight: 15 },
  container: { flex: 1, backgroundColor: COLORS.background },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 20,
    paddingVertical: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  backBtn: { padding: 4 },
  backText: { color: "#fff", fontWeight: "700" },
  headerTitle: { color: "#fff", fontSize: 16, fontWeight: "800" },
  resetBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  resetBtnText: { color: COLORS.primary, fontWeight: "800", fontSize: 11 },
  addHeaderBtn: { backgroundColor: COLORS.accent, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  addHeaderBtnText: { color: COLORS.primaryDark, fontWeight: "800", fontSize: 13 },
  searchSection: { padding: 16, backgroundColor: "#FFF", borderBottomWidth: 1, borderColor: COLORS.border },
  searchInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary },
  filterScroll: { flexDirection: "row", gap: 8 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    marginRight: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipText: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary },
  filterChipTextActive: { color: "#FFF" },
  list: { padding: 16, gap: 12 },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: COLORS.textPrimary, marginBottom: 8 },
  emptySubtitle: { fontSize: 14, color: COLORS.textSecondary, textAlign: "center", paddingHorizontal: 20 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  userName: { fontSize: 16, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 2 },
  userEmail: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 4 },
  userSubInfo: { fontSize: 12, color: COLORS.textMuted, marginBottom: 8 },
  pendingInfo: {
    fontSize: 11,
    color: COLORS.primaryDark,
    backgroundColor: COLORS.accentLight,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 8,
    fontWeight: "600",
    lineHeight: 16,
  },
  badgeRow: { flexDirection: "row", gap: 8 },
  roleBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  cardActions: { gap: 8, alignItems: "flex-end" },
  actionRowTop: { flexDirection: "row", gap: 6 },
  editBtn: { backgroundColor: COLORS.surface, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  deleteBtn: { backgroundColor: COLORS.dangerBg, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: COLORS.danger },
  actionBtnText: { fontSize: 11, fontWeight: "700", color: COLORS.textPrimary },
  deleteBtnText: { fontSize: 12 },
  statusBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "#FFF", borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: COLORS.textPrimary, marginBottom: 16 },
  inputLabel: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary, marginTop: 10, marginBottom: 4 },
  modalInput: { backgroundColor: COLORS.surface, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: COLORS.textPrimary },
  roleContainerModal: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginVertical: 6 },
  modalRoleChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  modalRoleChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modalRoleText: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary },
  modalRoleTextActive: { color: "#FFF" },
  extraModalBox: { marginTop: 12, padding: 12, backgroundColor: COLORS.surface, borderRadius: 12, gap: 8 },
  extraBoxTitle: { fontSize: 13, fontWeight: "800", color: COLORS.primary },
  driverSelectChip: { padding: 10, borderRadius: 8, backgroundColor: "#FFF", borderWidth: 1, borderColor: COLORS.border, marginTop: 4 },
  driverSelectChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modalFooter: { flexDirection: "row", gap: 12, marginTop: 20 },
});
