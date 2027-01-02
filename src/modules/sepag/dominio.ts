import { converterExcedente } from "@/modules/recesso-forense/application/services/limite-pecunia";
import type { LinhaFolha } from "@/modules/recesso-forense/application/services/folha-recesso";
import type { Ajustes } from "./bases";

export function resumoHoras(m: Memoria, ponto?: Linha["ponto"]) {
  const soma = (campo: "minutos" | "previsto") =>
    m.dias.reduce((s, d) => s + d[campo], 0);
  const limite = converterExcedente(
    m.dias.reduce((s, d) => s + (d.escolha === "PECUNIA" ? d.minutos : 0), 0),
  );
  return {
    real: m.dias.reduce((s, d) => s + (ponto?.[d.data] ?? d.trabalhado), 0),
    excessoDiario: m.dias.reduce(
      (s, d) => s + Math.max(0, (ponto?.[d.data] ?? d.trabalhado) - d.previsto),
      0,
    ),
    previsto: soma("previsto"),
    valido: soma("minutos"),
    folgas: m.folgas,
    limite,
    diasFolga: m.folgasComAdicional + limite.folgas,
  };
}
export const somenteFolgas = (m: Memoria) =>
  m.dias?.length > 0 && m.dias.every((d) => d.escolha === "FOLGA");

export { rubricaIR } from "./irrf";
export function estimativaTeste(l: Linha) {
  const m = l.memoria;
  if (
    m.revisao !== "PREVIA" ||
    l.lote ||
    l.alerta ||
    !m.base ||
    m.conflitoBase ||
    new Set(m.dias.map((d) => d.data)).size !== m.dias.length
  )
    return null;
  let soma = 0;
  for (const d of m.dias) {
    if (d.escolha === "FOLGA" || d.minutos <= 0) continue;
    if (d.valor === null || !Number.isSafeInteger(d.valor) || d.valor < 0)
      return null;
    soma += d.valor;
  }
  return soma > 0 ? soma : null;
}
export const estados = {
  AGUARDANDO: "A conferir",
  PENDENTE: "Pendência",
  CONFERIDO: "Conferido",
  CONFIRMADO: "Confirmado",
  DIVERGENTE: "Divergência",
  CONCILIADO: "Conciliado",
};
export type Estado = keyof typeof estados;
export type Memoria = LinhaFolha & {
  ajustes?: Ajustes;
  conflitoBase?: boolean;
  competencia: string;
  percentual: number;
  norma: string;
  homologacao: string;
  aceite: string;
  revisao: string;
};
export type Folha = {
  descricao?: string;
  pagamento?: string;
  chave: string;
  rubrica: number;
  processo: string;
  empenho: string;
};
export type Registro = {
  matricula: string;
  etapa: string;
  chave: string;
  rubrica: number;
  valor: number | null;
  sequencia: number;
  ano: number | null;
  mes: number | null;
};
export type Resultado = {
  mensagem: string;
  registros: Registro[];
  ok: boolean;
};
export type Linha = {
  ponto?: Record<string, number>;
  id: string;
  estado: Estado;
  versao: number;
  resumo: string;
  memoria: Memoria;
  alerta: string;
  lote: string | null;
  folha: Folha | null;
  historico: {
    autor: string;
    data: string;
    estado: Estado;
    motivo: string | null;
    resultado: Resultado | null;
  }[];
};
export type Acao =
  | "cancelarConferencia"
  | "desconfirmar"
  | "conferir"
  | "pendencia"
  | "confirmar"
  | "conciliar"
  | "exportar";
export const permissao = (acao: Acao | "consultar" | "ajustar-base") =>
  "sepag:" +
  (acao === "pendencia" || acao === "cancelarConferencia"
    ? "conferir"
    : acao === "desconfirmar"
      ? "confirmar"
      : acao) +
  ":seccional";

export const avisoReversao =
  "A reversão vale somente no SECP. Se os valores já foram importados, exclua os lançamentos correspondentes diretamente no SARH antes de importar novamente.";

