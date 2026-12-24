import { Check } from "lucide-react";

export function situacaoPeriodo(status?: string) {
  switch (status) {
    case "FECHADO":
    case "PENDENTE":
      return "Aguardando homologação da chefia";
    case "HOMOLOGADO":
      return "Aguardando autorização da SECAD";
    case "ACEITO_SECAD":
      return "Autorizado pela SECAD · Disponível para a SEPAG";
    case "DEVOLVIDO":
      return "Devolvido pela chefia · Revise e reenvie";
    default:
      return "Aguardando envio do servidor";
  }
}

export function FluxoPeriodo({
  status,
  competencia,
}: {
  status?: string;
  competencia: string;
}) {
  const atual =
    status === "ACEITO_SECAD"
      ? 3
      : status === "HOMOLOGADO"
        ? 2
        : status === "PENDENTE" || status === "FECHADO"
          ? 1
          : 0;
  const passos = [
    "Servidor envia",
    "Chefia homologa",
    "SECAD autoriza",
    "Disponível para a SEPAG",
  ];
  return (
    <div className="space-y-2">
      <ol
        aria-label={"Andamento de " + competencia}
        className="grid grid-cols-2 gap-1 sm:grid-cols-4"
      >
        {passos.map((passo, i) => {
          const concluido = i < atual || atual === 3;
          return (
            <li
              key={passo}
              aria-current={i === atual ? "step" : undefined}
              className={
                "flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold " +
                (concluido
                  ? "bg-emerald-50 text-emerald-900"
                  : i === atual
                    ? "bg-[#002f6c] text-white"
                    : "bg-[var(--muted)] text-[var(--muted-foreground)]")
              }
            >
              {concluido ? (
                <Check aria-hidden size={16} className="shrink-0" />
              ) : (
                <span className="tabular-nums">{i + 1}</span>
              )}
              {passo}
            </li>
          );
        })}
      </ol>
      <p className="text-sm font-semibold">{situacaoPeriodo(status)}</p>
    </div>
  );
}
