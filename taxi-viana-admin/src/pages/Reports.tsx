import { useMemo, useState } from "react";
import { useCollection } from "../lib/store";
import { toDate } from "../lib/db";
import { downloadCsv, formatKzs } from "../lib/format";
import { Alert, EmptyState, StatCard } from "../components/ui";
import { Icon, FileIcon } from "../components/Icon";
import type { DocRecord } from "../lib/types";

type Period = "hoje" | "7d" | "30d" | "tudo";

const PERIODS: { value: Period; label: string; days: number | null }[] = [
  { value: "hoje", label: "Hoje", days: 0 },
  { value: "7d", label: "Últimos 7 dias", days: 7 },
  { value: "30d", label: "Últimos 30 dias", days: 30 },
  { value: "tudo", label: "Todo o histórico", days: null },
];

function startOf(period: Period): Date | null {
  const cfg = PERIODS.find((p) => p.value === period);
  if (!cfg || cfg.days === null) return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (cfg.days > 0) d.setDate(d.getDate() - cfg.days);
  return d;
}

function inPeriod(row: DocRecord, from: Date | null, field = "createdAt"): boolean {
  if (!from) return true;
  const d = toDate(row[field]);
  return Boolean(d && d >= from);
}

/**
 * RELATÓRIOS
 * ==========
 *
 * Agregações feitas no cliente sobre as coleções já subscritas. É deliberado:
 * agregar no Firestore exigiria funções na nuvem ou índices dedicados, e o
 * volume deste sistema (uma frota municipal) cabe folgadamente em memória.
 */
