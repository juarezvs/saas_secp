"use client";
import { useState, useTransition } from "react";
import { devolverPeriodoSepag } from "../../application/actions/folgas.actions";

export function DevolverPeriodoSepag({
  recesso,
  homologacao,
  versao,
  competencia,
}: {
  recesso: string;
  homologacao: string;
  versao: string;
  competencia: string;
}) {
  const [mensagem, avisar] = useState("");
  const [ocupado, iniciar] = useTransition();
  return (
    <details className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <summary className="cursor-pointer font-semibold">
        Devolver ao servidor · {competencia}
      </summary>
      <form
        className="mt-3 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const dados = new FormData(e.currentTarget);
          iniciar(async () => {
            try {
              const r = await devolverPeriodoSepag(dados);
              avisar("erro" in r ? r.erro : r.ok);
            } catch {
              avisar("Falha ao devolver. Atualize a página.");
            }
          });
        }}
      >
        <input type="hidden" name="recesso" value={recesso} />
        <input type="hidden" name="homologacao" value={homologacao} />
        <input type="hidden" name="versao" value={versao} />
        <p>
          A devolução reabre apenas esta competência. O servidor precisará
          enviar o período novamente para homologação e autorização. Confira
          eventuais lançamentos no SARH e nos assentos da SECAP.
        </p>
        <label>
          Motivo para o servidor
          <textarea
            className="mt-1 w-full rounded border bg-white p-2"
            required
            name="motivo"
            maxLength={500}
          />
        </label>
        <button
          className="justify-self-start rounded bg-amber-900 px-4 py-2 font-semibold text-white"
          disabled={ocupado}
        >
          {ocupado ? "Devolvendo…" : "Confirmar devolução"}
        </button>
        <p role="status">{mensagem}</p>
      </form>
    </details>
  );
}
