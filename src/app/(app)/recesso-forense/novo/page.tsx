import { CalendarRange } from "lucide-react";

import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { notFound } from "next/navigation";
import {
  editarRecessoAction,
  criarRecessoForenseAction,
} from "@/modules/recesso-forense/application/actions/recesso-forense.actions";
import { RecessoForenseForm } from "@/modules/recesso-forense/presentation/components/recesso-forense-form";

export default async function NovoRecessoForensePage({
  searchParams,
}: {
  searchParams: Promise<{ editar?: string; clonar?: string }>;
}) {
  await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);
  const escopoOrgao = await obterEscopoOrgaoDaSessao();

  const { editar, clonar } = await searchParams;
  const id = editar || clonar;
  const origem = id
    ? await prisma.recessoForense.findFirst({
        where: {
          id,
          ...(escopoOrgao.global
            ? {}
            : { orgaoId: { in: escopoOrgao.orgaoIds } }),
        },
        select: {
          id: true,
          status: true,
          ano: true,
          orgaoId: true,
          observacao: true,
        },
      })
    : null;
  if (id && !origem) notFound();
  const titulo = editar
    ? "Editar recesso"
    : clonar
      ? "Clonar cadastro anual"
      : "Novo recesso";
  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Recesso forense", href: "/recesso-forense" },
          { label: titulo },
        ]}
      />

      <PageHeader
        icon={CalendarRange}
        titulo={titulo}
        descricao="Cadastre o período anual próprio do recesso. O sistema fixa o intervalo normativo de 20/12 a 06/01."
        artigo="Recesso forense"
        regraTitulo="Período anual 20/12 a 06/01"
        regraDescricao="O recesso deve ser tratado em módulo próprio, com convocações, escolhas, homologação e fechamento separados do ponto ordinário."
      />

      <RecessoForenseForm
        action={editar ? editarRecessoAction : criarRecessoForenseAction}
        inicial={
          origem
            ? {
                id: editar,
                status: origem.status,
                ano: origem.ano + Number(!editar),
                orgaoId: origem.orgaoId,
                observacao: origem.observacao,
              }
            : undefined
        }
        orgaos={escopoOrgao.orgaos.filter(
          (o) => !editar || o.id === origem?.orgaoId,
        )}
      />
    </div>
  );
}
