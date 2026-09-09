import React, { useMemo, useState } from "react";
import type { ColumnDef } from "../lib/schemas";
import type { DocRecord } from "../lib/types";
import { displayValue, formatDateTime, formatKzs, formatRelative, formatDate } from "../lib/format";
import { documentLabel } from "../lib/relations";
import { useCollection } from "../lib/store";
import { Badge, EmptyState, Loading } from "./ui";
import { Icon, type IconName } from "./Icon";

export interface RowAction {
  label: string;
  icon?: IconName;
  onClick: (row: DocRecord) => void;
  tone?: "danger" | "success" | "secondary" | "ghost";
  /** Esconde a ação para linhas onde não faz sentido. */
  visible?: (row: DocRecord) => boolean;
}

interface Props {
  rows: DocRecord[];
  columns: ColumnDef[];
  loading?: boolean;
  actions?: RowAction[];
  /** Ativa a coluna de seleção múltipla. */
  selectable?: boolean;
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;
  onRowClick?: (row: DocRecord) => void;
  emptyTitle?: string;
  emptyHint?: string;
  /** Linhas por página; 0 desativa a paginação. */
  pageSize?: number;
}

/**
 * Célula que mostra o NOME do documento referido em vez do identificador.
 *
 * Subscreve a coleção referida através do store partilhado, por isso o nome
 * mostrado é sempre o atual: renomear um motorista atualiza, no mesmo instante,
 * todas as tabelas que o referem — mesmo aquelas cujo documento guarda uma cópia
 * antiga do nome.
 *
 * A ordem de recurso é deliberada: nome atual → cópia gravada no documento →
 * identificador em bruto. Assim, um motorista eliminado continua a aparecer pelo
 * nome que tinha, e nunca se cai num identificador ilegível sem necessidade.
 */
function RefCell({ row, col }: { row: DocRecord; col: ColumnDef }) {
  const { rows: referenced } = useCollection(col.ref!.collection);

  const id = row[col.key];
  const fallback = col.ref!.fallbackKey ? row[col.ref!.fallbackKey] : undefined;

  const label = useMemo(() => {
    if (!id || typeof id !== "string") return null;
    const target = referenced.find((r) => r.id === id);
    return documentLabel(target, col.ref!.labelField ?? "nome");
  }, [id, referenced, col.ref]);

  if (label) return <span title={label}>{label}</span>;
  if (fallback) {
    // A referência já não existe (documento eliminado): mostra-se a cópia
    // gravada, marcada, para não parecer um dado vivo.
    return (
      <span title={`${fallback}: o registo original já não existe`} className="ref-stale">
        {fallback}
      </span>
    );
  }
  if (id) return <span className="mono muted" title={String(id)}>{String(id).slice(0, 10)}…</span>;
  return null;
}

function renderCell(row: DocRecord, col: ColumnDef): React.ReactNode {
  const raw = row[col.key];

  switch (col.format) {
    case "ref":
      return <RefCell row={row} col={col} />;
    case "currency":
      return formatKzs(raw);
    case "date":
      return formatDate(raw);
    case "datetime":
      return formatDateTime(raw);
    case "relative":
      return formatRelative(raw);
    case "badge":
      return <Badge value={raw} />;
    case "geo": {
      if (raw && typeof raw.latitude === "number") {
        return (
          <a
            href={`https://www.google.com/maps?q=${raw.latitude},${raw.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="link-icon mono"
          >
            <Icon name="pin" size={14} />
            {raw.latitude.toFixed(4)}, {raw.longitude.toFixed(4)}
          </a>
        );
      }
      return null;
    }
    case "tags": {
      const list: string[] = Array.isArray(raw) ? raw : [];
      if (!list.length) return null;
      return (
        <span className="tag-list" title={list.join(", ")}>
          {list.slice(0, 3).map((t) => (
            <span key={t} className="badge">
              {t}
            </span>
          ))}
          {list.length > 3 && <span className="badge">+{list.length - 3}</span>}
        </span>
      );
    }
    default: {
      const text = displayValue(raw);
      return <span title={text}>{text}</span>;
    }
  }
}

export function DataTable({
  rows,
  columns,
  loading,
  actions = [],
  selectable,
  selected = [],
  onSelectedChange,
  onRowClick,
  emptyTitle = "Sem registos",
  emptyHint,
  pageSize = 25,
}: Props) {
  const [page, setPage] = useState(0);

  // A página volta ao início sempre que o conjunto de linhas encolhe (pesquisa,
  // filtro ou uma atualização em tempo real): manter a página 7 de uma lista
  // que passou a ter 2 páginas mostrava um ecrã vazio.
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages - 1);

  const pageRows = useMemo(
    () => (pageSize > 0 ? rows.slice(safePage * pageSize, safePage * pageSize + pageSize) : rows),
    [rows, safePage, pageSize]
  );

  if (loading && !rows.length) return <Loading />;
  if (!rows.length) return <EmptyState title={emptyTitle} hint={emptyHint} />;

  const pageIds = pageRows.map((r) => r.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));

  const toggleAll = () => {
    if (!onSelectedChange) return;
    onSelectedChange(
      allOnPageSelected
        ? selected.filter((id) => !pageIds.includes(id))
        : Array.from(new Set([...selected, ...pageIds]))
    );
  };

  const toggleOne = (id: string) => {
    if (!onSelectedChange) return;
    onSelectedChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  };

  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {selectable && (
                <th className="tight">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleAll}
                    aria-label="Selecionar tudo"
                  />
                </th>
              )}
              {columns.map((c) => (
                <th key={c.key} style={c.width ? { width: c.width } : undefined}>
                  {c.label}
                </th>
              ))}
              {actions.length > 0 && <th style={{ textAlign: "right" }}>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                style={onRowClick ? { cursor: "pointer" } : undefined}
              >
                {selectable && (
                  <td className="tight" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.includes(row.id)}
                      onChange={() => toggleOne(row.id)}
                      aria-label={`Selecionar ${row.id}`}
                    />
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.key}>{renderCell(row, c)}</td>
                ))}
                {actions.length > 0 && (
                  <td className="actions" onClick={(e) => e.stopPropagation()}>
                    <div className="btn-row" style={{ justifyContent: "flex-end" }}>
                      {actions
                        .filter((a) => !a.visible || a.visible(row))
                        .map((a) => (
                          <button
                            key={a.label}
                            className={`btn sm ${a.tone ?? "secondary"}`}
                            onClick={() => a.onClick(row)}
                            title={a.label}
                          >
                            {a.icon && <Icon name={a.icon} size={14} />}
                            {a.label}
                          </button>
                        ))}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pageSize > 0 && totalPages > 1 && (
        <div className="btn-row table-foot">
          <span className="small muted">
            {rows.length} registos · página {safePage + 1} de {totalPages}
          </span>
          <div className="btn-row">
            <button className="btn secondary sm" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
              <Icon name="chevron-left" size={14} />
              Anterior
            </button>
            <button
              className="btn secondary sm"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage(safePage + 1)}
            >
              Seguinte
              <Icon name="chevron-right" size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
