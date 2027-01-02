import { basesPrevisao } from "./previsao-recesso";
import type { PessoaFolha } from "./folha-recesso";

// Uma consulta por lote e competência, apenas para os dias autorizados pelo chamador.
export async function preencherBasesFolha(
  orgaoId: string,
  pessoas: PessoaFolha[],
) {
  const grupos = new Map<
    string,
    { dataConvocacao: Date; servidor: { orgaoId: string; matricula: string } }[]
  >();
  for (const p of pessoas) {
    for (const d of p.dias) {
      if (d.escolha !== "PECUNIA") continue;
      const mes = d.data.slice(0, 7);
      const chave = p.id + ":" + mes;
      const grupo = grupos.get(chave) ?? [];
      grupo.push({
        dataConvocacao: new Date(d.data),
        servidor: { orgaoId, matricula: p.matricula },
      });
      grupos.set(chave, grupo);
    }
  }
  const bases = await basesPrevisao(orgaoId, grupos);
  return bases;
}
