import { AcompanhamentoRecesso } from "@/modules/recesso-forense/presentation/components/acompanhamento-recesso";
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<{ visao?: string }>;
  params: Promise<{ id: string }>;
}) {
  return (
    <AcompanhamentoRecesso
      id={(await params).id}
      filaSepag={(await searchParams).visao === "sepag"}
    />
  );
}
