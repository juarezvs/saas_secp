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
    <details
      className={servidorId ? "min-w-0 open:col-span-2" : "mt-2 text-xs"}
    >
      <summary
        className={
          "flex cursor-pointer items-center gap-1 font-semibold text-red-700 dark:text-red-300 " +
          (servidorId
            ? "min-h-8 justify-center rounded-lg border border-red-200 bg-[var(--card)] px-1.5 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950"
            : "")
        }
      >
        {servidorId ? <UserMinus size={15} /> : <Trash2 size={14} />}
        {servidorId ? "Desconvocar" : "Excluir portaria"}
      </summary>
      <form
        action={acao}
        className="mt-2 max-w-xs space-y-2 whitespace-normal rounded-lg border bg-[var(--card)] p-3 text-xs"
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
