"use client";
import { useState, useTransition } from "react";
import { Download } from "lucide-react";
import type { ConferenciaFolgas } from "../../application/services/folgas-recesso";
import { horas } from "../../application/services/apuracao-recesso";
import {
  dataFolga,
  relatorioFolgas,
} from "../../application/services/relatorio-folgas";
import { usarSaldoRecesso } from "../../application/actions/folgas.actions";

const campo = "rounded-lg border bg-[var(--card)] px-3 py-2 text-sm";
const botao =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#003971] px-4 py-2 font-semibold text-white disabled:opacity-40";
type Linha = ConferenciaFolgas["linhas"][number];

function Compensar({ l, recesso }: { l: Linha; recesso: string }) {
  const [ocupado, iniciar] = useTransition();
  const [mensagem, avisar] = useState("");
  return (
    <div className="mt-3">
      {l.disponivel > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-blue-800 dark:text-blue-200">
            Compensar atraso de entrada
          </summary>
          <form
            className="mt-2 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const dados = new FormData(form);
              avisar("");
              iniciar(async () => {
                try {
                  const r = await usarSaldoRecesso(dados);
                  avisar("erro" in r ? r.erro : r.ok);
                  if ("ok" in r) form.reset();
                } catch {
                  avisar(
                    "Falha ao registrar. Confira o extrato antes de tentar novamente.",
                  );
                }
              });
            }}
          >
            <input type="hidden" name="recesso" value={recesso} />
            <input type="hidden" name="homologacao" value={l.homologacaoId} />
            <input type="hidden" name="servidor" value={l.servidorId} />
            <label className="grid gap-1">
              Dia do atraso
              <input type="date" name="data" required className={campo} />
            </label>
            <label className="grid gap-1">
              Minutos (até {l.disponivel})
              <input
                className={campo}
                name="minutos"
                type="number"
                min={1}
                max={l.disponivel}
                required
              />
            </label>
            <label className="grid gap-1">
              Justificativa do acordo
              <input className={campo} name="motivo" required maxLength={500} />
            </label>
            <button className={botao} disabled={ocupado}>
              {ocupado ? "Registrando…" : "Aplicar no ponto"}
            </button>
          </form>
          <p className="mt-2 text-xs">
            Use um dia já encerrado com atraso e débito apurados, antes da
            homologação da frequência. As marcações originais serão mantidas.
          </p>
        </details>
      )}
      <p role="status">{mensagem}</p>
    </div>
  );
}
export function ConferenciaFolgasRecesso({
  recesso,
  dados,
}: {
  recesso: string;
  dados: ConferenciaFolgas;
}) {
  const [mes, periodo] = useState(""),
    [busca, buscar] = useState("");
  const linhas = dados.linhas.filter((l) => !mes || mes === l.competencia);
  const visiveis = linhas.filter((l) =>
    (l.nome + " " + l.matricula)
      .toLowerCase()
      .includes(busca.trim().toLowerCase()),
  );
  function baixar() {
    const url = URL.createObjectURL(
      new Blob([relatorioFolgas({ ...dados, linhas: visiveis }, mes)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "SECAP-folgas-" + (mes || dados.ano) + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  return (
    <section className="space-y-4 text-sm">
      <div className="rounded-xl border bg-[var(--card)] p-5">
        <h2 className="text-xl font-bold text-[#003971] dark:text-blue-200">
          Conferência de folgas do recesso
        </h2>
        <p className="mt-2 max-w-4xl">
          Até 44h por mês podem ser pagas em pecúnia. Cada hora excedente gera
          duas horas de crédito. A cada 6h de crédito é formada uma folga.
          Combine o uso do saldo restante com a chefia.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="grid gap-1">
            Competência
            <select
              className={campo}
              value={mes}
              onChange={(e) => periodo(e.target.value)}
            >
              <option value="">Todas</option>
              {[dados.ano + "-12", dados.ano + 1 + "-01"].map((m) => (
                <option key={m} value={m}>
                  {dataFolga(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid flex-1 gap-1">
            Servidor
            <input
              className={campo}
              value={busca}
              onChange={(e) => buscar(e.target.value)}
              placeholder="Nome ou matrícula"
            />
          </label>
          {dados.relatorio && (
            <button
              className={botao}
              onClick={baixar}
              disabled={
                !visiveis.some((l) => l.autorizado && l.folgas + l.porOpcao > 0)
              }
            >
              <Download size={16} /> Relatório SECAP · CSV
            </button>
          )}
        </div>
        {dados.relatorio && (
          <p className="mt-2 text-xs">
            O relatório inclui somente dias inteiros autorizados, conforme os
            filtros. O saldo em horas fica fora dos assentos.
          </p>
        )}
      </div>
      {!visiveis.length && (
        <p className="rounded-lg border p-6">
          Nenhuma convocação encontrada para os filtros.
        </p>
      )}
      {visiveis.map((l) => (
        <article
          key={l.servidorId + l.competencia}
          className="rounded-xl border bg-[var(--card)] p-5"
        >
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">
              {l.nome} · {l.matricula}
            </h3>
            <strong>
              {dataFolga(l.competencia)} ·{" "}
              {l.autorizado ? "Autorizado" : "Aguardando autorização"}
            </strong>
          </header>
          {!l.autorizado && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-950">
              Valores provisórios. O crédito só fica disponível após o envio, a
              homologação e o aceite.
            </p>
          )}
          <dl className="my-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {[
              ["Horas em dinheiro", horas(l.pagos)],
              ["Excedente", horas(l.excedente)],
              ["Crédito (+100%)", horas(l.credito)],
              ["Folgas de 6h", l.folgas],
              ["Já utilizado", horas(l.usado)],
              ["Saldo disponível", horas(l.disponivel)],
            ].map(([k, v]) => (
              <div
                key={k}
                className="rounded-lg bg-[var(--muted)] p-3 last:bg-emerald-50 last:text-emerald-950"
              >
                <dt className="text-xs">{k}</dt>
                <dd className="mt-1 text-lg font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p>
            {horas(l.total)} computadas para pecúnia · {horas(l.excedente)} × 2
            = {horas(l.credito)} · {l.folgas} folga(s) de 6h + {horas(l.saldo)}{" "}
            restantes.
          </p>
          {l.porOpcao > 0 && (
            <p>
              Folgas por opção direta: {l.porOpcao}. Total com a conversão:{" "}
              {l.porOpcao + l.folgas} dia(s).
            </p>
          )}
          <details className="mt-3 border-t pt-3">
            <summary className="cursor-pointer font-semibold">
              Origem por dia e portaria
            </summary>
            <div className="overflow-x-auto">
              <table className="mt-2 w-full whitespace-nowrap text-left tabular-nums [&_td]:p-2 [&_th]:p-2">
                <thead>
                  <tr>
                    {[
                      "Data",
                      "Portaria",
                      "Opção",
                      "Computado",
                      "Pecúnia",
                      "Excedente",
                      "Crédito do excedente",
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {l.dias.map((d, i) => (
                    <tr key={d.data + i} className="border-t">
                      <td>{dataFolga(d.data)}</td>
                      <td>{d.portaria}</td>
                      <td>
                        {d.escolha === "PECUNIA"
                          ? "Pecúnia"
                          : d.escolha === "FOLGA"
                            ? "Folga"
                            : "Pendente"}
                      </td>
                      <td>{horas(d.minutos)}</td>
                      <td>{horas(d.pagos)}</td>
                      <td>{horas(d.excedente)}</td>
                      <td>{horas(d.excedente * 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {l.usos.length > 0 && (
            <div className="mt-3 border-t pt-3">
              <h4 className="font-semibold">Histórico de usufruto</h4>
              {l.usos.map((u) => (
                <p className="mt-1" key={u.id}>
                  {dataFolga(u.data)} · {horas(u.minutos)} compensadas por{" "}
                  {u.autor} · {u.motivo}{" "}
                  {u.minutos !== u.autorizados &&
                    "(ajustado após recálculo do ponto)"}
                </p>
              ))}
            </div>
          )}
          {l.podeUsar && <Compensar l={l} recesso={recesso} />}
        </article>
      ))}
    </section>
  );
}
