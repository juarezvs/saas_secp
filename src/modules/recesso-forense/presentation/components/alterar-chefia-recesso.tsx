"use client";
import { Save } from "lucide-react";
import { useActionState } from "react";
import { SearchableSelect } from "@/components/ui";
import { alterarChefiaRecessoAction } from "../../application/actions/recesso-forense.actions";

export function AlterarChefiaRecesso({
  recessoId,
  servidorId,
  versao,
  mes,
  ano,
  atual,
  opcoes,
}: {
  recessoId: string;
  servidorId: string;
  versao: string;
  mes: number;
  ano: number;
  atual: string;
  opcoes: { value: string; label: string }[];
}) {
  const [estado, acao, pendente] = useActionState(alterarChefiaRecessoAction, {
    sucesso: false,
    mensagem: null,
  });
  return (
    <form action={acao} className="space-y-2">
      <input type="hidden" name="recessoId" value={recessoId} />
      <input type="hidden" name="servidorId" value={servidorId} />
      <input type="hidden" name="mes" value={mes} />
      <input type="hidden" name="versao" value={versao} />
      <label
        htmlFor={"troca-chefia-" + mes}
        className="block font-semibold text-sm"
      >
        {mes === 12 ? "Dezembro" : "Janeiro"} de {ano}
      </label>
      <SearchableSelect
        key={versao}
        id={"troca-chefia-" + mes}
        name="chefiaId"
        required
        options={opcoes}
        defaultValue={atual}
        placeholder="Selecionar servidor ativo"
        searchPlaceholder="Nome ou matrícula"
      />
      <button
        type="submit"
        disabled={pendente}
        className="inline-flex items-center gap-2 rounded-md bg-blue-900 text-white px-3 py-2 text-sm font-semibold"
      >
        <Save size={15} />
        {pendente ? "Salvando…" : "Salvar chefia"}
      </button>
      {estado.mensagem && (
        <p
          role="status"
          className={
            estado.sucesso ? "text-sm text-emerald-700" : "text-sm text-red-600"
          }
        >
          {estado.mensagem}
        </p>
      )}
    </form>
  );
}
