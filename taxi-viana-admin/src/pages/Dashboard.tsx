import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useCollection } from "../lib/store";
import { toDate } from "../lib/db";
import { businessDate, formatKzs, formatRelative } from "../lib/format";
import { Alert, Badge, EmptyState, StatCard } from "../components/ui";
import { Icon, type IconName } from "../components/Icon";
import { RefName } from "../components/RefName";
import type { DocRecord } from "../lib/types";

/** Estados que contam como viagem ainda a decorrer, nas duas convenções. */
const ATIVAS = [
  "driver_on_the_way",
  "arrived",
  "passenger_onboard",
  "started",
  "in_progress",
  "DRIVER_ON_THE_WAY",
  "ARRIVED",
  "PASSENGER_ONBOARD",
  "TRIP_STARTED",
  "TRIP_IN_PROGRESS",
  "ACCEPTED",
];

const CONCLUIDAS = ["completed", "concluida", "TRIP_COMPLETED"];

function isToday(value: any): boolean {
  const d = toDate(value);
  return Boolean(d && businessDate(d) === businessDate());
}

/**
 * PAINEL PRINCIPAL
 * ================
 *
 * Vista de abertura: o que está a acontecer hoje e o que exige ação. Todos os
 * números vêm de subscrições em tempo real, por isso atualizam-se sozinhos à
 * medida que a operação decorre.
 */
