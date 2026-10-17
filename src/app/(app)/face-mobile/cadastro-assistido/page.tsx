import { ScanFace } from "lucide-react";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { FacialCapture } from "@/modules/face-mobile/presentation/facial-capture";

export default async function AssistedEnrollmentPage() {
  await exigirUmaDasPermissoesOuRedirecionar(["face-mobile:cadastro-assistido:executar"]);
  return <div className="space-y-4"><Breadcrumb items={[{ label: "Cadastro facial assistido 2.0" }]} />
    <PageHeader icon={ScanFace} titulo="Cadastro facial assistido 2.0" descricao="Conferência presencial pelo operador autorizado, captura e aprovação independente." />
    <FacialCapture assisted />
  </div>;
}
