"use server";
import { z } from "zod";
import { contexto } from "./consulta";
import { permissao } from "./dominio";
import { catalogoSepagSarh } from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
import { prepararCatalogo, pesquisar } from "./catalogo";
const cache = new Map<
  string,
  { ate: number; dados: Promise<ReturnType<typeof prepararCatalogo>> }
>();
const entrada = z.object({
  recesso: z.uuid(),
  competencia: z.string().regex(/^\d{4}-(12|01)$/),
  termo: z.string().trim().min(1).max(160),
  exato: z.boolean(),
});
export async function buscarRubricas(input: unknown) {
  const pedido = entrada.safeParse(input);
  if (!pedido.success) return [];
  const { recesso, competencia, termo, exato } = pedido.data;
  const { acesso, recessos } = await contexto();
  const r = recessos.find((x) => x.id === recesso);
  if (
    !r?.orgaoId ||
    !acesso.permissoes.includes(permissao("ajustar-base")) ||
    ![r.ano + "-12", r.ano + 1 + "-01"].includes(competencia)
  )
    return [];
  const chave = r.orgaoId + ":" + competencia;
  let item = cache.get(chave);
  if (!item || item.ate <= Date.now()) {
    if (cache.size >= 6) cache.delete(cache.keys().next().value!);
    item = {
      ate: Date.now() + 300000,
      dados: catalogoSepagSarh(r.orgaoId, competencia).then(prepararCatalogo),
    };
    cache.set(chave, item);
  }
  try {
    return pesquisar(await item.dados, termo, competencia, exato);
  } catch {
    if (cache.get(chave) === item) cache.delete(chave);
    return null;
  }
}
