import Link from "next/link";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import { ativos } from "../../application/services/intervalo-recesso";
import { AtualizacaoRecesso } from "./atualizacao-recesso";
import { PainelSepag, type LinhaSepag } from "./painel-sepag";

export async function AcompanhamentoSepag({
  id,
  orgaoId,
  ano,
  conferencia,
}: {
  id: string;
  orgaoId: string;
  ano: number;
  conferencia: boolean;
}) {
  const pessoa = {
    select: {
      id: true,
      nomeFuncional: true,
      matricula: true,
      usuario: { select: { nome: true } },
    },
  };
  const [dias, homologacoes] = await Promise.all([
    prisma.convocadoRecesso.findMany({
      where: { ...ativos, recessoId: id, servidor: { orgaoId } },
      select: {
        dataConvocacao: true,
        servidor: pessoa,
        chefia: pessoa,
        convocacao: { select: { chefiaResponsavel: pessoa } },
        status: true,
        escolha: true,
        minutosTrabalhados: true,
      },
    }),
    prisma.homologacaoRecesso.findMany({
      where: { recessoId: id },
      select: { servidorId: true, mesReferencia: true, status: true },
    }),
  ]);
  const fluxos = new Map(
    homologacoes.map((h) => [h.servidorId + "/" + h.mesReferencia, h.status]),
  );
  const linhas = new Map<string, LinhaSepag>();
  for (const dia of dias) {
    const mes = dia.dataConvocacao.getUTCMonth() + 1;
    const chave = dia.servidor.id + "/" + mes;
    const status = fluxos.get(chave);
    const chefe = dia.chefia ?? dia.convocacao.chefiaResponsavel;
    const chefia = chefe
      ? nomeServidor(chefe) + " · " + chefe.matricula
      : "Sem chefia";
    const linha: LinhaSepag = linhas.get(chave) ?? {
      chave,
      mes,
      chefia,
      nome: nomeServidor(dia.servidor),
      matricula: dia.servidor.matricula,
      etapa:
        status === "PENDENTE"
          ? "chefia"
          : status === "HOMOLOGADO"
            ? "secad"
            : status === "ACEITO_SECAD"
              ? "semPagamento"
              : "envio",
      devolvido: status === "DEVOLVIDO",
    };
    if (linha.chefia !== chefia) linha.chefia = "Chefias divergentes";
    if (
      !conferencia &&
      status === "ACEITO_SECAD" &&
      dia.status === "ACEITO_SECAD" &&
      dia.escolha === "PECUNIA" &&
      dia.minutosTrabalhados > 0
    )
      linha.etapa = "folha";
    linhas.set(chave, linha);
  }
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Acompanhamento da SEPAG</h2>
        <div className="flex items-center gap-4 text-sm">
          <Link
            className="font-semibold underline"
            href={`/recesso-forense/${id}/folha`}
          >
            Abrir folha
          </Link>
          <AtualizacaoRecesso />
        </div>
      </header>
      {conferencia && (
        <p role="status">
          Recesso em conferência. O envio dos espelhos está suspenso.
        </p>
      )}
      <PainelSepag ano={ano} linhas={Array.from(linhas.values())} />
    </section>
  );
}
