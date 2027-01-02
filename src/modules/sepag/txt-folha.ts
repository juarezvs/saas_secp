import { calcularIR } from "./irrf";
import {
  rubricaIR,
  estimativaTeste,
  permitido,
  rubrica,
  type Linha,
} from "./dominio";

export class ErroFolha extends Error {}
export function gerarTxtFolha(
  linhas: Linha[],
  vinculos: { matricula: string; seqdep: number | null }[],
  competencia: string,
  chave: string,
  operacao: "I" | "S",
  pagamento: string,
  teste = false,
  nm = 1,
) {
  const [ano, mes] = competencia.split("-");
  const ir = rubricaIR(competencia, pagamento);
  if (!ir)
    throw new ErroFolha(
      "Informe o mês de pagamento a partir da competência trabalhada.",
    );
  if (
    !linhas.length ||
    !/^\d{4}-(01|12)$/.test(competencia) ||
    !["I", "S"].includes(operacao)
  )
    throw new ErroFolha("Confira a competência, os lançamentos e a operação.");
  const cadastro = new Map<string, number | null>();
  for (const v of vinculos) {
    const mat = v.matricula.trim().toUpperCase();
    cadastro.set(mat, cadastro.has(mat) ? null : v.seqdep);
  }
  const vistos = new Set<string>();
  const registros = ["MAT\tSEQDEP\tRUBRICA\tVALOR\tANO\tMÊS\tSUBSTITUIR"];
  for (const l of linhas) {
    const { matricula } = l.memoria;
    const total = teste ? estimativaTeste(l) : l.memoria.total;
    const mat = matricula.toUpperCase();
    const codigo = teste ? rubrica(competencia, pagamento) : l.folha?.rubrica;
    if (
      (!teste &&
        (!permitido("exportar", l) ||
          l.folha?.chave !== chave ||
          codigo !== rubrica(competencia, l.folha.pagamento ?? chave))) ||
      l.memoria.competencia !== competencia ||
      !codigo ||
      !/^\d{6}$/.test(String(codigo)) ||
      !total ||
      !Number.isSafeInteger(total) ||
      total < 0 ||
      !/^[a-zA-Z0-9][a-zA-Z0-9./_-]*$/.test(matricula)
    )
      throw new ErroFolha(
        "Há lançamento inválido ou bloqueado. Confira os dados antes de exportar.",
      );
    if (codigo !== rubrica(competencia, pagamento))
      throw new ErroFolha(
        "O exercício de pagamento difere do lote confirmado. Confira a folha de destino.",
      );
    if (vistos.has(mat))
      throw new ErroFolha(
        "Matrícula repetida na competência: " + matricula + ".",
      );
    vistos.add(mat);
    const seq = cadastro.get(mat);
    if (seq == null || !Number.isSafeInteger(seq) || seq < 0)
      throw new ErroFolha(
        "SEQDEP ausente, inválido ou ambíguo para " +
          matricula +
          ". Confira o cadastro de Servidores na folha de destino.",
      );
    function incluir(cod: number, centavos: number) {
      const valor =
        Math.floor(centavos / 100) +
        "," +
        String(centavos % 100).padStart(2, "0");
      registros.push(
        [matricula, seq, cod, valor, ano, Number(mes), operacao].join("\t"),
      );
    }
    incluir(codigo, total);
    try {
      const calculo = calcularIR(total, competencia, pagamento, nm);
      if (calculo.incluirIR) incluir(ir, calculo.imposto);
    } catch (e) {
      if (e instanceof RangeError) throw new ErroFolha(e.message);
      throw e;
    }
  }
  // Todo o layout é ASCII, exceto Ê (0xCA em Windows-1252 e Latin-1).
  return Buffer.from(registros.join("\r\n") + "\r\n", "latin1");
}
