import { useMemo, useState } from "react";
import { useAdminUser } from "../lib/auth";
import { recordAudit } from "../lib/db";
import { filterRows, useCollection } from "../lib/store";
import {
  createUserFull,
  deactivateUser,
  deleteUserProfile,
  linkUserFull,
  reactivateUser,
  encontrarEmailsDuplicados,
  encontrarPapeisInvalidos,
  updateUser,
  userId,
  type NewUserInput,
} from "../lib/users.service";
import { downloadCsv, formatDateTime } from "../lib/format";
import { DataTable } from "../components/DataTable";
import { Alert, Badge, ConfirmDialog, Modal, StatCard, useToast, type ConfirmOptions } from "../components/ui";
import { Icon, FileIcon } from "../components/Icon";
import { RefName } from "../components/RefName";
import { propagateLabelChange } from "../lib/relations";
import type { AdminUser, UserRole } from "../lib/types";
import type { ColumnDef } from "../lib/schemas";

const ROLES: { value: UserRole; label: string }[] = [
  { value: "passageiro", label: "Passageiro" },
  { value: "motorista", label: "Motorista" },
  { value: "cobrador", label: "Cobrador" },
  { value: "gestor", label: "Gestor (acesso total)" },
];

const COLUMNS: ColumnDef[] = [
  { key: "nome", label: "Nome" },
  { key: "email", label: "E-mail" },
  { key: "telefone", label: "Telefone", width: "150px" },
  { key: "tipo", label: "Perfil", format: "badge", width: "120px" },
  { key: "status", label: "Estado", format: "badge", width: "120px" },
  { key: "createdAt", label: "Registado", format: "datetime", width: "160px" },
];

/**
 * GESTÃO DE UTILIZADORES
 * ======================
 *
 * Ecrã dedicado (e não o CRUD genérico) porque um utilizador vive em dois
 * sítios: a conta no Firebase Authentication e o perfil em `users/{uid}`. Criar,
 * bloquear ou eliminar tem regras próprias — descritas em `lib/users.service.ts`.
 */
