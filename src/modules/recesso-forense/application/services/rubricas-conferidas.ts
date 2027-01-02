import type { Prisma } from "@/generated/prisma/client";
import {
  comporRubricas,
  conferirFonte,
  ordenarRubricas,
  valoresVigentes,
} from "@/modules/sepag/bases";
import type { Memoria } from "@/modules/sepag/dominio";
import type { BaseFolha } from "./folha-recesso";

type Dia = {
  servidorId: string;
  dataConvocacao: Date;
  escolha: string | null;
  convocacao: { numeroPortaria: string };
};

// Só a composição efetiva é devolvida à interface. Eventos, autores, justificativas
// e versões anteriores da conferência permanecem restritos à Central.
export async function rubricasConferidas(
  db: Pick<Prisma.TransactionClient, "eventoSepag">,
  orgaoId: string,
  recessoId: string,
  dias: Dia[],
  consulta: Promise<Map<string, BaseFolha | null>>,
) {
  const grupos = new Map<string, Dia[]>();
  for (const d of dias) {
    if (d.escolha !== "PECUNIA") continue;
    const chave =
      d.servidorId + ":" + d.dataConvocacao.toISOString().slice(0, 7);
    const grupo = grupos.get(chave) ?? [];
    grupo.push(d);
    grupos.set(chave, grupo);
  }
  const bases = await consulta;
  for (const base of bases.values()) if (base) ordenarRubricas(base);
  if (!grupos.size) return bases;
  const eventos = await db.eventoSepag.findMany({
    where: {
      orgaoId,
      recessoId,
      servidorId: {
        in: [...new Set(Array.from(grupos.values(), (g) => g[0].servidorId))],
      },
    },
    distinct: ["servidorId", "competencia"],
    orderBy: [
      { servidorId: "asc" },
      { competencia: "asc" },
      { versao: "desc" },
    ],
    select: {
      servidorId: true,
      competencia: true,
      estado: true,
      lote: true,
      memoria: true,
    },
  });
  for (const e of eventos) {
    const chave = e.servidorId + ":" + e.competencia;
    const grupo = grupos.get(chave);
    const base = bases.get(chave);
    if (!grupo || !base || (!e.lote && e.estado !== "CONFERIDO")) continue;
    const ajustes = (e.memoria as unknown as Memoria)?.ajustes;
    if (!ajustes) continue;
    const datas = grupo.map((d) => d.dataConvocacao.toISOString().slice(0, 10));
    if (
      !conferirFonte(ajustes.original, base) ||
      new Set(datas).size !== datas.length ||
      Object.entries(ajustes.dias).some(
        ([data, a]) =>
          grupo[datas.indexOf(data)]?.convocacao.numeroPortaria !== a.portaria,
      )
    ) {
      // Não substituir um ajuste confirmado por valores de outra origem.
      bases.delete(chave);
      continue;
    }
    const mensal = comporRubricas(base, ajustes.mensal);
    mensal.descricao += " · Base conferida pela SEPAG";
    if (base.porDia || Object.keys(ajustes.dias).length) {
      mensal.porDia = {};
      for (const data of datas) {
        const excecao = ajustes.dias[data];
        const vigente = base.porDia?.[data] ?? base;
        const efetiva = comporRubricas(
          vigente,
          excecao?.valores ?? valoresVigentes(base, ajustes.mensal, data),
          excecao?.fixo,
        );
        efetiva.descricao +=
          excecao?.fixo != null
            ? " · Base fixa informada pela SEPAG"
            : excecao
              ? " · Rubricas do dia conferidas pela SEPAG"
              : " · Base conferida pela SEPAG";
        mensal.porDia[data] = efetiva;
      }
    }
    bases.set(chave, mensal);
  }
  return bases;
}
