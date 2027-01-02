import { cache } from "react";
import { obterPoliticaFinanceira } from "@/modules/horas-extras/application/services/calcular-autorizacao-horas-extras.service";
import type { RegraRecesso } from "./folha-recesso";

export const regraFinanceiraRecesso = cache(
  async (
    orgaoId: string,
    unidadeId: string | null | undefined,
    competencia: string,
  ): Promise<RegraRecesso | null> => {
    if (!unidadeId) return null;
    try {
      const politica = await obterPoliticaFinanceira({
        orgaoId,
        unidadeId,
        competencia,
      });
      const regras = politica.rateRules.filter((r) => r.dayType === "RECESSO");
      const percentual = Number(regras[0]?.ratePercent);
      const divisorMinutos = politica.divisorMinutes;
      if (
        regras.length !== 1 ||
        !Number.isFinite(percentual) ||
        percentual < 0 ||
        !Number.isSafeInteger(divisorMinutos) ||
        divisorMinutos <= 0
      )
        return null;
      return { percentual, divisorMinutos };
    } catch {
      return null;
    }
  },
);
