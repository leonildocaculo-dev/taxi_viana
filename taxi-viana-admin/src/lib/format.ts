import { toDate } from "./db";

/** Moeda do sistema: Kwanza angolano, sempre sem casas decimais. */
export function formatKzs(value: any): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return `${n.toLocaleString("pt-AO", { maximumFractionDigits: 0 })} Kz`;
}

export function formatDateTime(value: any): string {
  const d = toDate(value);
  if (!d) return "";
  return d.toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(value: any): string {
  const d = toDate(value);
  if (!d) return "";
  return d.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Tempo relativo curto, para listas em tempo real ("há 3 min"). */
export function formatRelative(value: any): string {
  const d = toDate(value);
  if (!d) return "";
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return "agora mesmo";
  if (diffSec < 3600) return `há ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `há ${Math.floor(diffSec / 3600)} h`;
  if (diffSec < 604800) return `há ${Math.floor(diffSec / 86400)} d`;
  return formatDate(value);
}

/** Data no formato de dia operacional usado pelo sistema (`YYYY-MM-DD`). */
export function businessDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Torna legível qualquer valor vindo do Firestore.
 *
 * Um valor em falta devolve texto vazio, não um marcador: uma célula vazia lê-se
 * de relance como "não há nada aqui", enquanto um símbolo obriga a decifrar o
 * que significa e enche as tabelas de ruído.
 */
export function displayValue(value: any): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value?.toDate === "function") return formatDateTime(value);
  if (Array.isArray(value)) return value.length ? value.join(", ") : "";
  if (typeof value === "object") {
    if (typeof value.latitude === "number" && typeof value.longitude === "number") {
      return `${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}`;
    }
    return JSON.stringify(value);
  }
  return String(value);
}

/** Rótulo humano para um nome de campo em camelCase/snake_case. */
export function humanizeKey(key: string): string {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Gera e descarrega um CSV a partir de linhas do Firestore.
 *
 * O separador é o ponto e vírgula e o ficheiro leva BOM UTF-8: sem isso o Excel
 * em português abre tudo numa só coluna e parte os acentos.
 */
export function downloadCsv(
  filename: string,
  rows: Record<string, any>[],
  columns?: { key: string; label: string }[]
): void {
  if (!rows.length) return;

  const cols =
    columns ??
    Array.from(new Set(rows.flatMap((r) => Object.keys(r)))).map((key) => ({
      key,
      label: humanizeKey(key),
    }));

  const escape = (value: any) => {
    const text = displayValue(value).replace(/"/g, '""');
    return `"${text}"`;
  };

  const csv = [
    cols.map((c) => escape(c.label)).join(";"),
    ...rows.map((row) => cols.map((c) => escape(row[c.key])).join(";")),
  ].join("\r\n");

  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}_${businessDate()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Descarrega o JSON completo de uma coleção (cópia de segurança pontual). */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}_${businessDate()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
