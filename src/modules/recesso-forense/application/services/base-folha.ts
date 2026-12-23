import {
  buscarContrachequeSarh,
  listarHistoricoContrachequeSarh,
} from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
import type { BaseFolha } from "./folha-recesso";
import type { ContrachequeRubrica } from "@/modules/contracheque/domain/contracheque.types";
export function calcularBase(rubricas: ContrachequeRubrica[]) {
  const nome = (s: string) => s.toUpperCase().replace(/\s/g, "");
  const bruto = rubricas.find(
    (r) => nome(r.descricao) === "BRUTO" && r.valor > 0,
  );
  const itens = rubricas
    .filter(
      (r) =>
        r.tipo.toUpperCase() === "R" &&
        r.valor > 0 &&
        !["BRUTO", "DESCONTO", "DESCONTOS", "LIQUIDO", "LÍQUIDO"].includes(
          nome(r.descricao),
        ),
    )
    .map((r) => ({
      codigo: r.codigo,
      descricao: r.descricao,
      centavos: Math.round(r.valor * 100),
    }));
  return {
    centavos: bruto
      ? Math.round(bruto.valor * 100)
      : itens.reduce((s, r) => s + r.centavos, 0),
    rubricas: itens,
  };
}
export async function baseSarh(
  orgaoId: string,
  matricula: string,
  competencia: string,
): Promise<BaseFolha | null> {
  try {
    const docs = await listarHistoricoContrachequeSarh({
      orgaoId,
      matricula,
      competencia,
    });
    const prioridade = (d: (typeof docs)[number]) =>
      Number(/ORDIN/i.test(d.descricao) || d.sequdepe === 1);
    const doc = docs.sort(
      (a, b) =>
        +b.chaveFolha - +a.chaveFolha ||
        prioridade(b) - prioridade(a) ||
        a.sequpa - b.sequpa,
    )[0];
    if (!doc) return null;
    const dados = await buscarContrachequeSarh({
      orgaoId,
      matricula,
      competencia: doc.competencia,
      documentoId: doc.id,
    });
    if (!dados) return null;
    const base = calcularBase(dados.rubricas);
    return base.centavos > 0
      ? { ...base, competencia: doc.competencia, descricao: doc.descricao }
      : null;
  } catch {
    return null;
  }
}
