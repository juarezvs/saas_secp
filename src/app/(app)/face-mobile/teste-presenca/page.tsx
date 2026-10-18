import { ScanFace } from "lucide-react";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { PADLab } from "@/modules/face-mobile/presentation/pad-lab";

export const dynamic = "force-dynamic";
export default async function PresenceLabPage() {
  await exigirUmaDasPermissoesOuRedirecionar(["face-mobile:capturar:proprio"]);
  return <div className="space-y-4"><Breadcrumb items={[{ label: "Teste de presença" }]} />
    <PageHeader icon={ScanFace} titulo="Teste de presença" descricao="Laboratório experimental para PC e celular, sem registro de ponto." />
    <PADLab enabled={process.env.SECP_PAD_LAB_ENABLED === "true"} />
  </div>;
}