export function Dashboard() {
  const users = useCollection("users");
  const trips = useCollection("trips");
  const requests = useCollection("trip_requests");
  const vehicles = useCollection("vehicles");
  const emergencies = useCollection("emergencies");
  const ocorrencias = useCollection("ocorrencias");
  const payments = useCollection("payments");

  const hoje = useMemo(() => {
    const viagensHoje = trips.rows.filter((t) => isToday(t.createdAt));
    const pagamentosHoje = payments.rows.filter((p) => isToday(p.createdAt));

    return {
      viagensHoje,
      concluidasHoje: viagensHoje.filter((t) => CONCLUIDAS.includes(String(t.status))).length,
      canceladasHoje: viagensHoje.filter((t) => String(t.status).toLowerCase().includes("cancel")).length,
      receitaHoje: pagamentosHoje
        .filter((p) => p.status === "pago" || p.status === undefined)
        .reduce((sum, p) => sum + (Number(p.valorKzs) || 0), 0),
    };
  }, [trips.rows, payments.rows]);

  const viagensAtivas = trips.rows.filter((t) => ATIVAS.includes(String(t.status)));
  const chamadasEmEspera = requests.rows.filter((r) => String(r.status).toLowerCase() === "waiting");
  const pendentes = users.rows.filter((u) => u.status === "pendente_aprovacao");
  const sosAtivos = emergencies.rows.filter((e) => !["resolvido", "falso_alarme"].includes(String(e.status)));
  const ocorrenciasAbertas = ocorrencias.rows.filter((o) => o.status !== "resolvido");
  const tripulacaoAtiva = users.rows.filter(
    (u) => (u.tipo === "motorista" || u.tipo === "cobrador") && (u.status ?? "ativo") === "ativo"
  );

  const erros = [users, trips, requests, vehicles, emergencies, ocorrencias, payments]
    .map((c) => c.error)
    .filter(Boolean);

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">
            <Icon name="dashboard" size={21} className="page-icon" />
            Painel de administração
          </h1>
          <p>
            Operação de {new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" })} ·
            dados em tempo real.
          </p>
        </div>
      </div>

      {erros.length > 0 && <Alert kind="error">{erros[0]}</Alert>}

      {sosAtivos.length > 0 && (
        <Alert kind="error">
          <span className="alert-row">
            <Icon name="siren" size={17} />
            <span className="grow">
              <strong>{sosAtivos.length} alerta(s) SOS por resolver.</strong>
            </span>
            <Link to="/dados/emergencias" className="link-icon">
              Abrir emergências
              <Icon name="chevron-right" size={14} />
            </Link>
          </span>
        </Alert>
      )}

      {pendentes.length > 0 && (
        <Alert kind="warn">
          <span className="alert-row">
            <Icon name="hourglass" size={17} />
            <span className="grow">
              <strong>{pendentes.length} conta(s) à espera de aprovação.</strong>
            </span>
            <Link to="/aprovacoes" className="link-icon">
              Validar agora
              <Icon name="chevron-right" size={14} />
            </Link>
          </span>
        </Alert>
      )}

      <div className="grid grid-kpi">
        <StatCard
          label="Viagens hoje"
          value={hoje.viagensHoje.length}
          hint={`${hoje.concluidasHoje} concluídas · ${hoje.canceladasHoje} canceladas`}
          icon="compass"
          tone="accent"
        />
        <StatCard label="Receita de hoje" value={formatKzs(hoje.receitaHoje)} hint="Pagamentos registados" icon="money" tone="success" />
        <StatCard label="Viagens a decorrer" value={viagensAtivas.length} icon="traffic" />
        <StatCard
          label="Chamadas em espera"
          value={chamadasEmEspera.length}
          icon="phone"
          tone={chamadasEmEspera.length > 3 ? "warning" : undefined}
        />
        <StatCard label="Tripulação ativa" value={tripulacaoAtiva.length} hint="Motoristas e cobradores" icon="hard-hat" />
        <StatCard
          label="Viaturas na frota"
          value={vehicles.rows.length}
          hint={`${vehicles.rows.filter((v) => v.status === "ativo").length} ativas`}
          icon="van"
        />
        <StatCard
          label="Ocorrências abertas"
          value={ocorrenciasAbertas.length}
          icon="alert-triangle"
          tone={ocorrenciasAbertas.length ? "warning" : undefined}
        />
        <StatCard
          label="Alertas SOS"
          value={sosAtivos.length}
          icon="siren"
          tone={sosAtivos.length ? "danger" : undefined}
        />
      </div>

      <div className="grid grid-2" style={{ marginTop: 18 }}>
        <RecentPanel
          title="Chamadas em espera"
          icon="phone"
          link="/dados/chamadas"
          rows={chamadasEmEspera.slice(0, 6)}
          loading={requests.loading}
          empty="Nenhuma chamada à espera de motorista."
          render={(r) => (
            <>
              <div>
                <strong>
                  <RefName collection="users" id={r.passengerId} fallback={r.passengerNome} placeholder="Passageiro" />
                </strong>
                <div className="small muted">
                  {r.originStopName || "?"} → {r.destinationStopName || "?"}
                </div>
              </div>
              <div style={{ marginLeft: "auto", textAlign: "right" }}>
                <div className="small">{formatKzs(r.estimatedCost)}</div>
                <div className="small muted">{formatRelative(r.createdAt)}</div>
              </div>
            </>
          )}
        />

        <RecentPanel
          title="Viagens a decorrer"
          icon="traffic"
          link="/dados/viagens"
          rows={viagensAtivas.slice(0, 6)}
          loading={trips.loading}
          empty="Nenhuma viagem em curso neste momento."
          render={(t) => (
            <>
              <div>
                <strong>
                  <RefName collection="users" id={t.driverId} fallback={t.driverNome} placeholder="Motorista" />
                </strong>
                <div className="small muted">
                  <RefName collection="vehicles" id={t.vehicleId} fallback={t.vehicleMatricula} labelField="matricula" placeholder="sem viatura" />{" · "}
                  <RefName collection="users" id={t.passengerId} fallback={t.passengerNome} placeholder="passageiro" />
                </div>
              </div>
              <div style={{ marginLeft: "auto" }}>
                <Badge value={t.status} />
              </div>
            </>
          )}
        />

        <RecentPanel
          title="Últimas ocorrências"
          icon="alert-triangle"
          link="/dados/ocorrencias"
          rows={ocorrenciasAbertas.slice(0, 6)}
          loading={ocorrencias.loading}
          empty="Sem ocorrências por resolver."
          render={(o) => (
            <>
              <div>
                <strong>{o.descricao || "Ocorrência"}</strong>
                <div className="small muted">
                  {o.localizacao || "sem local"} · {formatRelative(o.createdAt)}
                </div>
              </div>
              <div style={{ marginLeft: "auto" }}>
                <Badge value={o.tipo} />
              </div>
            </>
          )}
        />

        <RecentPanel
          title="Contas por aprovar"
          icon="hourglass"
          link="/aprovacoes"
          rows={pendentes.slice(0, 6)}
          loading={users.loading}
          empty="Todas as contas foram decididas."
          render={(u) => (
            <>
              <div>
                <strong>{u.nome}</strong>
                <div className="small muted">{u.email}</div>
              </div>
              <div style={{ marginLeft: "auto" }}>
                <Badge value={u.tipo} />
              </div>
            </>
          )}
        />
      </div>
    </>
  );
}

function RecentPanel({
  title,
  icon,
  link,
  rows,
  loading,
  empty,
  render,
}: {
  title: string;
  icon: IconName;
  link: string;
  rows: DocRecord[];
  loading: boolean;
  empty: string;
  render: (row: DocRecord) => React.ReactNode;
}) {
  return (
    <div className="card">
      <div className="card-head">
        <h2 className="grow card-title">
          <Icon name={icon} size={16} />
          {title}
        </h2>
        <Link to={link} className="small link-icon">
          Ver todos
          <Icon name="chevron-right" size={13} />
        </Link>
      </div>
      <div className="card-body">
        {loading ? (
          <div className="spinner" />
        ) : !rows.length ? (
          <EmptyState icon="sparkles" title={empty} />
        ) : (
          <div className="live-list">
            {rows.map((row) => (
              <div className="live-item" key={row.id}>
                {render(row)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
