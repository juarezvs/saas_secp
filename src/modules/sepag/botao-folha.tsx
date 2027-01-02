"use client";
import { useState, useTransition } from "react";
import { FileDown } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { moeda } from "@/modules/recesso-forense/application/services/folha-recesso";
import { calcularIR, nmValido, tabelaRra } from "./irrf";
import {
  rubricaIR,
  folhaSarh,
  rubrica,
  estimativaTeste,
  permitido,
  type Linha,
} from "./dominio";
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
  previa,
  competencia,
  linhas,
  ocupado,
  avisar,
}: {
  recesso: string;
  previa: boolean;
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
  const [pagamento, informar] = useState("");
  const ir = rubricaIR(competencia, pagamento);
  const [meses, definirMeses] = useState("1");
  const rra = ir === 511157;
  const nm = rra ? Number(meses) : 1;
  const titulo = previa ? "Exportação de Teste" : "Exportação para Folha";
  const elegiveis = previa
    ? linhas.filter((l) => estimativaTeste(l) !== null)
    : linhas.filter((l) => permitido("exportar", l) && l.folha);
  const chaves = previa
    ? []
    : [...new Set(elegiveis.map((l) => l.folha!.chave))].sort();
  const chave = previa
    ? competencia + "-01"
    : chaves.length === 1
      ? chaves[0]
      : folha;
  const grupo = previa
    ? elegiveis
    : elegiveis.filter((l) => l.folha!.chave === chave);
  const codigo = previa
    ? ir
      ? rubrica(competencia, pagamento)
      : null
    : grupo[0]?.folha?.rubrica;
  const bruto = grupo.reduce((s, l) => s + (l.memoria.total ?? 0), 0);
  const total = moeda(bruto);
  const impedimento = !ir
    ? ""
    : !previa &&
        grupo.length > 0 &&
        grupo.some((l) => l.folha?.rubrica !== rubrica(competencia, pagamento))
      ? "O exercício de pagamento difere do lote confirmado. Confira a folha de destino."
      : rra && !tabelaRra(pagamento)
        ? "Sem tabela de IRRF para o pagamento."
        : !nmValido(nm)
          ? "Informe um número inteiro positivo de meses."
          : "";
  const calculos =
    ir && !impedimento
      ? grupo.map((l) =>
          calcularIR(
            (previa ? estimativaTeste(l) : l.memoria.total) ?? 0,
            competencia,
            pagamento,
            nm,
          ),
        )
      : [];
  const imposto = calculos.reduce((s, c) => s + c.imposto, 0);
  const omitidos = calculos.filter((c) => !c.incluirIR).length;
  const lancamentos = grupo.length * 2 - omitidos;
  function gerar() {
    iniciar(async () => {
      falha("");
      try {
        const res = await exportarFolha({
          recesso,
          competencia,
          chave,
          operacao,
          pagamento,
          ...(rra ? { nm } : {}),
          ...(previa ? { teste: true } : {}),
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
          (previa ? "TXT de teste gerado para " : "TXT gerado para ") +
            dataBr(competencia) +
            " · " +
            lancamentos +
            " lançamento(s)" +
            (previa ? "" : " · " + total),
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
          informar("");
          definirMeses("1");
          definir("I");
          falha("");
          abrir(true);
        }}
      >
        <FileDown size={15} /> {titulo} · {dataBr(competencia)}
      </button>
      {aberto && (
        <Modal
          open
          title={titulo + " · " + dataBr(competencia)}
          description={
            previa
              ? "PRÉVIA · Arquivo de teste com valores provisórios. Não importe na folha de produção."
              : "TXT para importação no SARH. O download não lança valores na folha."
          }
          onOpenChange={(v) => {
            if (!gerando) abrir(v);
          }}
          className="max-h-[92dvh] overflow-y-auto"
        >
          <div className="space-y-4 text-sm">
            <p>
              O arquivo considera todos os resultados dos filtros na competência
              {previa
                ? ". Somente dias com ponto completo entram na estimativa. O vínculo é consultado na folha mensal da competência."
                : ", independentemente das linhas marcadas."}
            </p>
            {linhas.length !== elegiveis.length && (
              <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
                {linhas.length - elegiveis.length} de {linhas.length}{" "}
                registro(s) fora da exportação.{" "}
                {previa
                  ? "Confira se há ponto completo, base disponível e datas sem duplicidade."
                  : "Somente lotes confirmados sem divergências ou alertas podem ser exportados."}
              </p>
            )}
            {(chaves.length > 0 || (previa && grupo.length > 0)) && (
              <>
                {!previa && (
                  <label className="block font-medium">
                    Folha de destino
                    <select
                      className="mt-1 w-full rounded-lg border bg-white p-2"
                      value={chave}
                      disabled={gerando}
                      onChange={(e) => {
                        escolher(e.target.value);
                        informar("");
                        definirMeses("1");
                        falha("");
                      }}
                    >
                      {chaves.length > 1 && (
                        <option value="">Selecione a chave da folha</option>
                      )}
                      {chaves.map((c) => (
                        <option key={c} value={c}>
                          {folhaSarh(c)} ·{" "}
                          {elegiveis.filter((l) => l.folha?.chave === c).length}{" "}
                          lançamento(s)
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {grupo.length > 0 && (
                  <div className="rounded-lg bg-blue-50 p-3 text-blue-950">
                    {!previa && grupo[0]?.folha?.descricao && (
                      <p className="mb-2 font-semibold">
                        Folha {folhaSarh(chave)} · {grupo[0].folha.descricao}
                      </p>
                    )}
                    <label className="block font-semibold">
                      Quando será o pagamento?
                      <input
                        type="month"
                        className="mt-1 block w-full rounded-lg border bg-white p-2"
                        required
                        min={competencia}
                        value={pagamento}
                        disabled={gerando}
                        onChange={(e) => {
                          informar(e.target.value);
                          falha("");
                        }}
                      />
                    </label>
                    {pagamento && !ir && (
                      <p role="alert" className="mt-2 text-red-700">
                        O pagamento não pode ser anterior à competência
                        trabalhada.
                      </p>
                    )}
                    {ir && (
                      <>
                        <p className="mt-2 font-medium">
                          Horas extras · {codigo}{" "}
                          {!previa && <strong>· {total}</strong>}
                        </p>
                        <p>
                          IR · {ir} ·{" "}
                          {rra
                            ? "DEA / RRA · tributação exclusiva na fonte"
                            : "27,5% do bruto por servidor"}
                        </p>
                        {rra && (
                          <label className="mt-2 block font-medium">
                            Número de meses (NM) por servidor
                            <input
                              type="number"
                              min="1"
                              step="1"
                              disabled={gerando}
                              className="ml-2 w-20 rounded border bg-white p-1"
                              value={meses}
                              onChange={(e) => {
                                definirMeses(e.target.value);
                                falha("");
                              }}
                            />
                            <small className="block">
                              O SARH identifica um mês pela competência. O NM
                              vale para todo o arquivo e aparece no nome do TXT.
                              Para mais de um mês, confira o NM no SARH antes da
                              importação.
                            </small>
                          </label>
                        )}
                        {impedimento ? (
                          <p
                            role="alert"
                            className="mt-2 rounded bg-amber-50 p-2 text-amber-950"
                          >
                            {impedimento}
                          </p>
                        ) : (
                          !previa && (
                            <p className="mt-2">
                              IRRF {moeda(imposto)} ·{" "}
                              <strong>
                                Líquido após IR {moeda(bruto - imposto)}
                              </strong>
                            </p>
                          )
                        )}
                        {omitidos > 0 && (
                          <p className="mt-2 rounded bg-amber-50 p-2 text-amber-950">
                            {omitidos} servidor(es) com IRRF zero. A rubrica
                            511157 será omitida.{" "}
                            {operacao === "S" &&
                              "Confira se há desconto anterior no SARH. A omissão não envia uma ordem para zerá-lo."}
                          </p>
                        )}
                        <p className="mt-2 text-xs">
                          {grupo.length} servidor(es) · {lancamentos}{" "}
                          lançamentos · Referência {dataBr(competencia)}
                        </p>
                      </>
                    )}
                    <details className="mt-2">
                      <summary className="cursor-pointer">
                        Conferir lançamentos
                      </summary>
                      <ul className="mt-2 max-h-44 overflow-y-auto">
                        {grupo.map((l, i) => (
                          <li
                            className="flex justify-between gap-2 border-t py-1"
                            key={l.id}
                          >
                            <span>
                              {l.memoria.matricula} · {l.memoria.nome}
                            </span>
                            <span className="whitespace-nowrap">
                              {previa ? (
                                "Estimativa"
                              ) : (
                                <>
                                  {moeda(l.memoria.total)}
                                  {calculos[i] && (
                                    <small className="block text-right">
                                      {String(calculos[i].aliquota).replace(
                                        ".",
                                        ",",
                                      )}
                                      % · Dedução {moeda(calculos[i].deducao)}
                                      <br />
                                      IR {moeda(calculos[i].imposto)} · Líquido{" "}
                                      {moeda(calculos[i].liquido)}
                                    </small>
                                  )}
                                </>
                              )}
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
                disabled={!grupo.length || !ir || !!impedimento || gerando}
                onClick={gerar}
              >
                {gerando
                  ? "Gerando…"
                  : previa
                    ? "Baixar TXT de teste"
                    : "Baixar TXT"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
