import { ScanFace } from "lucide-react";
import Link from "next/link";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { FacialCapture } from "@/modules/face-mobile/presentation/facial-capture";

export default async function MyBiometricsV2Page() {
  await exigirUmaDasPermissoesOuRedirecionar(["face-mobile:capturar:proprio"]);
  return <div className="space-y-4"><Breadcrumb items={[{ label: "Minha biometria 2.0" }]} />
    <PageHeader icon={ScanFace} titulo="Minha biometria facial 2.0" descricao="Captura ao vivo, avaliação central e ativação após aprovação." />
    <FacialCapture />
    <Link className="inline-block text-sm underline" href="/face-mobile/teste-presenca">Testar presença no PC ou celular (laboratório)</Link>
  </div>;
}
