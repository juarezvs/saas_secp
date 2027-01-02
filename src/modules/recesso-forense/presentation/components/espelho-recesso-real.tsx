import { diasDeFolga } from "../../application/services/apuracao-recesso";
import { FluxoPeriodo } from "./fluxo-periodo";
import { Send } from "lucide-react";
type Chefia = {
  id: string;
  nomeFuncional: string | null;
  usuario: { nome: string };
};
import { AvisoConferencia } from "./aviso-conferencia";
import { horas } from "../../application/services/apuracao-recesso";
import {
  escolherCompensacaoRecessoAction,
  fecharRecessoServidorAction,
} from "../../application/actions/recesso-forense.actions";
import {
  formatarDataRecesso,
  formatarPeriodoRecesso,
} from "../../application/services/recesso-forense.service";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import { RecessoStatusBadge } from "./recesso-status-badge";

type RecessoEspelhoRealProps = {
  somenteLeitura?: boolean;
  homologacoes: Array<{
    mesReferencia: number;
    status: string;
    observacaoChefia: string | null;
    observacaoSecad: string | null;
  }>;
  recesso: {
    emConferencia: boolean;
    id: string;
    ano: number;
    dataInicio: Date;
    dataFim: Date;
  };
  servidor: {
    id: string;
    matricula: string;
    cargo?: { descricao: string } | null;
    lotacoes?: { unidade: { sigla: string } }[];
    nomeFuncional?: string | null;
    usuario: { nome: string };
  };
  dias: Array<{
    id: string;
    dataReferencia: Date;
    status: string;
    escolha: string;
    minutosTrabalhados: number;
    previsto: number;
    real: number;
    marcacoes: string;
    convocado: {
      id: string;
      status: string;
      chefia: Chefia | null;
      convocacao: {
        chefiaResponsavel: Chefia | null;
        numeroPortaria: string;
        status: string;
      };
    } | null;
  }>;
};

