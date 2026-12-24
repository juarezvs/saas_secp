import {
  diasDeFolga,
  horas,
} from "../../application/services/apuracao-recesso";
import {
  aceitarRecessoSecadAction,
  devolverHomologacaoRecessoAction,
  homologarRecessoAction,
} from "../../application/actions/recesso-forense.actions";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import { situacaoPeriodo } from "./fluxo-periodo";

type HomologacaoRecessoPanelProps = {
  homologacoes: Array<{
    id: string;
    mesReferencia: number;
    referencia: string;
    podeHomologar: boolean;
    podeAceitarSecad: boolean;
    status: string;
    totalDiasConvocados: number;
    diasPecunia: number;
    diasFolga: number;
    minutosTrabalhados: number;
    servidor: {
      matricula: string;
      nomeFuncional?: string | null;
      usuario: { nome: string };
    };
  }>;
};

export function HomologacaoRecessoPanel({
  homologacoes,
}: HomologacaoRecessoPanelProps) {
  const exibirAcoes = homologacoes.some(
    (h) => h.podeHomologar || h.podeAceitarSecad,
  );

  return (
    <section className="rounded-xl border bg-[var(--card)] shadow-sm">
      <div className="border-b p-5">
        <h2 className="text-lg font-bold">Períodos enviados</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          A chefia homologa cada período enviado. A autorização da SECAD libera
          somente esse período para a SEPAG.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b bg-[var(--muted)] text-xs uppercase text-[var(--muted-foreground)]">
            <tr>
              <th className="px-5 py-3">Servidor</th>
              <th className="px-5 py-3">Período</th>
              <th className="px-5 py-3">Carga</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Dias</th>
              <th className="px-5 py-3">Pecúnia</th>
              <th className="px-5 py-3">Folgas previstas</th>
              {exibirAcoes && <th className="px-5 py-3">Deliberação</th>}
            </tr>
          </thead>
          <tbody>
            {homologacoes.map((homologacao) => (
              <tr
                key={homologacao.id}
                className="border-b align-top last:border-b-0"
              >
                <td className="px-5 py-4">
                  <div className="font-semibold">
                    {nomeServidor(homologacao.servidor)}
                  </div>
                  <div className="font-mono text-xs text-[var(--muted-foreground)]">
                    {homologacao.servidor.matricula}
                  </div>
                </td>
                <td className="px-5 py-4">
                  {homologacao.mesReferencia === 12 ? "Dezembro" : "Janeiro"}
                </td>
                <td className="px-5 py-4">
                  {horas(homologacao.minutosTrabalhados)}
                  <a
                    className="block text-xs underline"
                    href={"#periodo-" + homologacao.referencia}
                  >
                    Demonstrativo
                  </a>
                </td>
                <td className="px-5 py-4">
                  <span className="text-xs font-semibold">
                    {situacaoPeriodo(homologacao.status)}
                  </span>
                </td>
                <td className="px-5 py-4">{homologacao.totalDiasConvocados}</td>
                <td className="px-5 py-4">{homologacao.diasPecunia}</td>
                <td className="px-5 py-4">
                  {diasDeFolga(homologacao.diasFolga)} dia(s)
                </td>
                {exibirAcoes && (
                  <td className="px-5 py-4">
                    <div className="flex flex-col gap-2">
                      {homologacao.podeHomologar && (
                        <>
                          <form
                            action={homologarRecessoAction}
                            className="flex gap-2"
                          >
                            <input
                              type="hidden"
                              name="homologacaoId"
                              value={homologacao.id}
                            />
                            <input
                              className="rounded border px-2"
                              name="observacaoChefia"
                              maxLength={2000}
                              placeholder="Observação da chefia"
                            />
                            <button className="rounded-md border px-3 py-1 text-xs font-semibold hover:bg-[var(--muted)]">
                              Homologar e enviar à SECAD
                            </button>
                          </form>
                          <form
                            action={devolverHomologacaoRecessoAction}
                            className="flex gap-2"
                          >
                            <input
                              type="hidden"
                              name="homologacaoId"
                              value={homologacao.id}
                            />
                            <input
                              className="rounded border px-2"
                              name="observacaoChefia"
                              required
                              maxLength={2000}
                              placeholder="Motivo da devolução"
                            />
                            <button className="rounded-md border px-3 py-1 text-xs font-semibold hover:bg-[var(--muted)]">
                              Devolver
                            </button>
                          </form>
                        </>
                      )}
                      {homologacao.podeAceitarSecad && (
                        <form
                          action={aceitarRecessoSecadAction}
                          className="flex gap-2"
                        >
                          <input
                            type="hidden"
                            name="homologacaoId"
                            value={homologacao.id}
                          />
                          <input
                            className="rounded border px-2"
                            name="observacaoSecad"
                            maxLength={2000}
                            placeholder="Observação da SECAD"
                          />
                          <button className="rounded-md bg-blue-900 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-950">
                            Autorizar para a SEPAG
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {homologacoes.length === 0 && (
              <tr>
                <td
                  colSpan={exibirAcoes ? 8 : 7}
                  className="px-5 py-10 text-center text-[var(--muted-foreground)]"
                >
                  Nenhum fechamento de recesso aguardando fluxo.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
