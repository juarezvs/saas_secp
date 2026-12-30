import type { ResultadoPermissao } from "@/modules/auth/application/services/permissao.service";
import { escopoEspelho } from "./escopo-espelho";

export function papelNaCompetencia(
  acesso: ResultadoPermissao,
  org: { global: boolean; orgaoIds: string[] },
  eu: { id: string; orgaoId: string | null; ativo: boolean } | null,
  orgaoId: string,
  servidorId: string,
  chefiaId?: string | null,
) {
  if (
    !acesso.usuarioId ||
    !chefiaId ||
    servidorId === eu?.id ||
    servidorId === chefiaId ||
    (acesso.seccionalId && acesso.seccionalId !== orgaoId)
  )
    return null;
  if (
    eu?.ativo &&
    eu.id === chefiaId &&
    acesso.permissoes.some((p) =>
      ["recesso:homologar:chefia", "recesso:consultar:proprio"].includes(p),
    )
  )
    return "CHEFIA";
  if (
    escopoEspelho(acesso, org, eu, orgaoId)?.administrador &&
    acesso.permissoes.some((p) =>
      ["recesso:gerenciar:global", "recesso:gerenciar:seccional"].includes(p),
    )
  )
    return "ADMIN";
  return null;
}
