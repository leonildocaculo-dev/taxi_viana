import { useMemo, useState } from "react";
import { useAdminUser } from "../lib/auth";
import { recordAudit } from "../lib/db";
import { useCollection } from "../lib/store";
import {
  approveUser,
  encontrarViaturaPorMatricula,
  rejectUser,
  resolverMotoristaDeCobrador,
  userId,
  type ApprovalOverrides,
} from "../lib/users.service";
import { formatDateTime } from "../lib/format";
import {
  Alert,
  Badge,
  ConfirmDialog,
  EmptyState,
  Loading,
  Modal,
  StatCard,
  useToast,
  type ConfirmOptions,
} from "../components/ui";
import { Icon } from "../components/Icon";
import type { AdminUser, DocRecord } from "../lib/types";

/**
 * VALIDAÇÃO DE CONTAS
 * ===================
 *
 * Quem se regista na app como motorista ou cobrador fica com
 * `status: "pendente_aprovacao"` e não consegue entrar até um gestor decidir —
 * regra que vive nas `firestore.rules`, não apenas na aplicação.
 *
 * Aprovar não é mudar um campo: é montar a tripulação. Um motorista sem viatura
 * ligada não abre turno; um cobrador sem motorista não vê viagem nenhuma. Por
 * isso a aprovação passa por um diálogo onde o gestor confirma — e pode corrigir
 * — o que o candidato submeteu, antes de a decisão ser aplicada.
 */
