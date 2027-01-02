import type { Prisma } from "@/generated/prisma/client";
import { resolverFusoHorarioServidorNoBanco } from "@/modules/servidores/application/services/fuso-horario-servidor.service";
import { apurarRecesso, chefiaDoMes, periodo } from "./apuracao-recesso";

import { ativos } from "./intervalo-recesso";
type Db = Prisma.TransactionClient;
export { ativos };
export async function carregarMes(
  db: Db,
  servidorId: string,
  ano: number,
  mes: number,
  recessoId?: string,
) {
  if (mes !== 1 && mes !== 12) return null;
  const intervalo = periodo(ano, mes);
  const escala = await db.convocadoRecesso.findMany({
    where: { ...ativos, servidorId, recessoId, dataConvocacao: intervalo },
    include: { convocacao: true, recesso: { select: { emConferencia: true } } },
    orderBy: { dataConvocacao: "asc" },
  });
  if (!escala.length) return null;
  if (escala.some((d) => d.recesso.emConferencia))
    throw new Error(
      "Recesso em conferência. Aguarde a liberação antes de enviar a frequência desta competência.",
    );
  const id = escala[0].recessoId;
  const chefiaId = chefiaDoMes(escala);
  if (
    !chefiaId ||
    chefiaId === servidorId ||
    escala.some((d) => d.recessoId !== id) ||
    new Set(escala.map((d) => +d.dataConvocacao)).size !== escala.length
  )
    throw new Error(
      "Regularize as datas e a chefia da convocação do recesso antes do envio.",
    );
  const pontos = await db.apuracaoDiaria.findMany({
    where: { servidorId, dataReferencia: intervalo },
    select: {
      dataReferencia: true,
      minutosTrabalhados: true,
      primeiraEntrada: true,
      ultimaSaida: true,
    },
  });
  const timeZone = await resolverFusoHorarioServidorNoBanco({ servidorId }, db);
  const resumo = apurarRecesso(
    ano,
    mes,
    escala,
    pontos,
    new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date()),
  );
  return {
    escala,
    chefiaId,
    resumo,
    intervalo,
    chave: { recessoId: id, servidorId, mesReferencia: mes },
  };
}
export type MesRecesso = NonNullable<Awaited<ReturnType<typeof carregarMes>>>;
export async function gravarResumo(
  db: Db,
  r: MesRecesso,
  usuarioId: string,
  observacaoServidor?: string,
  conferir = false,
) {
  const { escala, resumo, chave } = r;
  if (escala.some((d) => d.recesso.emConferencia))
    throw new Error("Recesso em conferência.");
  const where = { recessoId_servidorId_mesReferencia: chave };
  const anterior = await db.homologacaoRecesso.findUnique({ where });
  if (anterior && ["HOMOLOGADO", "ACEITO_SECAD"].includes(anterior.status))
    return anterior;
  if (!conferir && anterior?.status === "PENDENTE") return anterior;
  if (escala.some((d) => d.escolha === "PENDENTE"))
    throw new Error("Escolha pecúnia ou folga antes de enviar o recesso.");
  const dados = {
    totalDiasConvocados: escala.length,
    diasPecunia: resumo.pecunia.length,
    diasFolga: resumo.folgas,
    minutosTrabalhados: resumo.valido,
    observacaoServidor,
  };
  if (conferir && anterior?.status !== "PENDENTE")
    throw new Error("O recesso não aguarda homologação.");
  const h = await db.homologacaoRecesso.upsert({
    where,
    create: { ...chave, ...dados },
    update: {
      ...dados,
      status: "PENDENTE",
      observacaoChefia: null,
      observacaoSecad: null,
    },
  });
  for (const dia of escala) {
    const minutosTrabalhados = resumo.dias.find(
      (d) => d.data === dia.dataConvocacao.toISOString().slice(0, 10),
    )!.valido;
    await db.convocadoRecesso.update({
      where: { id: dia.id, atualizadoEm: dia.atualizadoEm },
      data: {
        chefiaId: r.chefiaId,
        minutosTrabalhados,
        ...(!conferir
          ? {
              status: "FECHADO",
              fechadoPorUsuarioId: usuarioId,
              fechadoEm: new Date(),
            }
          : {}),
      },
    });
    await db.espelhoRecesso.updateMany({
      where: { convocadoId: dia.id },
      data: { minutosTrabalhados, status: "FECHADO" },
    });
  }
  await db.auditoriaEvento.create({
    data: {
      usuarioId,
      entidade: "HomologacaoRecesso",
      entidadeId: h.id,
      acao: conferir ? "RECESSO_CONFERIDO" : "RECESSO_SERVIDOR_FECHADO",
      dadosDepois: {
        ...chave,
        ...dados,
        chefiaId: r.chefiaId,
        real: resumo.real,
        excesso: resumo.excesso,
        dias: resumo.dias,
      },
    },
  });
  return h;
}
