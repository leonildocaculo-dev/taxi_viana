import { Platform } from "react-native";
import * as XLSX from "xlsx";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { toDateSafe } from "./firestore";

/**
 * Geração de relatórios em Excel (.xlsx).
 *
 * O ficheiro é montado em memória com SheetJS, gravado na pasta de cache da
 * aplicação e depois entregue ao utilizador pela folha de partilha do sistema
 * (WhatsApp, e-mail, Drive, guardar no telemóvel…). Não há servidor envolvido.
 */

export type PeriodoTipo = "semanal" | "mensal" | "anual" | "total";

export interface Periodo {
  tipo: PeriodoTipo;
  inicio: Date | null;
  fim: Date;
  etiqueta: string;
}

/** Constrói o intervalo de datas de um período, terminando agora. */
export function construirPeriodo(tipo: PeriodoTipo): Periodo {
  const fim = new Date();
  const inicio = new Date();

  switch (tipo) {
    case "semanal":
      inicio.setDate(fim.getDate() - 7);
      return { tipo, inicio, fim, etiqueta: "Últimos 7 dias" };
    case "mensal":
      inicio.setMonth(fim.getMonth() - 1);
      return { tipo, inicio, fim, etiqueta: "Último mês" };
    case "anual":
      inicio.setFullYear(fim.getFullYear() - 1);
      return { tipo, inicio, fim, etiqueta: "Último ano" };
    default:
      return { tipo: "total", inicio: null, fim, etiqueta: "Todo o histórico" };
  }
}

function formatarData(valor: any): string {
  const d = toDateSafe(valor);
  return d ? d.toLocaleString("pt-PT") : "";
}

function formatarDataCurta(d: Date): string {
  return d.toISOString().split("T")[0];
}

/**
 * Grava o livro Excel e abre a folha de partilha do sistema.
 * Devolve o caminho do ficheiro criado.
 */
async function guardarEPartilhar(
  workbook: XLSX.WorkBook,
  nomeFicheiro: string
): Promise<string> {
  const base64 = XLSX.write(workbook, { type: "base64", bookType: "xlsx" });

  if (Platform.OS === "web") {
    // Na web fazemos download direto pelo browser.
    const link = document.createElement("a");
    link.href =
      "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64," + base64;
    link.download = nomeFicheiro;
    link.click();
    return nomeFicheiro;
  }

  const destino = `${FileSystem.cacheDirectory}${nomeFicheiro}`;
  await FileSystem.writeAsStringAsync(destino, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(destino, {
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      dialogTitle: "Exportar relatório",
      UTI: "com.microsoft.excel.xlsx",
    });
  }

  return destino;
}

/** Ajusta a largura das colunas ao conteúdo, para o ficheiro abrir legível. */
function ajustarColunas(linhas: Record<string, any>[]): XLSX.ColInfo[] {
  if (linhas.length === 0) return [];
  return Object.keys(linhas[0]).map((coluna) => {
    const maiorValor = linhas.reduce(
      (max, linha) => Math.max(max, String(linha[coluna] ?? "").length),
      coluna.length
    );
    return { wch: Math.min(40, Math.max(10, maiorValor + 2)) };
  });
}

const ROLE_LABEL: Record<string, string> = {
  passageiro: "Passageiro",
  motorista: "Motorista",
  cobrador: "Cobrador",
  gestor: "Gestor",
};

const STATUS_LABEL: Record<string, string> = {
  ativo: "Ativo",
  inativo: "Bloqueado",
  pendente_aprovacao: "Pendente de aprovação",
};

/** Exporta a lista de utilizadores para Excel. */
export async function exportarUtilizadores(users: any[]): Promise<string> {
  const linhas = users.map((u) => ({
    Nome: u.nome || "",
    "E-mail": u.email || "",
    Telefone: u.telefone || "",
    Perfil: ROLE_LABEL[u.tipo] || u.tipo || "",
    Estado: STATUS_LABEL[u.status] || u.status || "Ativo",
    "Viatura (ID)": u.veiculoId || "",
    "Viatura pedida": u.veiculoPendente
      ? `${u.veiculoPendente.modelo} (${u.veiculoPendente.matricula})`
      : "",
    "Motorista associado": u.motoristaNome || "",
    "Registado em": formatarData(u.createdAt),
    UID: u.uid || "",
  }));

  const resumo = [
    { Indicador: "Total de utilizadores", Valor: users.length },
    { Indicador: "Passageiros", Valor: users.filter((u) => u.tipo === "passageiro").length },
    { Indicador: "Motoristas", Valor: users.filter((u) => u.tipo === "motorista").length },
    { Indicador: "Cobradores", Valor: users.filter((u) => u.tipo === "cobrador").length },
    { Indicador: "Gestores", Valor: users.filter((u) => u.tipo === "gestor").length },
    {
      Indicador: "Pendentes de aprovação",
      Valor: users.filter((u) => u.status === "pendente_aprovacao").length,
    },
    { Indicador: "Bloqueados", Valor: users.filter((u) => u.status === "inativo").length },
    { Indicador: "Exportado em", Valor: new Date().toLocaleString("pt-PT") },
  ];

  const workbook = XLSX.utils.book_new();

  const folhaResumo = XLSX.utils.json_to_sheet(resumo);
  folhaResumo["!cols"] = ajustarColunas(resumo);
  XLSX.utils.book_append_sheet(workbook, folhaResumo, "Resumo");

  const folhaUsers = XLSX.utils.json_to_sheet(linhas);
  folhaUsers["!cols"] = ajustarColunas(linhas);
  XLSX.utils.book_append_sheet(workbook, folhaUsers, "Utilizadores");

  return guardarEPartilhar(
    workbook,
    `TaxiViana_Utilizadores_${formatarDataCurta(new Date())}.xlsx`
  );
}

