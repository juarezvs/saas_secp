"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SearchableSelect } from "@/components/ui";
import { Scale, UserPlus } from "lucide-react";
import {
  consultarJuizesAction,
  incluirJuizAction,
} from "../../application/actions/juizes.action";

export function JuizesSarh({
  orgaoId,
  onIncluir,
}: {
  orgaoId: string;
  onIncluir?: (id: string) => void;
}) {
  const [lista, setLista] = useState<{ nome: string; matricula: string }[]>([]);
  const [matricula, selecionar] = useState("");
  const [aviso, mensagem] = useState("");
  const [ocupado, iniciar] = useTransition();
  const router = useRouter();
  const classe =
    "inline-flex items-center gap-2 font-semibold text-blue-800 dark:text-blue-200 disabled:opacity-60";
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-[var(--card)] p-3 text-sm">
      <button
        className={classe}
        type="button"
        disabled={ocupado}
        onClick={() =>
          iniciar(async () => {
            selecionar("");
            mensagem("");
            const dados = await consultarJuizesAction(orgaoId);
            setLista(dados ?? []);
            if (!dados)
              mensagem("Não foi possível consultar o SARH desta seccional.");
            else if (!dados.length) mensagem("Nenhum juiz ativo encontrado.");
          })
        }
      >
        <Scale size={17} />
        {ocupado ? "Aguarde…" : "Buscar juiz ativo no SARH"}
      </button>
      {lista.length > 0 && (
        <>
          <div className="w-full sm:w-96">
            <SearchableSelect
              id="juiz-sarh"
              name="juizSarh"
              placeholder="Escolha o juiz"
              searchPlaceholder="Nome ou matrícula JU"
              value={matricula}
              onValueChange={selecionar}
              options={lista.map((j) => ({
                value: j.matricula,
                label: j.matricula + " — " + j.nome,
              }))}
            />
          </div>
          <button
            className={classe}
            type="button"
            disabled={!matricula || ocupado}
            onClick={() =>
              iniciar(async () => {
                const id = await incluirJuizAction(orgaoId, matricula);
                if (!id) {
                  mensagem(
                    "Não foi possível validar o juiz ativo na seccional.",
                  );
                  return;
                }
                mensagem(
                  matricula +
                    " disponível na lista de chefias. Confirme o vínculo no formulário.",
                );
                setLista([]);
                onIncluir?.(id);
                router.refresh();
              })
            }
          >
            <UserPlus size={16} /> Incluir na lista de chefias
          </button>
        </>
      )}
      <span role="status">{aviso}</span>
    </div>
  );
}
