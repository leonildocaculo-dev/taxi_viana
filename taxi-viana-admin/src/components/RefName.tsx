import { useMemo } from "react";
import { useCollection } from "../lib/store";
import { documentLabel } from "../lib/relations";

/**
 * Nome de um documento referido, resolvido em tempo real.
 *
 * Serve o mesmo fim que a coluna `format: "ref"` das tabelas, mas para os sítios
 * que não são tabelas — cartões do painel, listas de tempo real, cabeçalhos.
 *
 * A ordem de recurso é sempre a mesma: nome atual do documento → cópia gravada
 * no registo → um marcador neutro. Assim, renomear alguém atualiza todo o painel
 * de uma vez, e um registo cujo dono foi eliminado continua a mostrar o nome com
 * que foi criado em vez de um identificador ilegível.
 */
export function RefName({
  collection,
  id,
  fallback,
  labelField = "nome",
  placeholder = "",
}: {
  collection: string;
  id?: string | null;
  /** Cópia do nome gravada no próprio documento. */
  fallback?: string | null;
  labelField?: string;
  placeholder?: string;
}) {
  const { rows } = useCollection(collection);

  const label = useMemo(() => {
    if (!id) return null;
    return documentLabel(
      rows.find((r) => r.id === id),
      labelField
    );
  }, [rows, id, labelField]);

  if (label) return <>{label}</>;
  if (fallback) return <>{fallback}</>;
  if (id) return <span className="mono muted">{id.slice(0, 8)}…</span>;
  return <>{placeholder}</>;
}