export function Reports() {
  const [period, setPeriod] = useState<Period>("30d");
  const from = useMemo(() => startOf(period), [period]);

  const trips = useCollection("trips");
  const payments = useCollection("payments");
  const users = useCollection("users");
  const ocorrencias = useCollection("ocorrencias");
  const expenses = useCollection("cashbox_expenses");

  const viagens = useMemo(() => trips.rows.filter((t) => inPeriod(t, from)), [trips.rows, from]);
  const pagamentos = useMemo(() => payments.rows.filter((p) => inPeriod(p, from)), [payments.rows, from]);
  const incidentes = useMemo(() => ocorrencias.rows.filter((o) => inPeriod(o, from)), [ocorrencias.rows, from]);
  const despesas = useMemo(() => expenses.rows.filter((e) => inPeriod(e, from)), [expenses.rows, from]);

  const receita = pagamentos
    .filter((p) => p.status !== "reembolsado")
    .reduce((s, p) => s + (Number(p.valorKzs) || 0), 0);
  const custos = despesas.reduce((s, e) => s + (Number(e.valorKzs) || 0), 0);
  const concluidas = viagens.filter((t) => ["completed", "concluida", "TRIP_COMPLETED"].includes(String(t.status)));
  const canceladas = viagens.filter((t) => String(t.status).toLowerCase().includes("cancel"));

  /** Ranking de motoristas por viagens concluídas e receita gerada. */
  const porMotorista = useMemo(() => {
    const map = new Map<string, { nome: string; viagens: number; receita: number }>();
    concluidas.forEach((t) => {
      const key = String(t.driverId || t.driverNome || "desconhecido");
      const entry = map.get(key) ?? { nome: String(t.driverNome || key), viagens: 0, receita: 0 };
      entry.viagens += 1;
      entry.receita += Number(t.tarifaKzs) || 0;
      map.set(key, entry);
    });
    return Array.from(map.entries())
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.viagens - a.viagens);
  }, [concluidas]);

  /** Ligações mais procuradas, para dimensionar a oferta. */
  const porRota = useMemo(() => {
    const map = new Map<string, { rota: string; viagens: number; receita: number }>();
    viagens.forEach((t) => {
      const rota = `${t.originStopName || "?"} → ${t.destinationStopName || "?"}`;
      const entry = map.get(rota) ?? { rota, viagens: 0, receita: 0 };
      entry.viagens += 1;
      entry.receita += Number(t.tarifaKzs) || 0;
      map.set(rota, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.viagens - a.viagens).slice(0, 12);
  }, [viagens]);

  const porMetodo = useMemo(() => {
    const map = new Map<string, { metodo: string; total: number; contagem: number }>();
    pagamentos.forEach((p) => {
      const metodo = String(p.metodo || "dinheiro");
      const entry = map.get(metodo) ?? { metodo, total: 0, contagem: 0 };
      entry.total += Number(p.valorKzs) || 0;
      entry.contagem += 1;
      map.set(metodo, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [pagamentos]);

  const erro = trips.error || payments.error;

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">
            <Icon name="chart" size={21} className="page-icon" />
            Relatórios
          </h1>
          <p>Desempenho da operação, receita e incidentes por período.</p>
        </div>
        <div className="btn-row">
          <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} style={{ width: 190 }}>
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            className="btn secondary"
            onClick={() =>
              downloadCsv("relatorio_motoristas", porMotorista, [
                { key: "nome", label: "Motorista" },
                { key: "viagens", label: "Viagens" },
                { key: "receita", label: "Receita (Kz)" },
              ])
            }
            disabled={!porMotorista.length}
            title="Exportar para folha de cálculo"
          >
            <FileIcon kind="csv" />
            Exportar desempenho
          </button>
        </div>
      </div>

      {erro && <Alert kind="error">{erro}</Alert>}

      <div className="grid grid-kpi">
        <StatCard label="Viagens no período" value={viagens.length} icon="compass" tone="accent" />
        <StatCard
          label="Concluídas"
          value={concluidas.length}
          hint={viagens.length ? `${Math.round((concluidas.length / viagens.length) * 100)}% do total` : undefined}
          icon="check-circle"
          tone="success"
        />
        <StatCard
          label="Canceladas"
          value={canceladas.length}
          hint={viagens.length ? `${Math.round((canceladas.length / viagens.length) * 100)}% do total` : undefined}
          icon="x-circle"
          tone={canceladas.length ? "warning" : undefined}
        />
        <StatCard label="Receita" value={formatKzs(receita)} hint={`${pagamentos.length} pagamentos`} icon="money" tone="success" />
        <StatCard label="Despesas" value={formatKzs(custos)} hint={`${despesas.length} lançamentos`} icon="trending-down" />
        <StatCard label="Resultado" value={formatKzs(receita - custos)} icon="scale" tone={receita - custos >= 0 ? "success" : "danger"} />
        <StatCard label="Incidentes" value={incidentes.length} icon="alert-triangle" tone={incidentes.length ? "warning" : undefined} />
        <StatCard
          label="Novos utilizadores"
          value={users.rows.filter((u) => inPeriod(u, from)).length}
          icon="users"
        />
      </div>

      <div className="grid grid-2" style={{ marginTop: 18 }}>
        <div className="card">
          <div className="card-head">
            <h2 className="grow card-title">
            <Icon name="trophy" size={16} />
            Desempenho por motorista
          </h2>
          </div>
          <div className="table-wrap">
            {porMotorista.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Motorista</th>
                    <th style={{ width: 100 }}>Viagens</th>
                    <th style={{ width: 140 }}>Receita</th>
                  </tr>
                </thead>
                <tbody>
                  {porMotorista.slice(0, 15).map((d) => (
                    <tr key={d.id}>
                      <td>{d.nome}</td>
                      <td>{d.viagens}</td>
                      <td>{formatKzs(d.receita)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState icon="dashboard" title="Sem viagens concluídas no período" />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2 className="grow card-title">
            <Icon name="route" size={16} />
            Ligações mais procuradas
          </h2>
          </div>
          <div className="table-wrap">
            {porRota.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Ligação</th>
                    <th style={{ width: 100 }}>Viagens</th>
                    <th style={{ width: 140 }}>Receita</th>
                  </tr>
                </thead>
                <tbody>
                  {porRota.map((r) => (
                    <tr key={r.rota}>
                      <td>{r.rota}</td>
                      <td>{r.viagens}</td>
                      <td>{formatKzs(r.receita)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState icon="route" title="Sem viagens no período" />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2 className="grow card-title">
            <Icon name="card" size={16} />
            Receita por método de pagamento
          </h2>
          </div>
          <div className="table-wrap">
            {porMetodo.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Método</th>
                    <th style={{ width: 110 }}>Operações</th>
                    <th style={{ width: 140 }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {porMetodo.map((m) => (
                    <tr key={m.metodo}>
                      <td style={{ textTransform: "capitalize" }}>{m.metodo}</td>
                      <td>{m.contagem}</td>
                      <td>{formatKzs(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState icon="card" title="Sem pagamentos no período" />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2 className="grow card-title">
            <Icon name="users" size={16} />
            Composição da base de utilizadores
          </h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Perfil</th>
                  <th style={{ width: 100 }}>Ativos</th>
                  <th style={{ width: 100 }}>Pendentes</th>
                  <th style={{ width: 100 }}>Inativos</th>
                </tr>
              </thead>
              <tbody>
                {["motorista", "cobrador", "passageiro", "gestor"].map((tipo) => {
                  const doTipo = users.rows.filter((u) => u.tipo === tipo);
                  return (
                    <tr key={tipo}>
                      <td style={{ textTransform: "capitalize" }}>{tipo}</td>
                      <td>{doTipo.filter((u) => (u.status ?? "ativo") === "ativo").length}</td>
                      <td>{doTipo.filter((u) => u.status === "pendente_aprovacao").length}</td>
                      <td>{doTipo.filter((u) => u.status === "inativo").length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
