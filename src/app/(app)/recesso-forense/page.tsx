import { redirect } from "next/navigation";
import { GradeRecessos } from "@/modules/recesso-forense/presentation/components/grade-recessos";
import { formatarDataRecesso } from "@/modules/recesso-forense/application/services/recesso-forense.service";
import { EntradasRecesso } from "@/modules/recesso-forense/presentation/components/entradas-recesso";
import {
  exigirUmaDasPermissoesOuRedirecionar,
  usuarioPossuiPermissaoNoPerfil,
} from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { RecessoForenseDashboardReal } from "@/modules/recesso-forense/presentation/components/recesso-forense-dashboard-real";
import { resolverEscopoServidoresRecesso } from "@/modules/recesso-forense/application/services/escopo-recesso-forense.service";
import {
  listarRecessosForenses,
  listarRecessosPorServidores,
} from "@/modules/recesso-forense/infrastructure/repositories/recesso-forense.repository";

export default async function RecessoForensePage({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string; status?: string; grade?: string }>;
}) {
  const { busca = "", status = "", grade } = await searchParams;
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:convocacao:global",
    "recesso:relatorio:global",
    "recesso:relatorio:seccional",
    "recesso:folha:seccional",
    "recesso:consultar:seccional",
    "recesso:consultar:proprio",
    "recesso:consultar:global",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
    "recesso:homologar:chefia",
    "recesso:aceitar:seccional",
  ]);

  if (permissao.seccionalId)
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">
          Recesso Forense · {permissao.orgaoSiglas?.[0]}
        </h1>
        <EntradasRecesso
          usuarioId={permissao.usuarioId}
          seccionalId={permissao.seccionalId}
        />
      </div>
    );
  const escopoRecesso = await resolverEscopoServidoresRecesso(permissao);
  const escopoOrgao = await obterEscopoOrgaoDaSessao();
  const orgaoIdsPermitidos = escopoRecesso.restrito
    ? escopoRecesso.orgaoIdsPermitidos
    : escopoOrgao.global
      ? undefined
      : escopoOrgao.orgaoIds;
  const recessos = escopoRecesso.restrito
    ? await listarRecessosPorServidores(
        escopoRecesso.servidorIdsPermitidos ?? [],
        { orgaoIdsPermitidos },
      )
    : await listarRecessosForenses({ orgaoIdsPermitidos });
  const podeGerenciar =
    usuarioPossuiPermissaoNoPerfil(
      permissao.perfilAtivoCodigo,
      permissao.permissoes,
      "recesso:gerenciar:global",
    ) ||
    usuarioPossuiPermissaoNoPerfil(
      permissao.perfilAtivoCodigo,
      permissao.permissoes,
      "recesso:gerenciar:seccional",
    );

  const tem = (...codigos: string[]) =>
    codigos.some((c) => permissao.permissoes.includes("recesso:" + c));
  const folha = tem(
    "relatorio:global",
    "relatorio:seccional",
    "folha:seccional",
  );
  const somenteFolha =
    folha &&
    !podeGerenciar &&
    !tem("consultar:global", "consultar:seccional", "aceitar:seccional");
  const atual =
    recessos.find((r) => !["CANCELADO", "FECHADO"].includes(r.status)) ??
    recessos[0];
  if (!grade && !busca && !status && atual && !escopoRecesso.restrito) {
    const aba =
      podeGerenciar || tem("convocacao:global")
        ? "convocacoes"
        : tem("aceitar:seccional")
          ? "homologacao"
          : folha
            ? "folha"
            : "acompanhamento";
    redirect("/recesso-forense/" + atual.id + "/" + aba);
  }
  if (!escopoRecesso.perfilServidor)
    return (
      <div className="space-y-4">
        <EntradasRecesso usuarioId={permissao.usuarioId} />
        <GradeRecessos
          registros={recessos.map((r) => ({
            id: r.id,
            ano: r.ano,
            inicio: formatarDataRecesso(r.dataInicio),
            fim: formatarDataRecesso(r.dataFim),
            orgao: r.orgao?.sigla ?? "—",
            portarias: r.convocacoes
              .filter((c) => c.status === "PUBLICADA")
              .map((c) => c.numeroPortaria)
              .join(", "),
            status: r.status,
            obs: somenteFolha ? "" : (r.observacao ?? ""),
            excluir:
              r.status !== "FECHADO" &&
              !r.convocados.length &&
              !r.homologacoes.length,
          }))}
          gestor={podeGerenciar && !escopoRecesso.restrito}
          convocar={
            podeGerenciar ||
            escopoRecesso.perfilChefiaAtivo ||
            tem("convocacao:global", "convocacao:seccional")
          }
          homologar={
            podeGerenciar || tem("aceitar:seccional", "homologar:chefia")
          }
          folha={!escopoRecesso.restrito && (podeGerenciar || folha)}
          somenteFolha={somenteFolha}
          acompanhar={!somenteFolha}
          buscaInicial={busca}
          statusInicial={status}
        />
      </div>
    );
  return (
    <div className="space-y-4">
      <EntradasRecesso usuarioId={permissao.usuarioId} />
      <form className="flex flex-wrap gap-2 text-sm">
        <input
          type="search"
          className="rounded-md border bg-[var(--card)] p-2"
          name="busca"
          defaultValue={busca}
          aria-label="Pesquisar recesso"
          placeholder="Ano, portaria ou observação"
        />
        <select
          className="rounded-md border bg-[var(--card)] p-2"
          name="status"
          defaultValue={status}
          aria-label="Situação"
        >
          <option value="">Todas as situações</option>
          {[...new Set(recessos.map((r) => r.status))].map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <button className="rounded-md border px-4 font-semibold">Buscar</button>
      </form>
      <RecessoForenseDashboardReal
        somenteFolha={
          !podeGerenciar &&
          permissao.permissoes.some((v) =>
            [
              "recesso:folha:seccional",
              "recesso:relatorio:global",
              "recesso:relatorio:seccional",
            ].includes(v),
          ) &&
          !permissao.permissoes.includes("recesso:consultar:global")
        }
        recessos={recessos.filter(
          (r) =>
            (!status || r.status === status) &&
            [r.ano, r.observacao, ...r.convocacoes.map((c) => c.numeroPortaria)]
              .join(" ")
              .toLowerCase()
              .includes(busca.toLowerCase().trim()),
        )}
        podeGerenciar={podeGerenciar}
        visualizacaoServidor={escopoRecesso.restrito}
        podeGerenciarConvocacoes={
          podeGerenciar ||
          escopoRecesso.perfilChefiaAtivo ||
          permissao.permissoes.some((v) => v.startsWith("recesso:convocacao:"))
        }
        podeVerFolha={
          !escopoRecesso.restrito &&
          (podeGerenciar ||
            permissao.permissoes.some((v) =>
              [
                "recesso:relatorio:global",
                "recesso:relatorio:seccional",
                "recesso:folha:seccional",
              ].includes(v),
            ))
        }
        podeHomologar={
          podeGerenciar ||
          permissao.permissoes.includes("recesso:aceitar:seccional")
        }
        proprio={escopoRecesso.perfilServidor}
      />
    </div>
  );
}
