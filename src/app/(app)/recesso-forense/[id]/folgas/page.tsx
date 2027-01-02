import { notFound } from "next/navigation";
import { prisma } from "@/shared/infrastructure/database/prisma";
import {
  acessoFolgas,
  conferirFolgas,
} from "@/modules/recesso-forense/application/services/folgas-recesso";
import { ConferenciaFolgasRecesso } from "@/modules/recesso-forense/presentation/components/conferencia-folgas-recesso";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const dados = await conferirFolgas(prisma, await acessoFolgas(), id);
  if (!dados) notFound();
  return <ConferenciaFolgasRecesso recesso={id} dados={dados} />;
}