export function Approvals() {
  const admin = useAdminUser();
  const toast = useToast();
  const { rows, loading, error } = useCollection("users");
  const { rows: frota } = useCollection("vehicles");

  const [aprovando, setAprovando] = useState<AdminUser | null>(null);
  const [confirm, setConfirm] = useState<{ options: ConfirmOptions; run: (reason?: string) => Promise<void> } | null>(
    null
  );

  const users = rows as AdminUser[];
  const pendentes = useMemo(() => users.filter((u) => u.status === "pendente_aprovacao"), [users]);

  function askReject(user: AdminUser) {
    setConfirm({
      options: {
        title: `Recusar ${user.nome}`,
        message:
          "A conta fica marcada como inativa e o utilizador não consegue entrar. O registo é mantido para auditoria.",
        confirmLabel: "Recusar registo",
        danger: true,
        askReason: true,
      },
      run: async (reason) => {
        await rejectUser(user, reason);
        await recordAudit(admin.uid, admin.nome, "recusou conta", {
          alvo: userId(user),
          nome: user.nome,
          motivo: reason,
        });
        toast.success(`Registo de ${user.nome} recusado.`);
      },
    });
  }

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">
            <Icon name="check-circle" size={21} className="page-icon" />
            Aprovações
          </h1>
          <p>Contas registadas na aplicação à espera de validação.</p>
        </div>
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      <div className="grid grid-kpi" style={{ marginBottom: 18 }}>
        <StatCard
          label="À espera de decisão"
          value={pendentes.length}
          icon="hourglass"
          tone={pendentes.length ? "warning" : "success"}
          hint={pendentes.length ? "Requer ação" : "Nada pendente"}
        />
        <StatCard
          label="Motoristas pendentes"
          value={pendentes.filter((u) => u.tipo === "motorista").length}
          icon="van"
        />
        <StatCard
          label="Cobradores pendentes"
          value={pendentes.filter((u) => u.tipo === "cobrador").length}
          icon="ticket"
        />
        <StatCard
          label="Passageiros pendentes"
          value={pendentes.filter((u) => u.tipo === "passageiro").length}
          icon="person-standing"
        />
      </div>

      {loading && !users.length ? (
        <Loading label="A procurar contas pendentes…" />
      ) : !pendentes.length ? (
        <div className="card">
          <EmptyState
            icon="sparkles"
            title="Nada por aprovar"
            hint="Todas as contas registadas já foram decididas."
          />
        </div>
      ) : (
        <div className="grid grid-2">
          {pendentes.map((user) => (
            <PendingCard
              key={userId(user)}
              user={user}
              users={users}
              frota={frota}
              onApprove={() => setAprovando(user)}
              onReject={() => askReject(user)}
            />
          ))}
        </div>
      )}

      {aprovando && (
        <ApprovalDialog
          user={aprovando}
          users={users}
          frota={frota}
          onClose={() => setAprovando(null)}
          onApproved={(avisos) => {
            setAprovando(null);
            if (avisos.length) {
              toast.info(avisos[0]);
            } else {
              toast.success("Conta aprovada. O utilizador já consegue entrar na aplicação.");
            }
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

/* ------------------------------------------------------- Cartão pendente */

function PendingCard({
  user,
  users,
  frota,
  onApprove,
  onReject,
}: {
  user: AdminUser;
  users: AdminUser[];
  frota: DocRecord[];
  onApprove: () => void;
  onReject: () => void;
}) {
  const motorista = user.tipo === "cobrador" ? resolverMotoristaDeCobrador(user, users) : null;
  const viaturaExistente = user.veiculoPendente
    ? encontrarViaturaPorMatricula(user.veiculoPendente.matricula, frota)
    : null;

  return (
    <div className="card">
      <div className="card-head">
        <div className="grow">
          <h2>{user.nome}</h2>
          <div className="small muted">{user.email}</div>
        </div>
        <Badge value={user.tipo} />
      </div>

      <div className="card-body">
        <dl className="kv" style={{ gridTemplateColumns: "140px 1fr" }}>
          <dt>Telefone</dt>
          <dd>{user.telefone || <span className="muted small">sem registo</span>}</dd>
          <dt>Registado em</dt>
          <dd>{formatDateTime(user.createdAt) || <span className="muted small">sem registo</span>}</dd>
        </dl>

        {user.tipo === "motorista" && (
          <div style={{ marginTop: 14 }}>
            {user.veiculoPendente ? (
              <Alert kind={viaturaExistente ? "warn" : "info"}>
                Submeteu a viatura <strong>{user.veiculoPendente.matricula}</strong> —{" "}
                {user.veiculoPendente.modelo}, {user.veiculoPendente.capacidade} lugares.
                {viaturaExistente
                  ? " Esta matrícula já existe na frota: ao aprovar, a conta é ligada à viatura existente em vez de criar um duplicado."
                  : " Ao aprovar, é criada na frota e ligada a este motorista."}
              </Alert>
            ) : (
              <Alert kind="warn">
                Não submeteu viatura no registo. Podes indicar uma no diálogo de aprovação.
              </Alert>
            )}
          </div>
        )}

        {user.tipo === "cobrador" && (
          <div style={{ marginTop: 14 }}>
            {motorista ? (
              <Alert kind="info">
                Indicou o motorista <strong>{motorista.nome}</strong>
                {motorista.veiculoId
                  ? ". Ao aprovar, fica ligado à viatura deste motorista."
                  : " — que ainda não tem viatura atribuída."}
              </Alert>
            ) : user.motoristaPendente?.contacto ? (
              <Alert kind="warn">
                Indicou o contacto <strong>{user.motoristaPendente.contacto}</strong>, mas nenhum
                motorista registado corresponde. Escolhe o motorista certo no diálogo de aprovação.
              </Alert>
            ) : (
              <Alert kind="warn">
                Não indicou motorista. Escolhe um no diálogo de aprovação para o cobrador conseguir
                ver as viagens da tripulação.
              </Alert>
            )}
          </div>
        )}

        <div className="btn-row" style={{ marginTop: 16 }}>
          <button className="btn success" onClick={onApprove}>
            <Icon name="check" size={16} />
            Rever e aprovar
          </button>
          <button className="btn danger" onClick={onReject}>
            <Icon name="x" size={16} />
            Recusar
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------- Diálogo de aprovação */

/**
 * Onde a decisão é tomada.
 *
 * O que o candidato submeteu chega aqui como PROPOSTA, não como facto: a
 * matrícula pode vir com um erro de escrita, o contacto do motorista pode não
 * corresponder a ninguém. O gestor confirma ou corrige, e só então a aprovação é
 * aplicada — com verificação no servidor.
 */
function ApprovalDialog({
  user,
  users,
  frota,
  onClose,
  onApproved,
}: {
  user: AdminUser;
  users: AdminUser[];
  frota: DocRecord[];
  onClose: () => void;
  onApproved: (avisos: string[]) => void;
}) {
  const admin = useAdminUser();
  const toast = useToast();

  const motoristas = useMemo(() => users.filter((u) => u.tipo === "motorista"), [users]);
  const sugerido = useMemo(
    () => (user.tipo === "cobrador" ? resolverMotoristaDeCobrador(user, users) : null),
    [user, users]
  );

  const [modelo, setModelo] = useState(user.veiculoPendente?.modelo ?? "");
  const [matricula, setMatricula] = useState(user.veiculoPendente?.matricula ?? "");
  const [capacidade, setCapacidade] = useState(String(user.veiculoPendente?.capacidade ?? 15));
  const [veiculoExistenteId, setVeiculoExistenteId] = useState("");
  const [motoristaId, setMotoristaId] = useState(sugerido ? userId(sugerido) : "");
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const jaExiste = matricula ? encontrarViaturaPorMatricula(matricula, frota) : null;

  async function aprovar() {
    setBusy(true);
    setErro(null);

    try {
      const overrides: ApprovalOverrides = {};

      if (user.tipo === "motorista") {
        if (veiculoExistenteId) {
          overrides.veiculoExistenteId = veiculoExistenteId;
        } else if (matricula.trim()) {
          overrides.veiculo = {
            modelo: modelo.trim(),
            matricula: matricula.trim().toUpperCase(),
            capacidade: Number(capacidade) || 15,
          };
        }
      }

      if (user.tipo === "cobrador" && motoristaId) {
        overrides.motoristaId = motoristaId;
      }

      const { veiculoId, avisos } = await approveUser(user, users, frota, overrides);

      await recordAudit(admin.uid, admin.nome, "aprovou conta", {
        alvo: userId(user),
        nome: user.nome,
        tipo: user.tipo,
        veiculoLigado: veiculoId,
        motoristaLigado: overrides.motoristaId,
        pendencias: avisos.length || undefined,
      });

      onApproved(avisos);
    } catch (err: any) {
      const mensagem = err?.message || "Não foi possível aprovar a conta.";
      setErro(mensagem);
      toast.error(mensagem);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Aprovar ${user.nome}`}
      subtitle={`${user.email} · perfil de ${user.tipo}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button className="btn success" onClick={aprovar} disabled={busy}>
            {busy ? "A aprovar…" : "Confirmar aprovação"}
          </button>
        </>
      }
    >
      {erro && <Alert kind="error">{erro}</Alert>}

      {user.tipo === "motorista" && (
        <>
          <h3 style={{ marginBottom: 10 }}>Viatura do motorista</h3>

          {frota.length > 0 && (
            <div className="field">
              <label>Usar uma viatura já registada</label>
              <select value={veiculoExistenteId} onChange={(e) => setVeiculoExistenteId(e.target.value)}>
                <option value="">Registar a viatura submetida</option>
                {frota.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.matricula} · {v.modelo}
                  </option>
                ))}
              </select>
              <span className="help">
                Escolhe aqui apenas se a viatura dele já está na frota com a matrícula escrita de
                outra forma.
              </span>
            </div>
          )}

          {!veiculoExistenteId && (
            <>
              <div className="form-grid">
                <div className="field">
                  <label>Matrícula</label>
                  <input
                    value={matricula}
                    onChange={(e) => setMatricula(e.target.value)}
                    placeholder="LD-00-00-AA"
                  />
                </div>
                <div className="field">
                  <label>Capacidade (lugares)</label>
                  <input
                    type="number"
                    value={capacidade}
                    onChange={(e) => setCapacidade(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label>Modelo</label>
                  <input
                    value={modelo}
                    onChange={(e) => setModelo(e.target.value)}
                    placeholder="Toyota Hiace"
                  />
                </div>
              </div>

              {jaExiste && (
                <Alert kind="warn">
                  A matrícula <strong>{matricula}</strong> já existe na frota ({jaExiste.modelo}). A
                  conta será ligada a essa viatura, sem criar um duplicado.
                </Alert>
              )}

              {!matricula.trim() && (
                <Alert kind="warn">
                  Sem matrícula não é criada viatura nenhuma. A conta fica aprovada, mas o motorista
                  não consegue abrir turno até lhe associares uma.
                </Alert>
              )}
            </>
          )}
        </>
      )}

      {user.tipo === "cobrador" && (
        <>
          <h3 style={{ marginBottom: 10 }}>Tripulação do cobrador</h3>

          {user.motoristaPendente?.contacto && (
            <Alert kind={sugerido ? "info" : "warn"}>
              Indicou o contacto <strong>{user.motoristaPendente.contacto}</strong>
              {sugerido
                ? ` — corresponde a ${sugerido.nome}.`
                : " — nenhum motorista registado corresponde. Escolhe manualmente."}
            </Alert>
          )}

          <div className="field">
            <label>Motorista associado</label>
            <select value={motoristaId} onChange={(e) => setMotoristaId(e.target.value)}>
              <option value="">Nenhum</option>
              {motoristas.map((m) => (
                <option key={userId(m)} value={userId(m)}>
                  {m.nome}
                  {m.email ? ` · ${m.email}` : ""}
                  {m.veiculoId ? "" : " (sem viatura)"}
                </option>
              ))}
            </select>
            <span className="help">
              O cobrador passa a ver as viagens da viatura deste motorista. Sem esta ligação, a app
              dele fica vazia.
            </span>
          </div>

          {!motoristaId && (
            <Alert kind="warn">
              Podes aprovar sem escolher motorista, mas o cobrador não verá viagens até a tripulação
              ser associada em Viaturas.
            </Alert>
          )}
        </>
      )}

      {user.tipo === "passageiro" && (
        <Alert kind="info">
          Contas de passageiro não precisam de configuração adicional. Ao confirmar, a conta fica
          ativa.
        </Alert>
      )}

      <Alert kind="info">
        Ao confirmar, o painel grava o estado <strong>ativo</strong> e volta a ler o documento do
        servidor para garantir que a alteração ficou mesmo registada.
      </Alert>
    </Modal>
  );
}
