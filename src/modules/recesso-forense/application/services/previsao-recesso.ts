import { rubricasHorasExtrasSarh } from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
import type { BaseFolha } from "./folha-recesso";
import { obterPoliticaFinanceira } from "@/modules/horas-extras/application/services/calcular-autorizacao-horas-extras.service";
import { calcularValorHorasExtras } from "@/modules/horas-extras/application/services/calcular-valor-horas-extras.service";
import type { MesRecesso } from "./fechamento-recesso";

export async function basesPrevisao(
  orgaoId: string,
  grupos: Map<
    string,
    {
      dataConvocacao: Date;
      servidor: {
        orgaoId: string | null;
        matricula: string;
      };
    }[]
  >,
) {
  const meses = new Map<string, Map<string, string>>();
  const bases = new Map<string, BaseFolha | null>();
  for (const [key, [dia]] of grupos) {
    if (dia.servidor.orgaoId !== orgaoId) continue;
    const mes = dia.dataConvocacao.toISOString().slice(0, 7);
    const pessoas = meses.get(mes) ?? new Map<string, string>();
    pessoas.set(dia.servidor.matricula.trim().toUpperCase(), key);
    meses.set(mes, pessoas);
  }
  for (const [competencia, pessoas] of meses) {
    const matriculas = [...pessoas.keys()];
    for (let i = 0; i < matriculas.length; i += 250) {
      const lote = matriculas.slice(i, i + 250);
      try {
        const linhas = await rubricasHorasExtrasSarh(
          orgaoId,
          competencia,
          lote,
        );
        for (const matricula of lote) bases.set(pessoas.get(matricula)!, null);
        for (const linha of linhas) {
          const key = pessoas.get(linha.matricula.trim());
          if (!key) continue;
          const base: BaseFolha = bases.get(key) ?? {
            competencia,
            descricao: linha.folha,
            centavos: 0,
            rubricas: [],
          };
          const centavos = Math.round(linha.valor * 100);
          base.rubricas.push({
            codigo: linha.codigo,
            descricao: linha.descricao,
            centavos,
          });
          base.centavos += centavos;
          bases.set(key, base);
        }
      } catch {
        // Um lote indisponível não deve impedir a consulta dos pontos.
        console.warn("SARH indisponível para a base 114050", competencia);
      }
    }
  }
  return bases;
}

export async function previsao(
  r: MesRecesso,
  orgaoId: string,
  base: BaseFolha | null | undefined,
  lotacao?: string,
) {
  const { pecunia } = r.resumo;
  if (!pecunia.length) return 0;
  const competencia = pecunia[0].data.slice(0, 7);
  try {
    if (!base || base.competencia !== competencia || base.centavos <= 0)
      return null;
    const vigenciasRemuneratorias = [
      {
        id: `SARH:114050:${competencia}`,
        inicio: `${competencia}-01`,
        fim: `${competencia}-31`,
        remuneracaoBaseCentavos: base.centavos,
        origem: "SARH" as const,
      },
    ];
    const grupos = new Map<string, typeof pecunia>();
    for (const d of pecunia) {
      const unidade =
        r.escala.find(
          (e) => e.dataConvocacao.toISOString().slice(0, 10) === d.data,
        )?.convocacao.unidadeId ?? lotacao;
      if (!unidade) return null;
      grupos.set(unidade, [...(grupos.get(unidade) ?? []), d]);
    }
    let valor = 0;
    for (const [unidadeId, dias] of grupos) {
      const politica = await obterPoliticaFinanceira({
        orgaoId,
        unidadeId,
        competencia,
      });
      valor += calcularValorHorasExtras({
        vigenciasRemuneratorias,
        divisorMinutos: politica.divisorMinutes,
        regrasFinanceiras: politica.rateRules.map((r) => ({
          tipoDia: r.dayType,
          percentual: Number(r.ratePercent),
        })),
        horasReconhecidas: dias.map((d) => ({
          data: d.data,
          minutos: d.valido,
          tipoDia: "RECESSO",
        })),
      }).totalCentavos;
    }
    return valor;
  } catch {
    return null;
  }
}

// A prévia em aberto é somada aos dias já apurados. Não envia a base salarial
// nem as rubricas ao relógio do navegador.
export async function taxaRecessoPorSegundo(
  orgaoId: string,
  unidadeId: string | undefined | null,
  data: string,
  base: BaseFolha | null | undefined,
) {
  const competencia = data.slice(0, 7);
  if (
    !unidadeId ||
    !base ||
    base.competencia !== competencia ||
    base.centavos <= 0
  )
    return null;
  try {
    const politica = await obterPoliticaFinanceira({
      orgaoId,
      unidadeId,
      competencia,
    });
    const regras = politica.rateRules.filter((r) => r.dayType === "RECESSO");
    const percentual = Number(regras[0]?.ratePercent);
    if (
      regras.length !== 1 ||
      !Number.isFinite(percentual) ||
      percentual < 0 ||
      !Number.isSafeInteger(politica.divisorMinutes) ||
      politica.divisorMinutes <= 0
    )
      return null;
    return (
      (base.centavos * (100 + percentual)) / (6000 * politica.divisorMinutes)
    );
  } catch {
    return null;
  }
}