export function Users() {
  const admin = useAdminUser();
  const toast = useToast();
  const { rows, loading, error } = useCollection("users");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [detail, setDetail] = useState<AdminUser | null>(null);
  const [confirm, setConfirm] = useState<{ options: ConfirmOptions; run: (reason?: string) => Promise<void> } | null>(
    null
  );

  const users = rows as AdminUser[];

  const filtered = useMemo(() => {
    let list = filterRows(users, search, ["nome", "email", "telefone", "tipo", "status"]) as AdminUser[];
    if (roleFilter) list = list.filter((u) => u.tipo === roleFilter);
    if (statusFilter) list = list.filter((u) => (u.status || "ativo") === statusFilter);
    return list;
  }, [users, search, roleFilter, statusFilter]);

  // Contas que exigem atenção estrutural, não operacional: perfis repetidos para
  // o mesmo e-mail e papéis gravados com valores que o sistema não reconhece.
  const duplicados = useMemo(() => encontrarEmailsDuplicados(users), [users]);
  const papeisInvalidos = useMemo(() => encontrarPapeisInvalidos(users), [users]);

  const counts = useMemo(
    () => ({
      total: users.length,
      gestores: users.filter((u) => u.tipo === "gestor").length,
      motoristas: users.filter((u) => u.tipo === "motorista").length,
      cobradores: users.filter((u) => u.tipo === "cobrador").length,
      passageiros: users.filter((u) => u.tipo === "passageiro").length,
      pendentes: users.filter((u) => u.status === "pendente_aprovacao").length,
      inativos: users.filter((u) => u.status === "inativo").length,
    }),
    [users]
  );

  function askDeactivate(user: AdminUser) {
    setConfirm({
      options: {
        title: "Bloquear acesso",
        message: `A conta de ${user.nome} passa a "inativo" e deixa de conseguir usar a app — a sessão é terminada no próximo arranque. A conta continua a existir no Firebase Authentication.`,
        confirmLabel: "Bloquear conta",
        danger: true,
        askReason: true,
      },
      run: async (reason) => {
        await deactivateUser(userId(user), reason);
        await recordAudit(admin.uid, admin.nome, "bloqueou utilizador", { alvo: user.uid, nome: user.nome, motivo: reason });
        toast.success(`${user.nome} foi bloqueado.`);
      },
    });
  }

  function askReactivate(user: AdminUser) {
    setConfirm({
      options: {
        title: "Reativar conta",
        message: `${user.nome} volta a ter acesso à aplicação com o perfil de ${user.tipo}.`,
        confirmLabel: "Reativar",
      },
      run: async () => {
        await reactivateUser(userId(user));
        await recordAudit(admin.uid, admin.nome, "reativou utilizador", { alvo: user.uid, nome: user.nome });
        toast.success(`${user.nome} foi reativado.`);
      },
    });
  }

  function askDelete(user: AdminUser) {
    setConfirm({
      options: {
        title: "Eliminar perfil",
        message:
          `Isto apaga o documento users/${user.uid} do Firestore, mas NÃO remove a conta do Firebase ` +
          "Authentication — o SDK web não o consegue fazer. A conta continuará a conseguir autenticar-se e, " +
          "sem perfil, a app volta a criá-lo como passageiro. Para bloquear mesmo o acesso, usa \"Bloquear\".",
        confirmLabel: "Eliminar mesmo assim",
        danger: true,
      },
      run: async () => {
        await deleteUserProfile(userId(user));
        await recordAudit(admin.uid, admin.nome, "eliminou perfil de utilizador", { alvo: user.uid, nome: user.nome });
        toast.success("Perfil eliminado do Firestore.");
      },
    });
  }

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">
            <Icon name="users" size={21} className="page-icon" />
            Utilizadores
          </h1>
          <p>Contas do sistema, perfis de acesso e estado de cada utilizador.</p>
        </div>
        <div className="btn-row">
          <button
            className="btn secondary"
            onClick={() => downloadCsv("utilizadores", filtered, COLUMNS)}
            disabled={!filtered.length}
            title="Exportar para folha de cálculo"
          >
            <FileIcon kind="csv" />
            Exportar CSV
          </button>
          <button className="btn" onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} />
            Novo utilizador
          </button>
        </div>
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {duplicados.size > 0 && (
        <Alert kind="warn">
          <strong>
            {duplicados.size} e-mail(s) com mais do que um perfil:{" "}
            {Array.from(duplicados.keys()).join(", ")}
          </strong>
          <br />
          Cada perfil é uma conta separada e todas continuam a conseguir entrar. Decide qual manter
          e bloqueia as restantes — enquanto ficarem assim, há acessos por controlar.
        </Alert>
      )}

      {papeisInvalidos.length > 0 && (
        <Alert kind="warn">
          <strong>
            {papeisInvalidos.length} conta(s) com um perfil que o sistema não reconhece:{" "}
            {Array.from(new Set(papeisInvalidos.map((u) => String(u.tipo)))).join(", ")}
          </strong>
          <br />
          As regras do Firestore comparam o valor exato, por isso estas contas não têm as
          permissões que o nome sugere. Edita cada uma e escolhe um dos quatro perfis.
        </Alert>
      )}

      <div className="grid grid-kpi" style={{ marginBottom: 18 }}>
        <StatCard label="Total de contas" value={counts.total} icon="users" tone="accent" />
        <StatCard label="Por aprovar" value={counts.pendentes} icon="hourglass" tone={counts.pendentes ? "warning" : undefined} />
        <StatCard label="Motoristas" value={counts.motoristas} icon="van" />
        <StatCard label="Cobradores" value={counts.cobradores} icon="ticket" />
        <StatCard label="Passageiros" value={counts.passageiros} icon="person-standing" />
        <StatCard label="Gestores" value={counts.gestores} icon="shield" />
        <StatCard label="Bloqueados" value={counts.inativos} icon="ban" tone={counts.inativos ? "danger" : undefined} />
      </div>

      <div className="card">
        <div className="card-head">
          <input
            className="search-input"
            placeholder="Pesquisar por nome, e-mail ou telefone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select style={{ width: 170 }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">Todos os perfis</option>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <select style={{ width: 170 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Todos os estados</option>
            <option value="ativo">Ativo</option>
            <option value="pendente_aprovacao">Pendente</option>
            <option value="inativo">Inativo</option>
          </select>
          <span className="small muted">{filtered.length} resultados</span>
        </div>

        <DataTable
          rows={filtered}
          columns={COLUMNS}
          loading={loading}
          onRowClick={(row) => setDetail(row as AdminUser)}
          emptyTitle="Nenhum utilizador encontrado"
          actions={[
            { label: "Ver", icon: "eye", tone: "ghost", onClick: (row) => setDetail(row as AdminUser) },
            { label: "Editar", icon: "edit", tone: "secondary", onClick: (row) => setEditing(row as AdminUser) },
            {
              label: "Bloquear",
              icon: "ban",
              tone: "danger",
              visible: (row) => row.status !== "inativo" && row.uid !== admin.uid && row.id !== admin.uid,
              onClick: (row) => askDeactivate(row as AdminUser),
            },
            {
              label: "Reativar",
              icon: "check",
              tone: "success",
              visible: (row) => row.status === "inativo",
              onClick: (row) => askReactivate(row as AdminUser),
            },
          ]}
        />
      </div>

      {creating && (
        <CreateUserModal
          existingUsers={users}
          onClose={() => setCreating(false)}
          onCreated={(nome) => {
            setCreating(false);
            toast.success(`Conta de ${nome} criada com sucesso.`);
          }}
        />
      )}

      {editing && (
        <EditUserModal
          user={editing}
          drivers={users.filter((u) => u.tipo === "motorista")}
          onClose={() => setEditing(null)}
          onSaved={(sincronizados) => {
            setEditing(null);
            toast.success(
              sincronizados > 0
                ? `Utilizador atualizado. ${sincronizados} registo(s) relacionado(s) foram sincronizados.`
                : "Utilizador atualizado."
            );
          }}
        />
      )}

      {detail && (
        <UserDetailModal
          user={detail}
          onClose={() => setDetail(null)}
          onDelete={() => {
            const u = detail;
            setDetail(null);
            askDelete(u);
          }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          options={confirm.options}
          onCancel={() => setConfirm(null)}
          onConfirm={async (reason) => {
            try {
              await confirm.run(reason);
            } catch (err: any) {
              toast.error(err?.message || "Não foi possível concluir a operação.");
            } finally {
              setConfirm(null);
            }
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------- Criar utilizador */

function CreateUserModal({
  existingUsers,
  onClose,
  onCreated,
}: {
  existingUsers: AdminUser[];
  onClose: () => void;
  onCreated: (nome: string) => void;
}) {
  const admin = useAdminUser();
  const [form, setForm] = useState<NewUserInput>({
    nome: "",
    email: "",
    password: "",
    telefone: "",
    tipo: "passageiro",
    status: "ativo",
  });
  /**
   * "Associar" existe para contas que já estão no Authentication mas ficaram
   * sem documento em `users` — conseguem entrar mas são invisíveis à gestão.
   * Nesse modo a senha serve para autenticar a conta existente, não para a criar.
   */
  const [mode, setMode] = useState<"create" | "link">("create");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<NewUserInput>) => setForm((prev) => ({ ...prev, ...patch }));

  async function submit() {
    if (!form.nome.trim()) return setError("Escreve o nome do utilizador.");
    if (!form.email.trim()) return setError("Escreve o e-mail.");
    if (form.password.length < 6) return setError("A senha tem de ter pelo menos 6 caracteres.");

    setBusy(true);
    setError(null);
    try {
      const uid = mode === "create" ? await createUserFull(form) : await linkUserFull(form);
      await recordAudit(admin.uid, admin.nome, mode === "create" ? "criou utilizador" : "associou conta existente", {
        alvo: uid,
        email: form.email,
        tipo: form.tipo,
      });
      onCreated(form.nome);
    } catch (err: any) {
      setError(err?.message || "Não foi possível criar a conta.");
      setBusy(false);
    }
  }

  return (
    <Modal
      title={mode === "create" ? "Novo utilizador" : "Associar conta existente"}
      subtitle="Cria a conta de autenticação e o perfil no Firestore"
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button className="btn" onClick={submit} disabled={busy}>
            {busy ? "A processar…" : mode === "create" ? "Criar conta" : "Associar perfil"}
          </button>
        </>
      }
    >
      <div className="tabs">
        <button className={`tab ${mode === "create" ? "active" : ""}`} onClick={() => setMode("create")}>
          Criar conta nova
        </button>
        <button className={`tab ${mode === "link" ? "active" : ""}`} onClick={() => setMode("link")}>
          Associar conta existente
        </button>
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {mode === "link" && (
        <Alert kind="info">
          Usa isto quando o e-mail já existe no Firebase Authentication mas não aparece na lista — a conta ficou sem
          perfil. É preciso a senha atual da conta, porque o SDK web não consegue consultar o Authentication por e-mail.
        </Alert>
      )}

      <div className="form-grid">
        <div className="field">
          <label>
            Nome completo <span className="req">*</span>
          </label>
          <input value={form.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: João Baptista" />
        </div>

        <div className="field">
          <label>Telefone</label>
          <input value={form.telefone} onChange={(e) => set({ telefone: e.target.value })} placeholder="+244 9XX XXX XXX" />
        </div>

        <div className="field">
          <label>
            E-mail <span className="req">*</span>
          </label>
          <input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} autoComplete="off" />
        </div>

        <div className="field">
          <label>
            Senha <span className="req">*</span>
          </label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => set({ password: e.target.value })}
            autoComplete="new-password"
          />
          <span className="help">
            {mode === "create" ? "Mínimo 6 caracteres. Entrega-a ao utilizador." : "Senha atual da conta existente."}
          </span>
        </div>

        <div className="field">
          <label>
            Perfil <span className="req">*</span>
          </label>
          <select value={form.tipo} onChange={(e) => set({ tipo: e.target.value as UserRole })}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          {form.tipo === "gestor" && (
            <span className="help" style={{ color: "var(--warning)" }}>
              Um gestor tem acesso total a este painel e a todos os dados.
            </span>
          )}
        </div>

        <div className="field">
          <label>Estado inicial</label>
          <select value={form.status} onChange={(e) => set({ status: e.target.value as AdminUser["status"] })}>
            <option value="ativo">Ativo</option>
            <option value="pendente_aprovacao">Pendente de aprovação</option>
            <option value="inativo">Inativo</option>
          </select>
        </div>

        {form.tipo === "cobrador" && (
          <div className="field full">
            <label>Motorista associado</label>
            <select value={form.motoristaId ?? ""} onChange={(e) => set({ motoristaId: e.target.value })}>
              <option value="">Nenhum</option>
              {existingUsers
                .filter((u) => u.tipo === "motorista")
                .map((u) => (
                  <option key={u.uid || u.id} value={u.uid || u.id}>
                    {u.nome} {u.email ? `· ${u.email}` : ""}
                  </option>
                ))}
            </select>
            <span className="help">Liga o cobrador à tripulação e, por consequência, à viatura do motorista.</span>
          </div>
        )}
      </div>

      <Alert kind="warn">
        A sessão do gestor não é afetada: a conta é criada numa instância Firebase isolada e destruída logo a seguir.
      </Alert>
    </Modal>
  );
}

/* ------------------------------------------------------ Editar utilizador */

function EditUserModal({
  user,
  drivers,
  onClose,
  onSaved,
}: {
  user: AdminUser;
  drivers: AdminUser[];
  onClose: () => void;
  onSaved: (sincronizados: number) => void;
}) {
  const admin = useAdminUser();
  const [nome, setNome] = useState(user.nome ?? "");
  const [telefone, setTelefone] = useState(user.telefone ?? "");
  const [tipo, setTipo] = useState<UserRole>((user.tipo as UserRole) ?? "passageiro");
  const [status, setStatus] = useState<NonNullable<AdminUser["status"]>>(user.status ?? "ativo");
  const [motoristaId, setMotoristaId] = useState(user.motoristaId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSelf = user.uid === admin.uid || user.id === admin.uid;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateUser(userId(user), {
        nome: nome.trim(),
        telefone: telefone.trim(),
        tipo,
        status,
        motoristaId: tipo === "cobrador" ? motoristaId || undefined : undefined,
        motoristaNome:
          tipo === "cobrador" && motoristaId
            ? drivers.find((d) => (d.uid || d.id) === motoristaId)?.nome ?? null
            : null,
      });
      // O nome de um utilizador está copiado nas viaturas e escalas onde ele
      // aparece. Sem esta propagação, mudá-lo aqui deixava-o certo no perfil e
      // errado em todos os outros ecrãs.
      let sincronizados = 0;
      if (nome.trim() && nome.trim() !== (user.nome ?? "")) {
        const { total } = await propagateLabelChange("users", userId(user), nome.trim());
        sincronizados = total;
      }

      await recordAudit(admin.uid, admin.nome, "atualizou utilizador", {
        alvo: userId(user),
        nome: nome.trim(),
        tipo,
        status,
        registosSincronizados: sincronizados || undefined,
      });
      onSaved(sincronizados);
    } catch (err: any) {
      setError(err?.message || "Não foi possível gravar.");
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Editar ${user.nome}`}
      subtitle={user.email ?? user.uid}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button className="btn" onClick={save} disabled={busy}>
            {busy ? "A gravar…" : "Gravar alterações"}
          </button>
        </>
      }
    >
      {error && <Alert kind="error">{error}</Alert>}

      {isSelf && (
        <Alert kind="warn">
          Estás a editar a tua própria conta. Se mudares o perfil para algo diferente de <strong>gestor</strong>,
          perdes o acesso a este painel imediatamente.
        </Alert>
      )}

      <div className="form-grid">
        <div className="field">
          <label>Nome</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="field">
          <label>Telefone</label>
          <input value={telefone} onChange={(e) => setTelefone(e.target.value)} />
        </div>
        <div className="field">
          <label>Perfil</label>
          <select value={tipo} onChange={(e) => setTipo(e.target.value as UserRole)}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Estado</label>
          <select value={status} onChange={(e) => setStatus(e.target.value as NonNullable<AdminUser["status"]>)}>
            <option value="ativo">Ativo</option>
            <option value="pendente_aprovacao">Pendente de aprovação</option>
            <option value="inativo">Inativo (sem acesso)</option>
          </select>
        </div>

        {tipo === "cobrador" && (
          <div className="field full">
            <label>Motorista associado</label>
            <select value={motoristaId} onChange={(e) => setMotoristaId(e.target.value)}>
              <option value="">Nenhum</option>
              {drivers.map((d) => (
                <option key={d.uid || d.id} value={d.uid || d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="field">
        <label>E-mail</label>
        <input value={user.email ?? ""} disabled />
        <span className="help">
          O e-mail pertence ao Firebase Authentication e só pode ser alterado na consola do Firebase.
        </span>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------ Detalhe do perfil */

function UserDetailModal({
  user,
  onClose,
  onDelete,
}: {
  user: AdminUser;
  onClose: () => void;
  onDelete: () => void;
}) {
  return (
    <Modal
      title={user.nome ?? "Utilizador"}
      subtitle={user.email ?? undefined}
      onClose={onClose}
      size="wide"
      footer={
        <>
          <button className="btn danger" onClick={onDelete}>
            Eliminar perfil
          </button>
          <button className="btn secondary" onClick={onClose}>
            Fechar
          </button>
        </>
      }
    >
      <dl className="kv">
        <dt>UID</dt>
        <dd className="mono">{user.uid || user.id}</dd>
        <dt>Perfil</dt>
        <dd>
          <Badge value={user.tipo} />
        </dd>
        <dt>Estado</dt>
        <dd>
          <Badge value={user.status ?? "ativo"} />
        </dd>
        <dt>Telefone</dt>
        <dd>{user.telefone || <span className="muted small">sem registo</span>}</dd>
        <dt>Viatura associada</dt>
        <dd>
          <RefName collection="vehicles" id={user.veiculoId} labelField="matricula" />
        </dd>
        <dt>Motorista associado</dt>
        <dd>
          <RefName collection="users" id={user.motoristaId} fallback={user.motoristaNome} />
        </dd>
        <dt>Registado em</dt>
        <dd>{formatDateTime(user.createdAt)}</dd>
        <dt>Última atualização</dt>
        <dd>{formatDateTime(user.updatedAt)}</dd>
        <dt>Token de notificações</dt>
        <dd className="mono">
          {user.fcmToken ? `${String(user.fcmToken).slice(0, 28)}…` : <span className="muted small">sem registo</span>}
        </dd>
        {user.motivoDesativacao && (
          <>
            <dt>Motivo do bloqueio</dt>
            <dd>{user.motivoDesativacao}</dd>
          </>
        )}
      </dl>

      {user.veiculoPendente && (
        <>
          <h3 style={{ margin: "20px 0 8px" }}>Viatura submetida no registo</h3>
          <Alert kind="warn">
            Esta viatura ainda não existe na frota. É criada automaticamente quando a conta for aprovada em{" "}
            <strong>Aprovações</strong>.
          </Alert>
          <dl className="kv">
            <dt>Modelo</dt>
            <dd>{user.veiculoPendente.modelo}</dd>
            <dt>Matrícula</dt>
            <dd>{user.veiculoPendente.matricula}</dd>
            <dt>Capacidade</dt>
            <dd>{user.veiculoPendente.capacidade} lugares</dd>
          </dl>
        </>
      )}
    </Modal>
  );
}
