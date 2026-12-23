import { ContrachequeSarhRemuneracaoProvider } from "@/modules/horas-extras/infrastructure/integrations/contracheque-remuneracao.provider";
import { obterPoliticaFinanceira } from "@/modules/horas-extras/application/services/calcular-autorizacao-horas-extras.service";
import { calcularValorHorasExtras } from "@/modules/horas-extras/application/services/calcular-valor-horas-extras.service";
import type { MesRecesso } from "./fechamento-recesso";

export async function previsao(
  r: MesRecesso,
  orgaoId: string,
  lotacao?: string,
) {
  const { pecunia } = r.resumo;
  if (!pecunia.length) return 0;
  const competencia = pecunia[0].data.slice(0, 7);
  try {
    const vigenciasRemuneratorias =
      await new ContrachequeSarhRemuneracaoProvider().obterVigenciasRemuneratorias(
        { orgaoId, servidorId: r.chave.servidorId, competencia },
      );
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