export function EspelhoRecessoReal({
  recesso,
  servidor,
  dias,
  somenteLeitura = false,
  homologacoes,
}: RecessoEspelhoRealProps) {
  return (
    <div className="space-y-3">
      {recesso.emConferencia && <AvisoConferencia />}
      <section className="rounded-xl border bg-[var(--card)] p-5 shadow-sm">
        <h2 className="text-lg font-bold text-[#002f6c] dark:text-blue-200">
          Espelho do recesso
        </h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          {nomeServidor(servidor)} · {servidor.matricula} ·{" "}
          {servidor.cargo?.descricao} · {servidor.lotacoes?.[0]?.unidade.sigla}{" "}
          - {formatarPeriodoRecesso(recesso.dataInicio, recesso.dataFim)}
        </p>
        <nav
          aria-label="Ir para o período"
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          {[12, 1].map((m) => {
            const periodo = dias.filter(
              (d) => d.dataReferencia.getUTCMonth() + 1 === m,
            );
            if (!periodo.length) return null;
            const total = periodo.filter((d) => d.convocado).length;
            return (
              <a
                key={m}
                href={"#mes-" + m}
                className="inline-flex min-h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold hover:bg-[var(--muted)]"
              >
                {m === 12 ? "Dezembro" : "Janeiro"} · {total}{" "}
                {total === 1 ? "dia convocado" : "dias convocados"}
              </a>
            );
          })}
          {!somenteLeitura && (
            <span className="text-xs text-[var(--muted-foreground)]">
              Confira e envie cada mês separadamente.
            </span>
          )}
        </nav>
      </section>

      {[12, 1].map((m) => {
        const periodo = dias.filter(
          (d) => d.dataReferencia.getUTCMonth() + 1 === m,
        );
        if (!periodo.length) return null;
        const convocados = periodo.filter((d) => d.convocado);
        const mes = m === 12 ? "dezembro" : "janeiro";
        const competencia = mes + " de " + (recesso.ano + Number(m === 1));
        const h = homologacoes.find((item) => item.mesReferencia === m);
        const chefes = convocados.map(
          (d) =>
            d.convocado?.chefia ?? d.convocado?.convocacao.chefiaResponsavel,
        );
        const chefe = chefes[0];
        const consistente =
          chefe &&
          chefe.id !== servidor.id &&
          chefes.every((c) => c?.id === chefe.id);
        const aberto =
          (!h || h.status === "DEVOLVIDO") &&
          convocados.every((d) =>
            ["CONVOCADO", "DEVOLVIDO"].includes(d.convocado!.status),
          );
        const bloqueio = recesso.emConferencia
          ? "Envio suspenso durante a conferência."
          : !consistente
            ? "Regularize a chefia desta competência antes do envio."
            : convocados.some((d) => d.escolha === "PENDENTE")
              ? "Escolha pecúnia ou folga em cada dia convocado."
              : null;
        return (
          <section
            id={"mes-" + m}
            key={m}
            className="scroll-mt-24 overflow-hidden rounded-xl border bg-[var(--card)] shadow-sm"
          >
            <header className="space-y-1 p-4">
              <h3 className="font-bold">
                {m === 12
                  ? "Dezembro de " + recesso.ano + " · 20 a 31/12"
                  : "Janeiro de " + (recesso.ano + 1) + " · 01 a 06/01"}
              </h3>
              <p className="text-sm">
                {convocados.length} dia(s) convocado(s) · Pecúnia em{" "}
                {convocados.filter((d) => d.escolha === "PECUNIA").length}{" "}
                dia(s) · Folga em{" "}
                {convocados.filter((d) => d.escolha === "FOLGA").length} dia(s)
                · {horas(periodo.reduce((s, d) => s + d.minutosTrabalhados, 0))}{" "}
                computadas ·{" "}
                {diasDeFolga(
                  convocados.filter(
                    (d) => d.escolha === "FOLGA" && d.minutosTrabalhados > 0,
                  ).length,
                )}{" "}
                dia(s) de folga previstos
              </p>
              {convocados.length > 0 ? (
                <>
                  <p className="pb-3 text-sm">
                    Chefia de {mes} ·{" "}
                    <strong>
                      {consistente ? nomeServidor(chefe) : "A definir"}
                    </strong>
                  </p>
                  <FluxoPeriodo status={h?.status} competencia={competencia} />
                  {h?.observacaoChefia && (
                    <p className="text-sm">Chefia · {h.observacaoChefia}</p>
                  )}
                  {h?.observacaoSecad && (
                    <p className="text-sm">
                      {h.observacaoSecad.startsWith("Devolvido pela SEPAG")
                        ? ""
                        : "SECAD · "}
                      {h.observacaoSecad}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-[var(--muted-foreground)]">
                  Sem convocação em {mes}. Não é necessário enviar este período.
                </p>
              )}
            </header>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b bg-[var(--muted)] text-xs uppercase text-[var(--muted-foreground)]">
                  <tr>
                    <th className="px-5 py-3">Data</th>
                    <th className="px-5 py-3">Portaria</th>
                    <th className="px-5 py-3">Situação</th>
                    <th className="px-5 py-3">Escolha</th>
                    <th className="px-5 py-3">Marcações locais</th>
                    <th className="px-5 py-3">Previsto / Trabalhado</th>
                    <th className="px-5 py-3">Horas computadas</th>
                    <th className="px-5 py-3">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {periodo.map((dia) => (
                    <tr key={dia.id} className="border-b last:border-b-0">
                      <td className="px-5 py-4">
                        {formatarDataRecesso(dia.dataReferencia)}
                      </td>
                      <td className="px-5 py-4">
                        {dia.convocado &&
                        dia.convocado.status !== "CANCELADO" &&
                        dia.convocado.convocacao.status === "PUBLICADA"
                          ? dia.convocado.convocacao.numeroPortaria
                          : "—"}
                      </td>
                      <td className="px-5 py-4">
                        <RecessoStatusBadge status={dia.status} />
                      </td>
                      <td className="px-5 py-4">
                        <RecessoStatusBadge status={dia.escolha} />
                      </td>
                      <td className="px-5 py-4">{dia.marcacoes || "—"}</td>
                      <td className="px-5 py-4">
                        {horas(dia.previsto)} / {horas(dia.real)}
                      </td>
                      <td className="px-5 py-4">
                        {horas(dia.minutosTrabalhados)}
                      </td>
                      <td className="px-5 py-4">
                        {dia.convocado &&
                        !somenteLeitura &&
                        aberto &&
                        ["CONVOCADO", "DEVOLVIDO"].includes(
                          dia.convocado.status,
                        ) ? (
                          <form
                            action={escolherCompensacaoRecessoAction}
                            className="flex gap-2"
                          >
                            <input
                              type="hidden"
                              name="convocadoId"
                              value={dia.convocado.id}
                            />
                            <button
                              type="submit"
                              name="escolha"
                              value="PECUNIA"
                              className="rounded-md border px-3 py-1 text-xs font-semibold hover:bg-[var(--muted)]"
                            >
                              Pecúnia
                            </button>
                            <button
                              type="submit"
                              name="escolha"
                              value="FOLGA"
                              className="rounded-md border px-3 py-1 text-xs font-semibold hover:bg-[var(--muted)]"
                            >
                              Folga
                            </button>
                          </form>
                        ) : (
                          <span className="text-xs text-[var(--muted-foreground)]">
                            {dia.convocado
                              ? somenteLeitura
                                ? "Consulta"
                                : "Período enviado"
                              : "Não convocado"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {dias.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-5 py-10 text-center text-[var(--muted-foreground)]"
                      >
                        Nenhum dia de recesso encontrado para este servidor.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {convocados.length > 0 && aberto && !somenteLeitura && (
              <form
                action={fecharRecessoServidorAction}
                className="flex flex-wrap items-end gap-4 border-t bg-[var(--muted)]/40 p-4"
              >
                <input type="hidden" name="recessoId" value={recesso.id} />
                <input type="hidden" name="servidorId" value={servidor.id} />
                <input type="hidden" name="mesReferencia" value={m} />
                <div className="min-w-0 flex-auto space-y-2">
                  <label
                    htmlFor={"obs-" + m}
                    className="block text-sm font-semibold"
                  >
                    Observação de {mes} (opcional)
                  </label>
                  <textarea
                    id={"obs-" + m}
                    name="observacaoServidor"
                    maxLength={2000}
                    rows={2}
                    className="block w-full rounded-md border bg-[var(--card)] p-2 text-sm"
                  />
                  <p className="text-xs">
                    {bloqueio ??
                      "Somente " +
                        competencia +
                        " será enviado. A outra competência permanece como está."}
                  </p>
                </div>
                <button
                  disabled={!!bloqueio}
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#002f6c] px-4 py-3 text-sm font-bold text-white hover:bg-blue-950 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={16} />
                  {h ? "Reenviar" : "Enviar"} {mes} à chefia
                </button>
              </form>
            )}
          </section>
        );
      })}
    </div>
  );
}
