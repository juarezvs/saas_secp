import type { UsuarioAutenticado } from "../../domain/entities/usuario-autenticado";
import { matriculaEhJuiz } from "../../domain/juiz";
import {
  autenticarAdDaSeccional,
  autenticarNoActiveDirectory,
} from "../../infrastructure/active-directory/active-directory-auth.service";
import { buscarUsuarioParaLoginPorMatricula } from "../../infrastructure/repositories/usuario-auth.repository";
import { compararSenhaComHash } from "./senha-hash.service";

type AutenticarUsuarioParams = {
  matricula: string;
  seccionalId?: string;
  senha: string;
};

function valoresUnicos<T>(valores: Array<T | null | undefined>) {
  return Array.from(
    new Set(valores.filter((valor): valor is T => Boolean(valor))),
  );
}

function resolverOrgaosAutenticacao(
  usuario: Awaited<ReturnType<typeof buscarUsuarioParaLoginPorMatricula>>,
) {
  if (!usuario) {
    return null;
  }

  const orgaos = valoresUnicos([
    usuario.orgaoId,
    ...usuario.orgaoIdsAutenticacao,
  ]);

  return orgaos.length > 0 ? orgaos : usuario.orgaoId;
}

export async function autenticarUsuarioPorCredenciais({
  matricula,
  senha,
  seccionalId,
}: AutenticarUsuarioParams): Promise<UsuarioAutenticado | null> {
  const matriculaNormalizada = matricula.trim().toUpperCase();
  if (matriculaEhJuiz(matriculaNormalizada)) {
    if (!seccionalId || !/^JU[A-Z0-9]+$/.test(matriculaNormalizada))
      return null;
    if (
      !(await autenticarAdDaSeccional(matriculaNormalizada, senha, seccionalId))
    )
      return null;
    const { registrarMagistrado } = await import("./magistrado.service");
    try {
      if (!(await registrarMagistrado(seccionalId, matriculaNormalizada)))
        return null;
      const juiz = await buscarUsuarioParaLoginPorMatricula(
        matriculaNormalizada,
        { seccionalId },
      );
      if (!juiz?.perfis.length) return null;
      return {
        id: juiz.id,
        matricula: juiz.matricula,
        nome: juiz.nome,
        email: juiz.email,
        tipo: juiz.tipo,
        preferenciasAcessibilidade: juiz.preferenciasAcessibilidade,
        perfis: juiz.perfis,
        perfilAtivo: juiz.perfilAtivo,
        seccionalId,
      };
    } catch {
      console.error(
        "Não foi possível validar o cadastro de magistrado na seccional.",
      );
      return null;
    }
  }
  const usuario =
    await buscarUsuarioParaLoginPorMatricula(matriculaNormalizada);

  if (!usuario || usuario.perfis.length === 0) {
    return null;
  }

  const senhaLocalValidaPrimeiro =
    Boolean(usuario.senhaHash) &&
    (await compararSenhaComHash(senha, usuario.senhaHash ?? ""));

  if (senhaLocalValidaPrimeiro) {
    return {
      id: usuario.id,
      matricula: usuario.matricula,
      nome: usuario.nome,
      email: usuario.email,
      tipo: usuario.tipo,
      preferenciasAcessibilidade: usuario.preferenciasAcessibilidade,
      perfis: usuario.perfis,
      perfilAtivo: usuario.perfilAtivo,
    };
  }

  const senhaAdValida = await autenticarNoActiveDirectory(
    usuario.matricula,
    senha,
    resolverOrgaosAutenticacao(usuario),
  );
  const senhaLocalValida =
    !senhaAdValida &&
    Boolean(usuario.senhaHash) &&
    (await compararSenhaComHash(senha, usuario.senhaHash ?? ""));

  if (!senhaAdValida && !senhaLocalValida) {
    return null;
  }

  return {
    id: usuario.id,
    matricula: usuario.matricula,
    nome: usuario.nome,
    email: usuario.email,
    tipo: usuario.tipo,
    preferenciasAcessibilidade: usuario.preferenciasAcessibilidade,
    perfis: usuario.perfis,
    perfilAtivo: usuario.perfilAtivo,
  };
}
