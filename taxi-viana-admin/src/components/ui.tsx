import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Icon, type IconName } from "./Icon";

/* ------------------------------------------------------------------ Badge */

/**
 * Cor do badge inferida do próprio valor.
 *
 * O sistema usa vocabulários diferentes por coleção ("ativo", "ativa", "OPEN",
 * "completed", "pendente_aprovacao"...). Em vez de um mapa por coleção, a cor
 * sai do significado da palavra — verde para bom, âmbar para em curso/à espera,
 * vermelho para falha ou bloqueio.
 */
export function badgeTone(value: any): "green" | "red" | "amber" | "blue" | "" {
  const v = String(value ?? "").toLowerCase();
  if (!v) return "";
  if (["ativo", "ativa", "true", "sim", "pago", "completed", "concluida", "resolvido", "conforme", "open", "running", "read"].includes(v))
    return "green";
  if (["inativo", "inativa", "false", "cancelled", "cancelada", "expired", "expirada", "rejeitado", "nao_conforme", "falso_alarme"].includes(v))
    return "red";
  if (["pendente", "pendente_aprovacao", "waiting", "planned", "closing", "em_atendimento", "paused", "unread", "aberta", "alta", "urgente"].includes(v))
    return "amber";
  if (["gestor", "motorista", "cobrador", "passageiro", "emergencia", "sos"].includes(v)) return "blue";
  return "";
}

const BADGE_LABELS: Record<string, string> = {
  ativo: "Ativo",
  ativa: "Ativa",
  inativo: "Inativo",
  inativa: "Inativa",
  pendente_aprovacao: "Pendente",
  pendente: "Pendente",
  resolvido: "Resolvido",
  waiting: "Em espera",
  accepted: "Aceite",
  expired: "Expirada",
  cancelled: "Cancelada",
  completed: "Concluída",
  in_progress: "Em curso",
  driver_on_the_way: "A caminho",
  arrived: "Chegou",
  passenger_onboard: "A bordo",
  PLANNED: "Planeado",
  OPEN: "Aberto",
  RUNNING: "Em curso",
  CLOSING: "Em fecho",
  CLOSED: "Fechado",
  ARCHIVED: "Arquivado",
  ACTIVE: "Ativo",
  PAUSED: "Em pausa",
  COMPLETED: "Concluído",
  CANCELLED: "Cancelado",
  nivel_1: "Nível 1",
  nivel_2: "Nível 2",
  nivel_3: "Nível 3",
  linha_regular: "Linha regular",
  expresso: "Expresso",
  especial: "Especial",
  unread: "Por ler",
  read: "Lida",
  dismissed: "Dispensada",
  nao_conforme: "Não conforme",
  conforme: "Conforme",
  em_atendimento: "Em atendimento",
  falso_alarme: "Falso alarme",
  painel_web: "Painel web",
  true: "Sim",
  false: "Não",
};

export function Badge({ value }: { value: any }) {
  if (value === null || value === undefined || value === "") return null;
  const raw = String(value);
  return <span className={`badge ${badgeTone(raw)}`}>{BADGE_LABELS[raw] ?? raw}</span>;
}

/* ------------------------------------------------------------------ Toast */

type ToastKind = "info" | "success" | "error";
interface ToastItem {
  id: number;
  kind: ToastKind;
  text: string;
}

interface ToastApi {
  success: (text: string) => void;
  error: (text: string) => void;
  info: (text: string) => void;
}

const ToastContext = createContext<ToastApi>({} as ToastApi);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((kind: ToastKind, text: string) => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, kind, text }]);
    // Os erros ficam mais tempo no ecrã: costumam trazer instruções a ler.
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), kind === "error" ? 7000 : 3800);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (t) => push("success", t),
      error: (t) => push("error", t),
      info: (t) => push("info", t),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-stack">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            <Icon name={t.kind === "success" ? "check-circle" : t.kind === "error" ? "alert-triangle" : "sparkles"} size={17} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* ------------------------------------------------------------------ Modal */

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "narrow" | "wide";
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // Impede o fundo de rolar enquanto o modal está aberto.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size ?? ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div className="grow">
            <h2>{title}</h2>
            {subtitle && <div className="small muted">{subtitle}</div>}
          </div>
          <button className="close-x" onClick={onClose} aria-label="Fechar">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Confirmação */

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  /** Pede um motivo escrito, devolvido no `onConfirm`. */
  askReason?: boolean;
}

export function ConfirmDialog({
  options,
  onCancel,
  onConfirm,
}: {
  options: ConfirmOptions;
  onCancel: () => void;
  onConfirm: (reason?: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <Modal
      title={options.title}
      onClose={onCancel}
      size="narrow"
      footer={
        <>
          <button className="btn secondary" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button
            className={`btn ${options.danger ? "danger" : ""}`}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              onConfirm(options.askReason ? reason.trim() || undefined : undefined);
            }}
          >
            {busy ? "A processar…" : options.confirmLabel || "Confirmar"}
          </button>
        </>
      }
    >
      <p style={{ marginTop: 0 }}>{options.message}</p>
      {options.askReason && (
        <div className="field">
          <label>Motivo (fica registado)</label>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Opcional" />
        </div>
      )}
    </Modal>
  );
}

/* --------------------------------------------------------------- Estruturas */

export function StatCard({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "accent" | "danger" | "success" | "warning";
  icon?: IconName;
}) {
  return (
    <div className={`stat ${tone ?? ""}`}>
      <div className="label">
        {icon && <Icon name={icon} size={15} />}
        {label}
      </div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export function EmptyState({
  icon = "inbox",
  title,
  hint,
}: {
  icon?: IconName;
  title: string;
  hint?: string;
}) {
  return (
    <div className="empty">
      <span className="ico">
        <Icon name={icon} size={30} />
      </span>
      <div className="empty-title">{title}</div>
      {hint && <div className="small" style={{ marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

export function Loading({ label = "A carregar…" }: { label?: string }) {
  return (
    <div className="empty">
      <div className="spinner" />
      <div className="small" style={{ marginTop: 10 }}>
        {label}
      </div>
    </div>
  );
}

export function Alert({ kind, children }: { kind: "info" | "error" | "success" | "warn"; children: React.ReactNode }) {
  return <div className={`alert ${kind}`}>{children}</div>;
}

/** Iniciais para o avatar do cabeçalho. */
export function initials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}
