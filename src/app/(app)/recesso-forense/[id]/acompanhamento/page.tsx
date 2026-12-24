import { AcompanhamentoRecesso } from "@/modules/recesso-forense/presentation/components/acompanhamento-recesso";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AcompanhamentoRecesso id={(await params).id} homologar={false} />;
}
