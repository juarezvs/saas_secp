import Link from "next/link";
import { Smartphone } from "lucide-react";
import { prismaListagem as prisma } from "@/shared/infrastructure/database/prisma-listagem";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { exigirUmaDasPermissoesOuRedirecionar, obterPermissoesDaSessao } from "@/modules/auth/application/services/permissao.service";
import { FaceMobileConsole } from "@/modules/face-mobile/presentation/admin-console";
import { engineDiagnostics } from "@/modules/face-mobile/infrastructure/engine-client";

export const dynamic = "force-dynamic";
export default async function FaceMobilePage() {
  await exigirUmaDasPermissoesOuRedirecionar(["face-mobile:consultar:administracao"]);
  const access = await obterPermissoesDaSessao();
  const scope = access.perfilAtivoEscopoGlobal ? {} : { id: { in: access.orgaoIds ?? [] } };
  const orgaos = await prisma.orgao.findMany({ where: { ...scope, ativo: true }, select: { id: true, nome: true, sigla: true }, orderBy: { sigla: "asc" } });
  const ids = orgaos.map(o => o.id);
  const [unidades, policies, devices, fences, events, templates, totems, diagnostics] = await Promise.all([
    prisma.unidadeOrganizacional.findMany({ where: { orgaoId: { in: ids }, ativo: true }, select: { id: true, orgaoId: true, nome: true }, orderBy: { nome: "asc" } }),
    prisma.faceMobilePolicy.findMany({ where: { orgaoId: { in: ids } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.faceMobileDevice.findMany({ where: { orgaoId: { in: ids }, servidor: { ativo: true } }, select: { id: true, name: true, status: true, platform: true, orgaoId: true, approvedUntil: true }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.faceMobileGeofence.findMany({ where: { orgaoId: { in: ids }, unidade: { ativo: true } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.faceMobileEvent.findMany({ where: { device: { orgaoId: { in: ids }, servidor: { ativo: true } } }, orderBy: { receivedAt: "desc" }, take: 100,
      select: { id: true, state: true, reason: true, capturedAt: true, receivedAt: true, marcacaoId: true } }),
    prisma.faceTemplateVersion.findMany({ where: { servidor: { orgaoId: { in: ids }, ativo: true } }, select: { id: true, status: true, modelVersion: true, createdAt: true }, take: 100 }),
    prisma.faceTotem.findMany({ where: { orgaoId: { in: ids } }, select: { id: true, name: true, location: true, camera: true, enabled: true, lastSeenAt: true, agentVersion: true }, take: 100 }),
    engineDiagnostics().catch(() => ({ modelReady: false, padVersion: "unavailable", modelVersion: null, automaticMarkingReady: false })),
  ]);
  return <div className="space-y-4">
    <Breadcrumb items={[{ label: "Face Engine e Mobile" }]} />
    <PageHeader icon={Smartphone} titulo="Face Engine e SECP Mobile" descricao="Políticas, dispositivos, áreas e validação das tentativas de marcação." />
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="status">
      Ambiente de desenvolvimento. Modalidades novas dependem de autorização e homologação. PAD: {diagnostics.padVersion}. Motor: {diagnostics.modelReady ? "carregado" : "indisponível"}.
    </div>
    <nav className="flex flex-wrap gap-4 text-sm"><Link href="/face-mobile/minha-biometria">Minha biometria 2.0</Link><Link href="/face-mobile/cadastro-assistido">Cadastro assistido 2.0</Link><Link href="/biometria">Biometria existente</Link><Link href="/totem">Totem existente</Link></nav>
    <FaceMobileConsole data={JSON.parse(JSON.stringify({ orgaos, unidades, policies, devices, fences, events, templates, totems }))} permissions={access.permissoes} />
  </div>;
}
