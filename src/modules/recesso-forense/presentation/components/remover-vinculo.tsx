"use client";
import { UserMinus, Trash2 } from "lucide-react";
import { useActionState } from "react";
import { removerVinculoRecessoAction } from "../../application/actions/recesso-forense.actions";
export function RemoverVinculo({
  recessoId,
  servidorId,
  convocacaoId,
  nome,
}: {
  recessoId: string;
  servidorId?: string;
  convocacaoId?: string;
  nome: string;
}) {
  const [estado, acao, salvando] = useActionState(removerVinculoRecessoAction, {
    sucesso: false,
    mensagem: null,
  });
  return (
    <details className="mt-2 text-xs">
      <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-red-700 dark:text-red-300">
        {servidorId ? <UserMinus size={15} /> : <Trash2 size={14} />}
        {servidorId ? "Desconvocar" : "Excluir portaria"}
      </summary>
      <form
        action={acao}
        className="mt-2 max-w-xs space-y-2 whitespace-normal rounded-lg border p-3"
      >
        <input type="hidden" name="recessoId" value={recessoId} />
        <input
          type="hidden"
          name={servidorId ? "servidorId" : "convocacaoId"}
          value={servidorId ?? convocacaoId}
        />
        <label>
          <input type="checkbox" required name="confirmar" value="sim" />{" "}
          {servidorId
            ? "Remover todas as convocações de " +
              nome +
              " em todas as portarias deste recesso."
            : "Excluir a portaria " + nome + " e suas convocações."}{" "}
          As marcações de ponto serão preservadas.
        </label>
        <button
          className="inline-flex items-center gap-2 rounded bg-red-700 p-2 text-white"
          disabled={salvando}
        >
          <Trash2 size={14} /> Confirmar remoção
        </button>
        {estado.mensagem && <p role="alert">{estado.mensagem}</p>}
      </form>
    </details>
  );
}
