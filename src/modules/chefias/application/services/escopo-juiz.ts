import { matriculaEhJuiz } from "@/modules/auth/domain/juiz";
type Gestor = {
  servidor: { matricula: string };
  unidade: { orgaoId: string };
  unidadeId: string;
};
export function unidadesDaSessao(gestores: Gestor[], orgaoId?: string) {
  return gestores
    .filter(
      (g) =>
        !matriculaEhJuiz(g.servidor.matricula) || g.unidade.orgaoId === orgaoId,
    )
    .map((g) => g.unidadeId);
}
export async function escopoDeChefia(gestores: Gestor[], usuarioId: string) {
  if (!gestores.some((g) => matriculaEhJuiz(g.servidor.matricula)))
    return { ids: gestores.map((g) => g.unidadeId), orgaoId: undefined };
  const { auth } = await import("@/auth");
  const sessao = await auth();
  const orgaoId = sessao?.user?.seccionalId;
  if (!orgaoId || sessao?.user?.id !== usuarioId)
    throw new Error("Seccional da chefia inválida.");
  return { ids: unidadesDaSessao(gestores, orgaoId), orgaoId };
}
