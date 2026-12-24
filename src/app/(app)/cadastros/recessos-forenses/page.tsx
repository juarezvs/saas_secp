import Cadastro from "../../recesso-forense/page";
import Anual from "../../recesso-forense/novo/page";
import Convocacoes from "../../recesso-forense/[id]/convocacoes/page";
import { JanelaRecesso } from "@/modules/recesso-forense/presentation/components/janela-recesso";
export default async function CadastroRecessosForenses({
  searchParams,
}: {
  searchParams: Promise<{
    editar?: string;
    clonar?: string;
    criar?: string;
    portarias?: string;
    servidores?: string;
    busca?: string;
    status?: string;
  }>;
}) {
  const q = await searchParams;
  const id = q.portarias || q.servidores;
  const titulo = q.criar
    ? "Novo recesso forense"
    : q.editar
      ? "Editar recesso forense"
      : q.clonar
        ? "Clonar recesso forense"
        : q.servidores
          ? "Servidores convocados"
          : "Portarias do recesso";
  return (
    <>
      <Cadastro searchParams={Promise.resolve({ ...q, grade: "1" })} />
      {id ? (
        <JanelaRecesso
          key={q.servidores ? "servidores" : "portarias"}
          titulo={titulo}
          iniciarEmTelaCheia={!!q.servidores}
        >
          <Convocacoes
            params={Promise.resolve({ id })}
            searchParams={Promise.resolve(
              q.servidores
                ? { lote: "1", janela: "servidores" }
                : { nova: "1", janela: "portarias" },
            )}
          />
        </JanelaRecesso>
      ) : q.editar || q.clonar || q.criar ? (
        <JanelaRecesso titulo={titulo}>
          <Anual
            searchParams={Promise.resolve({
              editar: q.editar,
              clonar: q.clonar,
            })}
          />
        </JanelaRecesso>
      ) : null}
    </>
  );
}
