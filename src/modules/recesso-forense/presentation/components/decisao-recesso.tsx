"use client";

import { useFormStatus } from "react-dom";
import {
  enviarPeloServidorAction,
  homologarRecessoAction,
} from "../../application/actions/recesso-forense.actions";

function Confirmar({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
    >
      {pending ? "Processando…" : texto}
    </button>
  );
}

export function DecisaoRecesso({
  papel,
  homologacaoId,
  ...campos
}: {
  papel: "ADMIN" | "CHEFIA";
  homologacaoId?: string;
  chefiaId: string;
  recessoId: string;
  servidorId: string;
  mesReferencia: number;
}) {
  const texto = homologacaoId
    ? "Homologar como chefia"
    : "Enviar pelo servidor";
  return (
    <form
      key={homologacaoId ?? "envio"}
      action={homologacaoId ? homologarRecessoAction : enviarPeloServidorAction}
      className="space-y-3 rounded-xl border p-4 text-sm"
    >
      {Object.entries(campos).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {homologacaoId && (
        <input name="homologacaoId" type="hidden" value={homologacaoId} />
      )}
      <label className="flex items-start gap-2">
        <input type="checkbox" required className="mt-1" />
        Conferi o espelho de{" "}
        {campos.mesReferencia === 12 ? "dezembro" : "janeiro"} e confirmo{" "}
        {homologacaoId ? "a homologação" : "o envio em nome do servidor"}. A
        ação ficará registrada no meu usuário como{" "}
        {papel === "ADMIN" ? "administrador" : "chefia"}.
      </label>
      <Confirmar texto={texto} />
    </form>
  );
}