export function mascararFolha(valor: string) {
  return valor
    .replace(/\D/g, "")
    .slice(0, 8)
    .replace(/^(\d{2})(\d)/, "$1/$2")
    .replace(/^(\d{2}\/\d{4})(\d)/, "$1-$2");
}
export function chaveSarh(valor: string) {
  const partes = /^(\d{2})\/(\d{4})-(\d{2})$/.exec(valor);
  if (!partes) return "";
  const chave = partes[2] + "-" + partes[1] + "-" + partes[3];
  const data = new Date(chave + "T00:00:00Z");
  return Number.isFinite(data.getTime()) && data.toISOString().startsWith(chave)
    ? chave
    : "";
}
export function folhaSarh(chave: string) {
  const [ano, mes, numero] = chave.split("-");
  return mes + "/" + ano + "-" + numero;
}
export const origem = (m: Memoria) =>
  (m.ajustes?.original ?? m.base)?.rubricas.some((r) => r.codigo === 990089);
export function bloqueio(m: Memoria) {
  if (m.conflitoBase)
    return "A origem dos ajustes mudou. Revise e restaure a base antes de conferir.";
  if (!m.base || m.base.competencia !== m.competencia || m.base.centavos <= 0)
    return "Base SARH ausente ou inconsistente";
  if (
    !Number.isSafeInteger(m.total) ||
    !m.total ||
    m.total < 0 ||
    m.dias.some((d) => d.escolha === "PECUNIA" && d.minutos <= 0)
  )
    return "Verifique os dias sem horas válidas";
  if (new Set(m.dias.map((d) => d.data)).size !== m.dias.length)
    return "Data repetida em convocações";
  return "";
}
export function permitido(a: Acao, l: Linha) {
  if (somenteFolgas(l.memoria)) return false;
  if (a === "cancelarConferencia") return !l.lote && l.estado === "CONFERIDO";
  if (a === "desconfirmar")
    return (
      !!l.lote &&
      !!l.folha &&
      ["CONFIRMADO", "DIVERGENTE", "CONCILIADO"].includes(l.estado)
    );
  if (a === "exportar")
    return (
      !!l.lote &&
      !l.alerta &&
      l.estado !== "DIVERGENTE" &&
      (!l.memoria.dias?.length ||
        l.memoria.minPecunia === resumoHoras(l.memoria).limite.pagos)
    );
  if (a === "conciliar") return !!l.lote;
  if (l.lote) return false;
  if (a === "pendencia") return true;
  return (
    !l.alerta &&
    (a === "confirmar" ? l.estado === "CONFERIDO" : l.estado !== "CONFERIDO")
  );
}
export function rubrica(competencia: string, chave: string) {
  if (!chave || chave.slice(0, 7) < competencia) return 0;
  return chave.slice(0, 4) === competencia.slice(0, 4) ? 114050 : 161094;
}
export function comparar(
  m: Memoria,
  f: Folha,
  registros: Registro[],
): Resultado {
  const resposta = (mensagem: string, ok = false) => ({
    mensagem,
    registros,
    ok,
  });
  if (!registros.length) return resposta("Sem lançamento no SARH");
  if (registros.some((r) => r.chave !== f.chave))
    return resposta("Possível duplicidade em outra folha de recesso");
  if (
    registros.some(
      (r) =>
        r.rubrica !== f.rubrica ||
        r.matricula !== m.matricula.trim().toUpperCase() ||
        (r.ano != null && r.ano !== +m.competencia.slice(0, 4)) ||
        (r.mes != null && r.mes !== +m.competencia.slice(5)),
    )
  )
    return resposta("Referência ou rubrica incompatível");
  const digitado = registros.filter((r) => r.etapa === "Digitação");
  const ficha = registros.filter((r) => r.etapa === "Ficha");
  if (digitado.length > 1 || ficha.length > 1)
    return resposta("Múltiplos lançamentos para a matrícula");
  if (registros.some((r) => r.valor !== m.total))
    return resposta("Valor divergente");
  if (!digitado.length || !ficha.length)
    return resposta("Falta digitação ou ficha financeira");
  if (digitado[0].sequencia !== ficha[0].sequencia)
    return resposta("Sequenciais diferentes");
  return resposta("Digitação e ficha financeira conferem", true);
}