const TRIP_STATUS_LABEL: Record<string, string> = {
  waiting: "À espera",
  driver_on_the_way: "Táxi a caminho",
  arrived: "Na paragem",
  passenger_onboard: "A bordo",
  started: "Em viagem",
  in_progress: "Em viagem",
  completed: "Concluída",
  cancelled: "Cancelada",
};

/** Exporta o relatório de corridas de um período para Excel. */
export async function exportarCorridas(trips: any[], periodo: Periodo): Promise<string> {
  const concluidas = trips.filter((t) => String(t.status).toLowerCase() === "completed");
  const canceladas = trips.filter((t) => String(t.status).toLowerCase() === "cancelled");
  const receita = concluidas.reduce(
    (total, t) => total + Number(t.tarifaKzs ?? t.estimatedCost ?? 0),
    0
  );

  const linhas = trips.map((t) => ({
    Data: formatarData(t.createdAt),
    Origem: t.originStopName || "",
    Destino: t.destinationStopName || "",
    Passageiro: t.passengerNome || "",
    Motorista: t.driverNome || "",
    Cobrador: t.conductorNome || "",
    Viatura: t.vehicleMatricula || "",
    "Tarifa (Kz)": Number(t.tarifaKzs ?? t.estimatedCost ?? 0),
    Pagamento: t.metodoPagamento === "express" ? "Multicaixa Express" : "Dinheiro",
    "Estado pagamento": t.statusPagamento === "pago" ? "Pago" : "Pendente",
    Estado: TRIP_STATUS_LABEL[String(t.status).toLowerCase()] || t.status || "",
    Avaliação: t.rating || "",
    "Dia operacional": t.serviceDayId || "",
  }));

  // Receita agregada por rota — a leitura mais útil para a gestão.
  const porRota: Record<string, { rota: string; corridas: number; receita: number }> = {};
  concluidas.forEach((t) => {
    const rota = `${t.originStopName || "Origem"} - ${t.destinationStopName || "Destino"}`;
    if (!porRota[rota]) porRota[rota] = { rota, corridas: 0, receita: 0 };
    porRota[rota].corridas += 1;
    porRota[rota].receita += Number(t.tarifaKzs ?? t.estimatedCost ?? 0);
  });

  const linhasRota = Object.values(porRota)
    .sort((a, b) => b.receita - a.receita)
    .map((r) => ({
      Rota: r.rota,
      Corridas: r.corridas,
      "Receita (Kz)": r.receita,
      "Tarifa média (Kz)": Math.round(r.receita / Math.max(1, r.corridas)),
    }));

  // Receita por motorista.
  const porMotorista: Record<string, { nome: string; corridas: number; receita: number }> = {};
  concluidas.forEach((t) => {
    const nome = t.driverNome || "Sem motorista";
    if (!porMotorista[nome]) porMotorista[nome] = { nome, corridas: 0, receita: 0 };
    porMotorista[nome].corridas += 1;
    porMotorista[nome].receita += Number(t.tarifaKzs ?? t.estimatedCost ?? 0);
  });

  const linhasMotorista = Object.values(porMotorista)
    .sort((a, b) => b.receita - a.receita)
    .map((m) => ({
      Motorista: m.nome,
      Corridas: m.corridas,
      "Receita (Kz)": m.receita,
    }));

  const resumo = [
    { Indicador: "Período", Valor: periodo.etiqueta },
    {
      Indicador: "Intervalo",
      Valor: periodo.inicio
        ? `${formatarDataCurta(periodo.inicio)} a ${formatarDataCurta(periodo.fim)}`
        : "Todo o histórico",
    },
    { Indicador: "Total de corridas", Valor: trips.length },
    { Indicador: "Concluídas", Valor: concluidas.length },
    { Indicador: "Canceladas", Valor: canceladas.length },
    { Indicador: "Receita total (Kz)", Valor: receita },
    {
      Indicador: "Tarifa média (Kz)",
      Valor: concluidas.length ? Math.round(receita / concluidas.length) : 0,
    },
    { Indicador: "Rotas distintas", Valor: linhasRota.length },
    { Indicador: "Exportado em", Valor: new Date().toLocaleString("pt-PT") },
  ];

  const workbook = XLSX.utils.book_new();

  const folhaResumo = XLSX.utils.json_to_sheet(resumo);
  folhaResumo["!cols"] = ajustarColunas(resumo);
  XLSX.utils.book_append_sheet(workbook, folhaResumo, "Resumo");

  if (linhasRota.length > 0) {
    const folhaRotas = XLSX.utils.json_to_sheet(linhasRota);
    folhaRotas["!cols"] = ajustarColunas(linhasRota);
    XLSX.utils.book_append_sheet(workbook, folhaRotas, "Por Rota");
  }

  if (linhasMotorista.length > 0) {
    const folhaMotoristas = XLSX.utils.json_to_sheet(linhasMotorista);
    folhaMotoristas["!cols"] = ajustarColunas(linhasMotorista);
    XLSX.utils.book_append_sheet(workbook, folhaMotoristas, "Por Motorista");
  }

  const folhaCorridas = XLSX.utils.json_to_sheet(linhas);
  folhaCorridas["!cols"] = ajustarColunas(linhas);
  XLSX.utils.book_append_sheet(workbook, folhaCorridas, "Corridas");

  return guardarEPartilhar(
    workbook,
    `TaxiViana_Corridas_${periodo.tipo}_${formatarDataCurta(new Date())}.xlsx`
  );
}
