import { prisma } from "@/shared/infrastructure/database/prisma";
import { obterIntegracaoSarhConfigurada } from "@/modules/integracoes/sarh/application/services/sarh-oracle-config.service";
import { SarhOracleClient } from "@/modules/integracoes/sarh/infrastructure/oracle/sarh-oracle-client";
import { matriculaEhJuiz } from "../../domain/juiz";
export async function juizesAtivos(orgaoId: string, matricula?: string) {
  const { config } = await obterIntegracaoSarhConfigurada(orgaoId);
  if (!config.ativo) return [];
  return new SarhOracleClient(config).listarJuizesAtivos(matricula);
}

// Só materializa a identidade selecionada. A lotação de origem não muda ao trocar de sessão.
export async function registrarMagistrado(orgaoId: string, matricula: string) {
  if (!matriculaEhJuiz(matricula)) return null;
  const [juiz] = await juizesAtivos(orgaoId, matricula);
  if (!juiz?.nome || juiz.matricula !== matricula) return null;
  return prisma.$transaction(async (tx) => {
    const perfil = await tx.perfil.findFirstOrThrow({
      where: { codigo: "MAGISTRADO", ativo: true },
      select: { id: true },
    });
    const usuario = await tx.usuario.upsert({
      where: { matricula },
      create: { matricula, nome: juiz.nome },
      update: {},
      select: { id: true, ativo: true },
    });
    if (!usuario.ativo) return null;
    await tx.$queryRaw`SELECT id FROM usuarios WHERE id=${usuario.id}::uuid FOR UPDATE`;
    const servidor = await tx.servidor.upsert({
      where: { matricula },
      update: {},
      create: {
        usuarioId: usuario.id,
        matricula,
        orgaoId,
        nomeFuncional: juiz.nome,
      },
      select: { ativo: true, id: true, usuarioId: true },
    });
    if (!servidor.ativo || servidor.usuarioId !== usuario.id) return null;
    const vinculo = { usuarioId: usuario.id, orgaoId, perfilId: perfil.id };
    const existente = await tx.usuarioPerfil.findFirst({ where: vinculo });
    if (existente && !existente.ativo) return null;
    if (!existente) await tx.usuarioPerfil.create({ data: vinculo });
    return servidor.id;
  });
}
