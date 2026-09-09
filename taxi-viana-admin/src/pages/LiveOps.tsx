import { useMemo, useState } from "react";
import { useCollection } from "../lib/store";
import { toDate } from "../lib/db";
import { formatKzs, formatRelative } from "../lib/format";
import { Alert, Badge, EmptyState, StatCard } from "../components/ui";
import { Icon } from "../components/Icon";
import { RefName } from "../components/RefName";
import type { DocRecord } from "../lib/types";

/** Sinal considerado fresco enquanto tiver menos de 2 minutos — igual à app. */
function isFresh(value: any): boolean {
  const d = toDate(value);
  return Boolean(d && Date.now() - d.getTime() < 2 * 60 * 1000);
}

function hasPosition(row: DocRecord): boolean {
  return typeof row.latitude === "number" && typeof row.longitude === "number";
}

/**
 * TEMPO REAL
 * ==========
 *
 * Quem está em serviço, onde está e o que está pendente. Não desenha um mapa
 * próprio: o painel não carrega SDKs de mapas (a app também não os usa), por
 * isso cada posição é um link direto para o Google Maps — resolve o mesmo
 * problema sem chave de API nem custo adicional.
 */
export function LiveOps() {
  const activeTaxis = useCollection("active_taxis", "last_seen");
  const onlineUsers = useCollection("online_users", "last_seen");
  const requests = useCollection("trip_requests");
  const trips = useCollection("trips");
  const [tab, setTab] = useState<"taxis" | "utilizadores" | "chamadas">("taxis");

  const taxis = useMemo(
    () => activeTaxis.rows.filter((t) => ["online", "ativo"].includes(String(t.status))),
    [activeTaxis.rows]
  );

  const comSinal = taxis.filter((t) => isFresh(t.last_seen));
  const online = onlineUsers.rows.filter((u) => String(u.status) === "online");
  const emEspera = requests.rows.filter((r) => String(r.status).toLowerCase() === "waiting");
  const emCurso = trips.rows.filter((t) =>
    ["in_progress", "passenger_onboard", "started", "driver_on_the_way", "arrived"].includes(String(t.status))
  );

  const erro = activeTaxis.error || onlineUsers.error || requests.error;

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">
            <Icon name="live" size={21} className="page-icon" />
            Tempo real
          </h1>
          <p>Presença da tripulação, posições e pedidos pendentes, atualizados ao segundo.</p>
        </div>
      </div>

      {erro && <Alert kind="error">{erro}</Alert>}

      <div className="grid grid-kpi" style={{ marginBottom: 18 }}>
        <StatCard label="Táxis em serviço" value={taxis.length} icon="van" tone="accent" />
        <StatCard
          label="Com sinal fresco"
          value={comSinal.length}
          hint="Posição com menos de 2 minutos"
          icon="signal"
          tone={comSinal.length ? "success" : "warning"}
        />
        <StatCard label="Utilizadores online" value={online.length} icon="live" />
        <StatCard label="Chamadas em espera" value={emEspera.length} icon="phone" tone={emEspera.length ? "warning" : undefined} />
        <StatCard label="Viagens em curso" value={emCurso.length} icon="traffic" />
      </div>

      <div className="tabs">
        <button className={`tab ${tab === "taxis" ? "active" : ""}`} onClick={() => setTab("taxis")}>
          Táxis em serviço ({taxis.length})
        </button>
        <button className={`tab ${tab === "utilizadores" ? "active" : ""}`} onClick={() => setTab("utilizadores")}>
          Utilizadores online ({online.length})
        </button>
        <button className={`tab ${tab === "chamadas" ? "active" : ""}`} onClick={() => setTab("chamadas")}>
          Chamadas em espera ({emEspera.length})
        </button>
      </div>

      <div className="card">
        <div className="card-body">
          {tab === "taxis" &&
            (taxis.length ? (
              <div className="live-list">
                {taxis.map((t) => (
                  <div className="live-item" key={t.id}>
                    <span className={`dot ${isFresh(t.last_seen) ? "on" : "off"}`} />
                    <div>
                      <strong>
                      <RefName collection="users" id={t.id} fallback={t.nome} />
                    </strong>
                      <div className="small muted">
                        {t.routeName ? `${t.routeName} · ` : ""}
                        {isFresh(t.last_seen) ? "sinal ativo" : "sem sinal recente"} · {formatRelative(t.last_seen)}
                      </div>
                    </div>
                    <div style={{ marginLeft: "auto", textAlign: "right" }}>
                      {hasPosition(t) ? (
                        <a
                          className="btn secondary sm link-icon"
                          href={`https://www.google.com/maps?q=${t.latitude},${t.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Icon name="pin" size={14} />
                          Ver no mapa
                        </a>
                      ) : (
                        <span className="small muted">sem posição</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon="van" title="Nenhum táxi em serviço" hint="Os motoristas aparecem aqui ao iniciarem o turno." />
            ))}

          {tab === "utilizadores" &&
            (online.length ? (
              <div className="live-list">
                {online.map((u) => (
                  <div className="live-item" key={u.id}>
                    <span className={`dot ${isFresh(u.last_seen) ? "on" : "off"}`} />
                    <div>
                      <strong>
                      <RefName collection="users" id={u.id} fallback={u.nome} />
                    </strong>
                      <div className="small muted">{formatRelative(u.last_seen)}</div>
                    </div>
                    <div style={{ marginLeft: "auto" }}>
                      <Badge value={u.tipo} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon="inbox" title="Ninguém online" hint="A presença é registada quando a app está aberta." />
            ))}

          {tab === "chamadas" &&
            (emEspera.length ? (
              <div className="live-list">
                {emEspera.map((r) => (
                  <div className="live-item" key={r.id}>
                    <span className="dot on" />
                    <div>
                      <strong>
                      <RefName collection="users" id={r.passengerId} fallback={r.passengerNome} placeholder="Passageiro" />
                    </strong>
                      <div className="small muted">
                        {r.originStopName || "?"} → {r.destinationStopName || "?"} · {formatRelative(r.createdAt)}
                      </div>
                    </div>
                    <div style={{ marginLeft: "auto", textAlign: "right" }}>
                      <div>{formatKzs(r.estimatedCost)}</div>
                      {r.pickupLocation?.latitude && (
                        <a
                          className="small link-icon"
                          href={`https://www.google.com/maps?q=${r.pickupLocation.latitude},${r.pickupLocation.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Icon name="pin" size={12} />
                          ver recolha
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon="sparkles" title="Sem chamadas pendentes" hint="Todos os pedidos foram atendidos." />
            ))}
        </div>
      </div>
    </>
  );
}
