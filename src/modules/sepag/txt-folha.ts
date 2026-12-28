import { permitido, rubrica, type Linha } from "./dominio";

export class ErroFolha extends Error {}
export function gerarTxtFolha(
  linhas: Linha[],
  vinculos: { matricula: string; seqdep: number | null }[],
  competencia: string,
  chave: string,
  operacao: "I" | "S",
) {
  const [ano, mes] = competencia.split("-");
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
    const { matricula, total } = l.memoria;
    const mat = matricula.toUpperCase();
    const codigo = l.folha?.rubrica;
    if (
      !permitido("exportar", l) ||
      l.memoria.competencia !== competencia ||
      l.folha?.chave !== chave ||
      !codigo ||
      !/^\d{6}$/.test(String(codigo)) ||
      codigo !== rubrica(competencia, chave) ||
      !total ||
      !Number.isSafeInteger(total) ||
      total < 0 ||
      !/^[a-zA-Z0-9][a-zA-Z0-9./_-]*$/.test(matricula)
    )
      throw new ErroFolha(
        "Há lançamento inválido ou bloqueado. Confira os dados antes de exportar.",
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
    const valor =
      Math.floor(total / 100) + "," + String(total % 100).padStart(2, "0");
    registros.push(
      [matricula, seq, codigo, valor, ano, Number(mes), operacao].join("\t"),
    );
  }
  // Todo o layout é ASCII, exceto Ê (0xCA em Windows-1252 e Latin-1).
  return Buffer.from(registros.join("\r\n") + "\r\n", "latin1");
}
