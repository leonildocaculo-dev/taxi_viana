import React, { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { schemaBySlug, type CollectionSchema } from "../lib/schemas";
import { filterRows, useCollection } from "../lib/store";
import { createDoc, deleteDocById, deleteMany, setDocById, updateDocById, recordAudit } from "../lib/db";
import { assignConductorToVehicle, assignDriverToVehicle } from "../lib/users.service";
import { downloadCsv, downloadJson, displayValue, humanizeKey } from "../lib/format";
import { useAdminUser } from "../lib/auth";
import {
  RELATIONS,
  denormalizePayload,
  documentLabel,
  propagateLabelChange,
  sourceLabelOf,
} from "../lib/relations";
import { peekCollection } from "../lib/store";
import { DataTable } from "../components/DataTable";
import {
  Alert,
  ConfirmDialog,
  EmptyState,
  Modal,
  useToast,
  type ConfirmOptions,
} from "../components/ui";
import {
  FormBuilder,
  buildInitialValues,
  serializeValues,
  useRefOptions,
  validateValues,
  type FormValues,
} from "../components/FormFields";
import { Icon, FileIcon } from "../components/Icon";
import type { DocRecord } from "../lib/types";

/**
 * MOTOR DE CRUD GENÉRICO
 * ======================
 *
 * Desenha o ecrã de qualquer coleção descrita em `lib/schemas.ts`: listagem com
 * pesquisa, criação, edição, eliminação (individual e em massa), detalhe do
 * documento e exportação. Cada operação é registada em `audit_logs`.
 */
export function CollectionPage() {
  const { slug } = useParams<{ slug: string }>();
  const schema = slug ? schemaBySlug(slug) : undefined;

  if (!schema) {
    return (
      <EmptyState
        icon="compass"
        title="Coleção desconhecida"
        hint="O endereço não corresponde a nenhuma coleção registada no painel."
      />
    );
  }

  // A `key` força a remontagem ao mudar de coleção: sem isso, o estado da
  // pesquisa e da seleção transitava de um ecrã para o seguinte.
  return <CollectionScreen key={schema.name} schema={schema} />;
}

function CollectionScreen({ schema }: { schema: CollectionSchema }) {
  const admin = useAdminUser();
  const toast = useToast();
  const { rows, loading, error } = useCollection(schema.name, schema.sortField ?? "createdAt");

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<DocRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<DocRecord | null>(null);
  const [confirm, setConfirm] = useState<{ options: ConfirmOptions; run: () => Promise<void> } | null>(null);

  const filtered = useMemo(
    () => filterRows(rows, search, schema.searchFields),
    [rows, search, schema.searchFields]
  );

  async function handleDelete(row: DocRecord) {
    setConfirm({
      options: {
        title: `Eliminar registo de ${schema.title.toLowerCase()}`,
        message: `Esta ação é definitiva e remove o documento "${row.id}" do Firestore. Queres continuar?`,
        confirmLabel: "Eliminar",
        danger: true,
      },
      run: async () => {
        await deleteDocById(schema.name, row.id);
        await recordAudit(admin.uid, admin.nome, `eliminou ${schema.singular}`, {
          colecao: schema.name,
          documentoId: row.id,
        });
        toast.success("Registo eliminado.");
      },
    });
  }

  async function handleBulkDelete() {
    const ids = [...selected];
    setConfirm({
      options: {
        title: `Eliminar ${ids.length} registos`,
        message: `Vais remover ${ids.length} documentos de "${schema.name}". Esta ação é definitiva.`,
        confirmLabel: `Eliminar ${ids.length}`,
        danger: true,
      },
      run: async () => {
        await deleteMany(schema.name, ids);
        await recordAudit(admin.uid, admin.nome, `eliminou ${ids.length} registos`, {
          colecao: schema.name,
          documentos: ids.slice(0, 50),
        });
        setSelected([]);
        toast.success(`${ids.length} registos eliminados.`);
      },
    });
  }

  const rowActions = [
    { label: "Ver", icon: "eye" as const, onClick: (row: DocRecord) => setDetail(row), tone: "ghost" as const },
    ...(schema.canEdit
      ? [
          {
            label: "Editar",
            icon: "edit" as const,
            onClick: (row: DocRecord) => setEditing(row),
            tone: "secondary" as const,
          },
        ]
      : []),
    ...(schema.canDelete
      ? [{ label: "Eliminar", icon: "trash" as const, onClick: handleDelete, tone: "danger" as const }]
      : []),
  ];

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1 className="page-title">
            <Icon name={schema.icon} size={21} className="page-icon" />
            {schema.title}
          </h1>
          <p>{schema.description}</p>
        </div>
        <div className="btn-row">
          <button
            className="btn secondary"
            onClick={() => downloadCsv(schema.name, filtered, schema.columns)}
            disabled={!filtered.length}
            title="Exportar para folha de cálculo"
          >
            <FileIcon kind="csv" />
            CSV
          </button>
          <button
            className="btn secondary"
            onClick={() => downloadJson(schema.name, filtered)}
            disabled={!filtered.length}
            title="Exportar dados em bruto"
          >
            <FileIcon kind="json" />
            JSON
          </button>
          {schema.canCreate && (
            <button className="btn" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />
              Adicionar
            </button>
          )}
        </div>
      </div>

      {schema.notice && <Alert kind="info">{schema.notice}</Alert>}
      {error && <Alert kind="error">{error}</Alert>}

      <div className="card">
        <div className="card-head">
          <input
            className="search-input"
            placeholder={`Pesquisar em ${schema.title.toLowerCase()}…`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="small muted">
            {filtered.length} de {rows.length} registos
          </span>
          <div style={{ flex: 1 }} />
          {selected.length > 0 && schema.canDelete && (
            <button className="btn danger sm" onClick={handleBulkDelete}>
              <Icon name="trash" size={14} />
              Eliminar {selected.length} selecionados
            </button>
          )}
        </div>

        <DataTable
          rows={filtered}
          columns={schema.columns}
          loading={loading}
          actions={rowActions}
          selectable={schema.canDelete}
          selected={selected}
          onSelectedChange={setSelected}
          onRowClick={(row) => setDetail(row)}
          emptyTitle={search ? "Nenhum resultado" : `Ainda não há ${schema.title.toLowerCase()}`}
          emptyHint={
            search
              ? "Tenta outro termo de pesquisa."
              : schema.canCreate
                ? `Usa o botão "Adicionar" para criar o primeiro registo.`
                : "Os registos desta coleção são criados pela aplicação móvel."
          }
        />
      </div>

      {(creating || editing) && (
        <RecordForm
          schema={schema}
          row={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={(action, propagated) => {
            setCreating(false);
            setEditing(null);
            const base = action === "create" ? "Registo criado." : "Registo atualizado.";
            toast.success(
              propagated > 0
                ? `${base} ${propagated} registo(s) relacionado(s) foram sincronizados.`
                : base
            );
          }}
        />
      )}

      {detail && <RecordDetail schema={schema} row={detail} onClose={() => setDetail(null)} />}

      {confirm && (
        <ConfirmDialog
          options={confirm.options}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            try {
              await confirm.run();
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

/* ------------------------------------------------------------- Formulário */

function RecordForm({
  schema,
  row,
  onClose,
  onSaved,
}: {
  schema: CollectionSchema;
  row: DocRecord | null;
  onClose: () => void;
  onSaved: (action: "create" | "update", propagated: number) => void;
}) {
  const admin = useAdminUser();
  const toast = useToast();
  const refData = useRefOptions(schema.fields);

  const [values, setValues] = useState<FormValues>(() => buildInitialValues(schema.fields, row));
  const [customId, setCustomId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isEdit = Boolean(row);

  async function save() {
    const problem = validateValues(schema.fields, values);
    if (problem) {
      setError(problem);
      return;
    }
    if (!isEdit && schema.customIdField && !customId.trim()) {
      setError(`O campo "${schema.customIdField.label}" é obrigatório.`);
      return;
    }

    setBusy(true);
    setError(null);

    try {
      // As cópias de nome (`motoristaNome`, `vehicleMatricula`, ...) são
      // preenchidas a partir das referências antes de a escrita partir.
      const payload = denormalizePayload(schema.name, serializeValues(schema.fields, values));
      let docId: string;

      if (isEdit) {
        await updateDocById(schema.name, row!.id, payload);
        docId = row!.id;
      } else if (schema.customIdField) {
        docId = customId.trim();
        await setDocById(schema.name, docId, payload);
      } else {
        docId = await createDoc(schema.name, payload);
      }

      const propagated = await applySideEffects(schema, docId, payload, row);

      await recordAudit(
        admin.uid,
        admin.nome,
        isEdit ? `atualizou ${schema.singular}` : `criou ${schema.singular}`,
        { colecao: schema.name, documentoId: docId, registosAtualizados: propagated || undefined }
      );

      onSaved(isEdit ? "update" : "create", propagated);
    } catch (err: any) {
      const message =
        err?.code === "permission-denied"
          ? `As regras do Firestore recusaram esta escrita em "${schema.name}". Confirma que a tua conta tem tipo "gestor".`
          : err?.message || "Não foi possível gravar.";
      setError(message);
      toast.error(message);
      setBusy(false);
    }
  }

  if (!schema.fields.length) {
    return (
      <Modal title="Coleção só de leitura" onClose={onClose} size="narrow">
        <Alert kind="info">
          Esta coleção é de auditoria: os documentos são escritos pela operação e não têm formulário de edição.
        </Alert>
      </Modal>
    );
  }

  return (
    <Modal
      title={isEdit ? `Editar · ${schema.singular}` : `Adicionar · ${schema.singular}`}
      subtitle={isEdit ? `Documento ${row!.id}` : `Coleção ${schema.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button className="btn" onClick={save} disabled={busy}>
            {busy ? "A gravar…" : "Gravar"}
          </button>
        </>
      }
    >
      {error && <Alert kind="error">{error}</Alert>}

      {!isEdit && schema.customIdField && (
        <div className="field">
          <label>
            {schema.customIdField.label} <span className="req">*</span>
          </label>
          <input value={customId} onChange={(e) => setCustomId(e.target.value)} placeholder="identificador" />
          <span className="help">{schema.customIdField.help}</span>
        </div>
      )}

      <FormBuilder
        fields={schema.fields}
        values={values}
        refData={refData}
        onChange={(key, value) => setValues((prev) => ({ ...prev, [key]: value }))}
      />
    </Modal>
  );
}

/**
 * Efeitos que uma escrita simples não cobre.
 *
 * Duas coisas ficam por fazer quando se grava apenas o documento em causa:
 *
 *   1. A ligação tripulação/viatura vive em DOIS documentos (`vehicles` e
 *      `users`). Gravar só o lado da viatura deixaria o perfil do motorista sem
 *      `veiculoId` — e a app do motorista não encontraria a viatura do turno.
 *
 *   2. O nome deste documento pode estar copiado noutras coleções. Renomear um
 *      motorista, mudar a matrícula de uma viatura ou os extremos de uma rota
 *      obriga a reescrever essas cópias, ou ficam a mostrar o valor antigo.
 *
 * Devolve quantos documentos de outras coleções foram atualizados, para o ecrã
 * o poder dizer a quem gravou.
 */
async function applySideEffects(
  schema: CollectionSchema,
  docId: string,
  payload: Record<string, any>,
  previous: DocRecord | null
): Promise<number> {
  if (schema.name === "vehicles") {
    const novoMotorista = (payload.motoristaId as string) || null;
    const motoristaAnterior = (previous?.motoristaId as string) || null;
    if (novoMotorista !== motoristaAnterior) {
      await assignDriverToVehicle(docId, novoMotorista, motoristaAnterior);
    }

    const novoCobrador = (payload.cobradorId as string) || null;
    const cobradorAnterior = (previous?.cobradorId as string) || null;
    if (novoCobrador !== cobradorAnterior) {
      await assignConductorToVehicle(docId, novoCobrador);
    }
  }

  // Só há propagação quando o rótulo mudou de facto: gravar uma viatura sem
  // lhe tocar na matrícula não deve reescrever escala nenhuma.
  const novoRotulo = sourceLabelOf(schema.name, { ...previous, ...payload });
  const rotuloAnterior = previous ? sourceLabelOf(schema.name, previous) : null;

  if (novoRotulo && novoRotulo !== rotuloAnterior) {
    const { total } = await propagateLabelChange(schema.name, docId, novoRotulo);
    return total;
  }

  return 0;
}

/* ---------------------------------------------------------------- Detalhe */

function RecordDetail({
  schema,
  row,
  onClose,
}: {
  schema: CollectionSchema;
  row: DocRecord;
  onClose: () => void;
}) {
  // Mostra TODOS os campos do documento, não apenas os do esquema: um documento
  // gravado pela app pode ter campos que o painel não conhece, e escondê-los
  // daria uma imagem falsa do que está realmente guardado.
  const entries = Object.entries(row).filter(([key]) => key !== "id");

  const bindings = RELATIONS[schema.name] ?? [];

  /**
   * Valor legível de um campo.
   *
   * Quando o campo é uma referência, mostra o nome do documento apontado e o
   * identificador em letra pequena por baixo — o nome serve a leitura humana, o
   * identificador continua disponível para quem precisa de o procurar na consola
   * do Firebase.
   */
  function renderValue(key: string, value: any) {
    const binding = bindings.find((b) => b.idField === key);

    if (!binding || !value || typeof value !== "string") {
      const texto = displayValue(value);
      // Num detalhe campo a campo, uma linha em branco parece um erro de
      // carregamento; dizer que está vazio é mais claro do que um marcador.
      return texto || <span className="muted small">sem registo</span>;
    }

    const target = peekCollection(binding.collection).find((r) => r.id === value);
    const label = documentLabel(target, binding.labelField);

    if (!label) {
      return (
        <>
          <span className="mono">{value}</span>{" "}
          <span className="small muted">(registo não encontrado em {binding.collection})</span>
        </>
      );
    }

    return (
      <>
        {label}
        <div className="small muted mono">{value}</div>
      </>
    );
  }

  return (
    <Modal
      title={`${schema.singular} · ${row.id}`}
      subtitle={`Coleção ${schema.name}`}
      onClose={onClose}
      size="wide"
      footer={
        <button className="btn secondary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <dl className="kv">
        <dt>ID do documento</dt>
        <dd className="mono">{row.id}</dd>
        {entries.map(([key, value]) => (
          <React.Fragment key={key}>
            <dt>{humanizeKey(key)}</dt>
            <dd>{renderValue(key, value)}</dd>
          </React.Fragment>
        ))}
      </dl>

      <h3 style={{ margin: "20px 0 8px" }}>Documento em bruto</h3>
      <pre className="json">{JSON.stringify(row, replacerForTimestamps, 2)}</pre>
    </Modal>
  );
}

/** Os Timestamp do Firestore serializam como `{}` — convertidos para ISO. */
function replacerForTimestamps(_key: string, value: any) {
  if (value && typeof value.toDate === "function") return value.toDate().toISOString();
  return value;
}
