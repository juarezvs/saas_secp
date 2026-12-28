import { Suspense, type ReactNode } from "react";
import { SeasonalDashboardBanner } from "@/components/seasonal/SeasonalDashboardBanner";
import Link from "next/link";
import { EntradasRecesso } from "@/modules/recesso-forense/presentation/components/entradas-recesso";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { resolverDashboardPerfil } from "@/modules/dashboard/application/resolver-dashboard-perfil";
import { DashboardAdmin } from "@/modules/dashboard/presentation/dashboard-admin/dashboard-admin";
import { DashboardAuditor } from "@/modules/dashboard/presentation/dashboard-auditor/dashboard-auditor";
import { DashboardDiref } from "@/modules/dashboard/presentation/dashboard-diref/dashboard-diref";
import { DashboardGestor } from "@/modules/dashboard/presentation/dashboard-gestor/dashboard-gestor";
import { DashboardGenerico } from "@/modules/dashboard/presentation/dashboard-generico/dashboard-generico";
import { DashboardMaster } from "@/modules/dashboard/presentation/dashboard-master/dashboard-master";
import { DashboardSecap } from "@/modules/dashboard/presentation/dashboard-secap/dashboard-secap";
import { DashboardSepag } from "@/modules/dashboard/presentation/dashboard-sepag/dashboard-sepag";
import { buscarRegulamentacaoPontoOrgao } from "@/modules/regulamentacao-ponto/application/services/regulamentacao-ponto.service";
import { DashboardServidor } from "@/modules/dashboard/presentation/dashboard-servidor/dashboard-servidor";
import { DashboardSuporte } from "@/modules/dashboard/presentation/dashboard-suporte/dashboard-suporte";
import { listarFavoritosUsuarioPerfil } from "@/modules/favoritos/application/favoritos-usuario-perfil.service";

type DashboardPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function DashboardComBreadcrumb({
  children,
  avisoInterno = false,
}: {
  children: ReactNode;
  avisoInterno?: boolean;
}) {
  return (
    <div>
      <Breadcrumb items={[{ label: "Dashboard" }]} />
      <div data-secp-dashboard-content>
        {!avisoInterno && (
          <Suspense fallback={null}>
            <SeasonalDashboardBanner />
          </Suspense>
        )}
        {children}
      </div>
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }
  if (session.user.seccionalId) {
    const { perfilAtivo: perfil, id, seccionalId } = session.user;
    return (
      <DashboardComBreadcrumb avisoInterno>
        <div className="space-y-5">
          <h1 className="text-2xl font-bold">
            Ponto eletrônico · {perfil?.orgaos?.[0]?.sigla}
          </h1>
          <p>
            {session.user.nome} · {perfil?.nome}
          </p>
          <Suspense fallback={null}>
            <SeasonalDashboardBanner />
          </Suspense>
          <div className="flex flex-wrap gap-3">
            {perfil?.permissoes.includes("minha-equipe:consultar:chefia") && (
              <Link
                className="rounded-xl border p-4 font-semibold"
                href="/minha-equipe"
              >
                Minha equipe
              </Link>
            )}
            {perfil?.permissoes.includes("homologacao:gerenciar:chefia") && (
              <Link
                className="rounded-xl border p-4 font-semibold"
                href="/homologacao"
              >
                Homologar frequência
              </Link>
            )}
          </div>
          {perfil?.permissoes.includes("recesso:consultar:proprio") && (
            <EntradasRecesso usuarioId={id} seccionalId={seccionalId} />
          )}
        </div>
      </DashboardComBreadcrumb>
    );
  }

  const params = searchParams ? await searchParams : {};
  const secao = Array.isArray(params.secao) ? params.secao[0] : params.secao;
  const favoritosPerfil = await listarFavoritosUsuarioPerfil({
    usuarioId: session.user.id,
    perfil: {
      id: session.user.perfilAtivo?.id,
      permissoes: session.user.perfilAtivo?.permissoes ?? [],
    },
  });

  if (secao === "favoritos") {
    return (
      <DashboardComBreadcrumb>
        <DashboardGenerico
          nome={session.user.nome || session.user.name || "Usuario"}
          perfilNome={session.user.perfilAtivo?.nome}
          permissoes={session.user.perfilAtivo?.permissoes ?? []}
          favoritos={favoritosPerfil}
          somenteFavoritos
        />
      </DashboardComBreadcrumb>
    );
  }

  const dashboardPerfil = resolverDashboardPerfil(session.user.perfilAtivo);

  switch (dashboardPerfil) {
    case "MASTER":
      return (
        <DashboardComBreadcrumb>
          <DashboardMaster />
        </DashboardComBreadcrumb>
      );
    case "ADMIN":
      return (
        <DashboardComBreadcrumb>
          <DashboardAdmin
            usuarioId={session.user.id}
            orgaoIds={session.user.perfilAtivo?.orgaos?.map(
              (orgao) => orgao.id,
            )}
            escopoGlobal={
              session.user.perfilAtivo?.permissoes?.some((permissao) =>
                permissao.endsWith(":global"),
              ) ?? false
            }
          />
        </DashboardComBreadcrumb>
      );
    case "GESTOR":
      return (
        <DashboardComBreadcrumb>
          <DashboardGestor />
        </DashboardComBreadcrumb>
      );
    case "SECAP":
      return (
        <DashboardComBreadcrumb>
          <DashboardSecap />
        </DashboardComBreadcrumb>
      );
    case "SEPAG": {
      const perfil = session.user.perfilAtivo;
      const { horasExtrasAtivo } = await buscarRegulamentacaoPontoOrgao(
        perfil?.orgaos?.[0]?.id,
      );
      return (
        <DashboardComBreadcrumb>
          <DashboardSepag
            permissoes={perfil?.permissoes ?? []}
            horasExtrasAtivo={horasExtrasAtivo}
            favoritos={favoritosPerfil}
          />
        </DashboardComBreadcrumb>
      );
    }
    case "AUDITOR":
      return (
        <DashboardComBreadcrumb>
          <DashboardAuditor />
        </DashboardComBreadcrumb>
      );
    case "DIREF":
      return (
        <DashboardComBreadcrumb>
          <DashboardDiref />
        </DashboardComBreadcrumb>
      );
    case "SUPORTE":
      return (
        <DashboardComBreadcrumb>
          <DashboardSuporte />
        </DashboardComBreadcrumb>
      );
    case "GENERICO":
      return (
        <DashboardComBreadcrumb>
          <DashboardGenerico
            nome={session.user.nome || session.user.name || "Usuario"}
            perfilNome={session.user.perfilAtivo?.nome}
            permissoes={session.user.perfilAtivo?.permissoes ?? []}
            favoritos={favoritosPerfil}
          />
        </DashboardComBreadcrumb>
      );
    case "SERVIDOR":
    default:
      return (
        <DashboardComBreadcrumb avisoInterno>
          <DashboardServidor
            usuarioId={session.user.id}
            nomeFallback={session.user.nome || session.user.name || "Servidor"}
            perfilAtivoCodigo={session.user.perfilAtivo?.codigo}
            permissoesPerfil={session.user.perfilAtivo?.permissoes ?? []}
          />
        </DashboardComBreadcrumb>
      );
  }
}
