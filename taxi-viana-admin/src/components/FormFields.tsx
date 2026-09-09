import { useEffect, useMemo, useState } from "react";
import type { FieldDef } from "../lib/schemas";
import { listAll, toDate } from "../lib/db";
import { documentLabel } from "../lib/relations";
import type { DocRecord } from "../lib/types";

/** Valores do formulário: sempre strings/primitivos, convertidos ao gravar. */
export type FormValues = Record<string, any>;

/** Estado inicial de um formulário a partir do esquema e (opcional) do documento. */
export function buildInitialValues(fields: FieldDef[], row?: DocRecord | null): FormValues {
  const values: FormValues = {};
  fields.forEach((f) => {
    const current = row?.[f.key];
    if (current !== undefined && current !== null) {
      values[f.key] = normalizeForInput(f, current);
    } else if (!row && f.defaultValue !== undefined) {
      values[f.key] = f.defaultValue;
    } else {
      values[f.key] = f.type === "boolean" ? false : f.type === "tags" ? [] : "";
    }
  });
  return values;
}

function normalizeForInput(field: FieldDef, value: any): any {
  switch (field.type) {
    case "date": {
      const d = toDate(value);
      if (d) return d.toISOString().slice(0, 10);
      return String(value);
    }
    case "datetime": {
      const d = toDate(value);
      // `datetime-local` exige hora local sem fuso, não ISO em UTC.
      if (d) {
        const off = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - off).toISOString().slice(0, 16);
      }
      return "";
    }
    case "tags":
      return Array.isArray(value) ? value : String(value).split(",").map((s) => s.trim());
    case "json":
      return typeof value === "string" ? value : JSON.stringify(value, null, 2);
    case "boolean":
      return Boolean(value);
    default:
      return value;
  }
}

/**
 * Converte os valores do formulário para o formato do Firestore.
 *
 * Campos vazios são removidos (`undefined`) em vez de gravados como string
 * vazia: assim uma atualização parcial não apaga dados que o formulário não
 * mostra, e o Firestore não recebe campos sem significado.
 */
export function serializeValues(fields: FieldDef[], values: FormValues): Record<string, any> {
  const out: Record<string, any> = {};

  fields.forEach((f) => {
    const raw = values[f.key];

    if (f.type === "boolean") {
      out[f.key] = Boolean(raw);
      return;
    }

    if (raw === "" || raw === null || raw === undefined) {
      out[f.key] = undefined;
      return;
    }

    switch (f.type) {
      case "number":
      case "currency": {
        const n = Number(raw);
        out[f.key] = Number.isFinite(n) ? n : undefined;
        break;
      }
      case "tags":
        out[f.key] = Array.isArray(raw)
          ? raw.filter(Boolean)
          : String(raw)
              .split(/[\n,]/)
              .map((s) => s.trim())
              .filter(Boolean);
        break;
      case "date":
        out[f.key] = String(raw);
        break;
      case "datetime":
        out[f.key] = new Date(String(raw));
        break;
      case "json":
        try {
          out[f.key] = JSON.parse(String(raw));
        } catch {
          // JSON inválido é rejeitado antes de chegar aqui, por `validate`.
          out[f.key] = undefined;
        }
        break;
      default:
        out[f.key] = typeof raw === "string" ? raw.trim() : raw;
    }
  });

  return out;
}

/** Devolve a mensagem do primeiro problema encontrado, ou null. */
export function validateValues(fields: FieldDef[], values: FormValues): string | null {
  for (const f of fields) {
    const raw = values[f.key];
    if (f.required && (raw === "" || raw === null || raw === undefined || (Array.isArray(raw) && !raw.length))) {
      return `O campo "${f.label}" é obrigatório.`;
    }
    if (f.type === "json" && raw) {
      try {
        JSON.parse(String(raw));
      } catch {
        return `O campo "${f.label}" não contém JSON válido.`;
      }
    }
    if ((f.type === "number" || f.type === "currency") && raw !== "" && raw !== undefined && !Number.isFinite(Number(raw))) {
      return `O campo "${f.label}" tem de ser um número.`;
    }
  }
  return null;
}

/* ------------------------------------------------------- Opções por referência */

/**
 * Carrega as opções dos campos `type: "ref"`.
 *
 * Uma única leitura por coleção referida, feita quando o formulário abre — não
 * vale a pena manter subscrições em tempo real para preencher uma caixa de
 * seleção.
 */
export function useRefOptions(fields: FieldDef[]) {
  const [data, setData] = useState<Record<string, DocRecord[]>>({});

  const refCollections = useMemo(
    () => Array.from(new Set(fields.filter((f) => f.ref).map((f) => f.ref!.collection))),
    [fields]
  );

  useEffect(() => {
    let cancelled = false;

    Promise.all(
      refCollections.map(async (name) => [name, await listAll(name).catch(() => [])] as const)
    ).then((pairs) => {
      if (!cancelled) setData(Object.fromEntries(pairs));
    });

    return () => {
      cancelled = true;
    };
  }, [refCollections.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  return data;
}

/* ------------------------------------------------------------------ Campos */

interface FieldProps {
  field: FieldDef;
  value: any;
  onChange: (value: any) => void;
  refData: Record<string, DocRecord[]>;
}

function FieldControl({ field, value, onChange, refData }: FieldProps) {
  switch (field.type) {
    case "textarea":
      return <textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder} />;

    case "json":
      return (
        <textarea
          className="mono"
          rows={6}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || "{ }"}
        />
      );

    case "tags":
      return (
        <textarea
          value={Array.isArray(value) ? value.join("\n") : (value ?? "")}
          onChange={(e) => onChange(e.target.value.split("\n"))}
          placeholder={field.placeholder}
        />
      );

    case "number":
    case "currency":
      return (
        <input
          type="number"
          step={field.type === "currency" ? "1" : "any"}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
        />
      );

    case "boolean":
      return (
        <div className="checkbox-row">
          <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          <span className="small muted">{value ? "Sim" : "Não"}</span>
        </div>
      );

    case "date":
      return <input type="date" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;

    case "datetime":
      return <input type="datetime-local" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;

    case "select":
      return (
        <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">Selecionar…</option>
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );

    case "ref": {
      const all = refData[field.ref!.collection] ?? [];
      const options = field.ref!.filter ? all.filter(field.ref!.filter) : all;
      const labelField = field.ref!.labelField;

      // O rótulo passa por `documentLabel` para que rotas e escalas — que não
      // têm um único campo com o nome — apareçam compostas ("Estalagem →
      // Mutamba") em vez do identificador.
      return (
        <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">Nenhum</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {documentLabel(o, labelField) || o.id}
              {o.email ? ` · ${o.email}` : ""}
            </option>
          ))}
        </select>
      );
    }

    case "readonly":
      return <input value={value ?? ""} readOnly disabled />;

    default:
      return <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder} />;
  }
}

export function FormBuilder({
  fields,
  values,
  onChange,
  refData,
}: {
  fields: FieldDef[];
  values: FormValues;
  onChange: (key: string, value: any) => void;
  refData: Record<string, DocRecord[]>;
}) {
  return (
    <div className="form-grid">
      {fields.map((f) => (
        <div key={f.key} className={`field ${f.full || f.type === "textarea" || f.type === "json" || f.type === "tags" ? "full" : ""}`}>
          <label>
            {f.label} {f.required && <span className="req">*</span>}
          </label>
          <FieldControl field={f} value={values[f.key]} onChange={(v) => onChange(f.key, v)} refData={refData} />
          {f.help && <span className="help">{f.help}</span>}
        </div>
      ))}
    </div>
  );
}
