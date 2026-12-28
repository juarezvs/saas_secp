"use client";
import { useState, useTransition } from "react";
import { FileDown } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { moeda } from "@/modules/recesso-forense/application/services/folha-recesso";
import { permitido, type Linha } from "./dominio";
import { exportarFolha } from "./acoes";

const dataBr = (v: string) => v.split("-").reverse().join("/");
const botao =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50";
function baixar(nome: string, arquivo: string) {
  const bytes = Uint8Array.from(atob(arquivo), (c) => c.charCodeAt(0));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([bytes], { type: "text/plain;charset=windows-1252" }),
  );
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export function BotaoFolha({
  recesso,
  competencia,
  linhas,
  ocupado,
  avisar,
}: {
  recesso: string;
  competencia: string;
  linhas: Linha[];
  ocupado: boolean;
  avisar: (s: string) => void;
}) {
  const [aberto, abrir] = useState(false);
  const [erro, falha] = useState("");
  const [operacao, definir] = useState<"I" | "S">("I");
  const [folha, escolher] = useState("");
  const [gerando, iniciar] = useTransition();
  const elegiveis = linhas.filter((l) => permitido("exportar", l) && l.folha);
  const chaves = [...new Set(elegiveis.map((l) => l.folha!.chave))].sort();
  const chave = chaves.length === 1 ? chaves[0] : folha;
  const grupo = elegiveis.filter((l) => l.folha!.chave === chave);
  const total = moeda(grupo.reduce((s, l) => s + (l.memoria.total ?? 0), 0));
  function gerar() {
    iniciar(async () => {
      falha("");
      try {
        const res = await exportarFolha({
          recesso,
          competencia,
          chave,
          operacao,
          itens: grupo.map((l) => ({
            servidor: l.memoria.id,
            versao: l.versao,
            resumo: l.resumo,
          })),
        });
        if ("erro" in res) {
          falha(res.erro ?? "Falha na exportação.");
          return;
        }
        baixar(res.nome, res.arquivo);
        avisar(
          "TXT gerado para " +
            dataBr(competencia) +
            " · " +
            grupo.length +
            " lançamento(s) · " +
            total,
        );
        abrir(false);
      } catch {
        falha(
          "Falha ao gerar o arquivo. Confira os filtros e tente novamente.",
        );
      }
    });
  }
  return (
    <>
      <button
        type="button"
        className={
          botao + " border-blue-200 bg-blue-50 text-blue-950 hover:bg-blue-100"
        }
        disabled={ocupado}
        onClick={() => {
          escolher("");
          definir("I");
          falha("");
          abrir(true);
        }}
      >
        <FileDown size={15} /> Exportação para Folha · {dataBr(competencia)}
      </button>
      {aberto && (
        <Modal
          open
          title={"Exportação para Folha · " + dataBr(competencia)}
          description="TXT para importação no SARH. O download não lança valores na folha."
          onOpenChange={(v) => {
            if (!gerando) abrir(v);
          }}
          className="max-h-[92dvh] overflow-y-auto"
        >
          <div className="space-y-4 text-sm">
            <p>
              O arquivo considera todos os resultados dos filtros na
              competência, independentemente das linhas marcadas.
            </p>
            {linhas.length !== elegiveis.length && (
              <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
                {linhas.length - elegiveis.length} de {linhas.length}{" "}
                registro(s) fora da exportação. Somente lotes confirmados sem
                divergências ou alertas podem ser exportados.
              </p>
            )}
            {chaves.length > 0 && (
              <>
                <label className="block font-medium">
                  Folha de destino
                  <select
                    className="mt-1 w-full rounded-lg border bg-white p-2"
                    value={chave}
                    disabled={gerando}
                    onChange={(e) => {
                      escolher(e.target.value);
                      falha("");
                    }}
                  >
                    {chaves.length > 1 && (
                      <option value="">Selecione a chave da folha</option>
                    )}
                    {chaves.map((c) => (
                      <option key={c} value={c}>
                        {dataBr(c)} ·{" "}
                        {elegiveis.filter((l) => l.folha?.chave === c).length}{" "}
                        lançamento(s)
                      </option>
                    ))}
                  </select>
                </label>
                {grupo.length > 0 && (
                  <div className="rounded-lg bg-blue-50 p-3 text-blue-950">
                    Rubrica {grupo[0].folha?.rubrica} · {grupo.length}{" "}
                    lançamento(s) · <strong>{total}</strong>
                    <details className="mt-2">
                      <summary className="cursor-pointer">
                        Conferir lançamentos
                      </summary>
                      <ul className="mt-2 max-h-44 overflow-y-auto">
                        {grupo.map((l) => (
                          <li
                            className="flex justify-between gap-2 border-t py-1"
                            key={l.id}
                          >
                            <span>
                              {l.memoria.matricula} · {l.memoria.nome}
                            </span>
                            <span className="whitespace-nowrap">
                              {moeda(l.memoria.total)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </div>
                )}
                <fieldset disabled={gerando} className="space-y-2">
                  <legend className="font-medium">
                    Operação para todos os lançamentos
                  </legend>
                  {(["I", "S"] as const).map((o) => (
                    <label className="flex items-center gap-2" key={o}>
                      <input
                        type="radio"
                        name="operacao"
                        checked={operacao === o}
                        onChange={() => definir(o)}
                      />
                      {o === "I"
                        ? "I · Incluir valor"
                        : "S · Substituir valor existente na rubrica"}
                    </label>
                  ))}
                </fieldset>
                {operacao === "I" &&
                  grupo.some((l) => l.estado === "CONCILIADO") && (
                    <p className="text-amber-900">
                      Há valores já conciliados. Confira o risco de duplicidade
                      antes de incluir novamente.
                    </p>
                  )}
              </>
            )}
            {erro && (
              <p role="alert" className="text-red-700">
                {erro}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                className={botao}
                disabled={gerando}
                onClick={() => abrir(false)}
              >
                Voltar
              </button>
              <button
                className={botao + " bg-[#002f6c] text-white"}
                disabled={!grupo.length || gerando}
                onClick={gerar}
              >
                {gerando ? "Gerando…" : "Baixar TXT"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
