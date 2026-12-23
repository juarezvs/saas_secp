import { prisma } from "@/shared/infrastructure/database/prisma";
import { resolverPermissoesPerfilNaSeccional } from "@/modules/perfis/application/services/permissoes-perfil-seccional.service";
import { filtrarPermissoesLiberadas } from "@/modules/rotinas/application/services/liberacao-rotinas.service";
import { expandirPermissoesCompatibilidade } from "../../application/services/permissao-utils";
import { normalizarPreferenciasAcessibilidade } from "../../application/services/preferencias-acessibilidade.service";

export async function buscarJuizNaSeccional(
  matricula: string,
  orgaoId?: string,
) {
  if (!orgaoId) return null;
  const u = await prisma.usuario.findFirst({
    where: {
      matricula,
      ativo: true,
      servidor: { ativo: true, matricula },
      perfis: {
        some: {
          ativo: true,
          orgaoId,
          perfil: { codigo: "MAGISTRADO", ativo: true },
          orgao: { ativo: true },
        },
      },
    },
    select: {
      id: true,
      nome: true,
      tipo: true,
      email: true,
      preferenciasAcessibilidade: true,
      servidor: { select: { id: true } },
    },
  });
  if (!u?.servidor) return null;
  const hoje = new Date(
    new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Manaus" }).format(
      new Date(),
    ),
  );
  const chefia = await prisma.gestorUnidade.findFirst({
    where: {
      servidorId: u.servidor.id,
      ativo: true,
      unidade: { ativo: true, orgaoId },
      dataInicio: { lte: hoje },
      OR: [{ dataFim: null }, { dataFim: { gte: hoje } }],
    },
    select: { id: true },
  });
  const [orgao, perfil] = await Promise.all([
    prisma.orgao.findFirst({
      where: { id: orgaoId, ativo: true },
      select: { id: true, nome: true, sigla: true },
    }),
    prisma.perfil.findFirst({
      where: {
        codigo: chefia ? "CHEFIA" : "MAGISTRADO",
        ativo: true,
        sistema: true,
      },
      include: {
        permissoes: { include: { permissao: true } },
        permissoesSeccionais: {
          where: { orgaoId },
          include: { permissao: true },
        },
      },
    }),
  ]);
  if (!orgao || !perfil) return null;
  const permissoes = resolverPermissoesPerfilNaSeccional(
    perfil.permissoes,
    perfil.permissoesSeccionais,
    orgaoId,
  );
  const permitidas = new Set([
    "dashboard:visualizar:proprio",
    "recesso:consultar:proprio",
    ...(chefia
      ? [
          "homologacao:gerenciar:subordinados",
          "minha-equipe:consultar:subordinados",
          "boletim-frequencia:gerar:subordinados",
          "boletim-frequencia:encaminhar:subordinados",
          "banco-horas:consultar:subordinados",
          "espelho-ponto:visualizar:proprio",
        ]
      : []),
  ]);
  const perfilAtivo = {
    id: perfil.id,
    codigo: perfil.codigo,
    nome: perfil.nome,
    escopoGlobal: false,
    orgaos: [orgao],
    permissoes: expandirPermissoesCompatibilidade(
      await filtrarPermissoesLiberadas(
        permissoes.filter((p) => permitidas.has(p)),
      ),
    ),
  };
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    tipo: u.tipo,
    matricula,
    preferenciasAcessibilidade: normalizarPreferenciasAcessibilidade(
      u.preferenciasAcessibilidade,
    ),
    seccionalId: orgaoId,
    orgaoId,
    orgaoIdsAutenticacao: [orgaoId],
    senhaHash: null,
    perfis: [perfilAtivo],
    perfilAtivo,
  };
}
