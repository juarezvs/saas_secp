"use client";
import {
  useState,
  useTransition,
  useImperativeHandle,
  useRef,
  type Ref,
} from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import {
  moeda,
  valorPecunia,
} from "@/modules/recesso-forense/application/services/folha-recesso";
import { horas } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { ajustar, baseDia, parcelas, type Mudanca } from "./bases";
import { salvarBase } from "./ajustar-base";
import type { Linha } from "./dominio";

const dataBr = (s: string) => s.split("-").reverse().join("/");
const botao =
  "inline-flex items-center justify-center gap-1 rounded-lg border bg-white px-3 py-2 text-xs font-semibold text-blue-950 hover:bg-blue-50 disabled:opacity-40";
const campo =
  "w-full rounded-lg border bg-white p-2 text-right tabular-nums text-slate-900";
const fmt = (n: number | null) =>
  n === null ? null : (n / 100).toFixed(2).replace(".", ",");
function centavos(texto: string) {
  const v = texto.trim();
  if (
    !/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(v) &&
    !/^-?\d+\.\d{1,2}$/.test(v)
  )
    return NaN;
  const numero =
    v.includes(",") || /\.\d{3}$/.test(v)
      ? v.replaceAll(".", "").replace(",", ".")
      : v;
  return Math.round(Number(numero) * 100);
}

type Props = {
  linha: Linha;
  indice: number | null;
  recesso: string;
  podeAjustar: boolean;
  navegar: (passo: number) => void;
  anterior: boolean;
  proximo: boolean;
  fechar: () => void;
  aoSalvar: () => void;
};
export function ModalBase(props: Props) {
  const { linha: l, indice, fechar } = props;
  const m = l.memoria;
  const confirmar = useRef<() => boolean>(null);
  const [salvo, registrar] = useState("");
  const id = l.id + ":" + indice + ":";
  return (
    <Modal
      open
      onOpenChange={(aberto) => {
        if (!aberto && confirmar.current?.()) fechar();
      }}
      title={
        indice !== null ? "Base e demonstrativo do dia" : "Base da competência"
      }
      description={m.matricula + " · " + m.nome + " · " + dataBr(m.competencia)}
      className="max-h-[92dvh] w-[min(96vw,54rem)] overflow-y-auto p-4 sm:p-6"
    >
      <Editor
        key={id + l.versao + ":" + l.resumo}
        {...props}
        confirmar={confirmar}
        salvo={salvo === id + l.versao}
        navegar={(passo) => {
          registrar("");
          props.navegar(passo);
        }}
        aoSalvar={() => {
          registrar(id + (l.versao + 1));
          props.aoSalvar();
        }}
      />
    </Modal>
  );
}
function Editor({
  confirmar,
  salvo,
  linha: l,
  indice,
  recesso,
  podeAjustar,
  navegar,
  anterior,
  proximo,
  fechar,
  aoSalvar,
}: Props & { confirmar: Ref<() => boolean>; salvo: boolean }) {
  const m = l.memoria;
  const d = indice === null ? null : m.dias[indice];
  const data = d?.data ?? null;
  const previa = m.revisao === "PREVIA";
  const original = m.conflitoBase ? m.base : (m.ajustes?.original ?? m.base);
  const excecao = data && !m.conflitoBase ? m.ajustes?.dias[data] : undefined;
  const padrao = original ? parcelas(original) : [];
  const mensal = m.conflitoBase ? padrao : (m.ajustes?.mensal ?? padrao);
  const atuais = excecao?.valores ?? mensal;
  const [valores, editar] = useState(() => atuais.map(fmt));
  const [fixo, definirFixo] = useState(() => fmt(excecao?.fixo ?? null));
  const [motivo, justificar] = useState("");
  const [restaurar, definirRestaurar] = useState(false);
  const [erro, falha] = useState("");
  const [salvando, iniciar] = useTransition();
  const router = useRouter();
  const autorizado = podeAjustar && !l.lote;
  const editavel =
    autorizado &&
    !!original &&
    !m.conflitoBase &&
    (!d ||
      (d.minutos > 0 && m.dias.filter((x) => x.data === data).length === 1));
  const alterado =
    restaurar ||
    fixo !== fmt(excecao?.fixo ?? null) ||
    (fixo === null && valores.some((v, i) => v !== fmt(atuais[i])));
  const confirmarSaida = () =>
    !salvando &&
    (!(alterado || motivo.trim()) ||
      window.confirm("Descartar as alterações não salvas?"));
  useImperativeHandle(confirmar, () => confirmarSaida);
  function trocar(i: number, v: string | null) {
    editar(valores.map((valor, j) => (j === i ? v : valor)));
    falha("");
  }
  const mudanca: Mudanca = restaurar
    ? m.conflitoBase
      ? { tipo: "descartar", data: null }
      : { tipo: "restaurar", data }
    : fixo !== null && data
      ? { tipo: "fixo", data, centavos: centavos(fixo) }
      : {
          tipo: "rubricas",
          data,
          valores: valores.map((v) => (v === null ? null : centavos(v))),
        };
  let proposta = m,
    aviso = "";
  if (alterado) {
    try {
      proposta = ajustar(m, mudanca).memoria;
    } catch (e) {
      aviso = e instanceof Error ? e.message : "Verifique os valores.";
    }
  }
  const base =
    aviso || proposta.conflitoBase
      ? null
      : data
        ? baseDia(proposta, data)
        : (proposta.base?.centavos ?? null);
  const hora = base ? valorPecunia(60, base, m.percentual) : null;
  const podeRestaurar = m.conflitoBase
    ? autorizado && !d && !!original
    : editavel && (d ? !!excecao : mensal.some((v, i) => v !== padrao[i]));
  function salvar() {
    iniciar(async () => {
      falha("");
      try {
        const res = await salvarBase({
          recesso,
          servidor: m.id,
          competencia: m.competencia,
          versao: l.versao,
          resumo: l.resumo,
          motivo,
          mudanca,
        });
        if (res.erro) {
          falha(res.erro);
          return;
        }
        aoSalvar();
        router.refresh();
      } catch {
        falha("Falha ao salvar. Atualize a Central antes de tentar novamente.");
      }
    });
  }
  return (
    <div className="space-y-4 text-sm">
      {d && (
        <div className="sticky -top-4 z-10 flex items-center justify-between gap-1 border-b bg-card py-2 sm:-top-6">
          <button
            className={botao}
            aria-label="Dia anterior"
            disabled={!anterior || salvando}
            onClick={() => {
              if (confirmarSaida()) navegar(-1);
            }}
          >
            <ChevronLeft size={16} />
            <span className="hidden sm:inline">Anterior</span>
          </button>
          <div className="text-center" aria-live="polite">
            <b>{dataBr(d.data)}</b>
            <p className="text-xs">Portaria {d.portaria}</p>
          </div>
          <button
            className={botao}
            aria-label="Próximo dia"
            disabled={!proximo || salvando}
            onClick={() => {
              if (confirmarSaida()) navegar(1);
            }}
          >
            <span className="hidden sm:inline">Próximo</span>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {salvo && !alterado && (
        <p
          role="status"
          className="rounded-lg bg-emerald-50 p-2 text-emerald-900"
        >
          Ajuste salvo. Valores recalculados.
        </p>
      )}
      {previa && (
        <p className="rounded-lg bg-amber-50 p-2 font-medium text-amber-950">
          PRÉVIA · Os ajustes são provisórios até a liberação e a conferência.
        </p>
      )}
      <p>
        {l.lote
          ? "Lote confirmado. Memória preservada para consulta."
          : m.conflitoBase
            ? "Origem alterada. Restaure os ajustes na base da competência para continuar."
            : !original
              ? "Base não disponível no SARH."
              : d
                ? !d.minutos
                  ? "Sem trabalho apurado. A base deste dia está disponível apenas para consulta."
                  : excecao
                    ? "Este dia possui uma base específica."
                    : "O dia segue a competência. Alterações aqui valem só para esta data."
                : "As alterações valem para esta competência do servidor. Dias com base específica são preservados."}
      </p>
      <div
        className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-3 text-slate-900 sm:grid-cols-4"
        aria-live="polite"
      >
        {[
          ["Base SARH", moeda(original?.centavos ?? null)],
          ["Base aplicada", moeda(base)],
          ["Hora de recesso", moeda(hora)],
          d
            ? [
                previa ? "Estimativa do dia" : "Valor do dia",
                d.minutos && base
                  ? moeda(valorPecunia(d.minutos, base, m.percentual))
                  : "—",
              ]
            : previa
              ? ["Adicional", m.percentual + "%"]
              : ["Total da competência", aviso ? "—" : moeda(proposta.total)],
        ].map(([label, v]) => (
          <div key={label}>
            <p className="text-xs">{label}</p>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {d && (
        <div className="space-y-1 text-xs">
          <p>
            Limite {horas(d.previsto)} · Trabalhado {horas(d.trabalhado)} ·
            Considerado {horas(d.minutos)} · {d.chefia}
          </p>
          {base && d.minutos > 0 ? (
            <>
              <p>
                Hora normal {moeda(Math.round(base / 200))} · Adicional{" "}
                {m.percentual}%
              </p>
              <p className="font-semibold">
                {moeda(base)} ÷ 200 × (1 + {m.percentual}%) × {d.minutos} min ÷
                60 = {moeda(valorPecunia(d.minutos, base, m.percentual))}
              </p>
              <p>O arredondamento é feito no valor final do dia.</p>
            </>
          ) : null}
        </div>
      )}
      <fieldset className="space-y-3" disabled={salvando}>
        {editavel && d && !restaurar && (
          <div className="flex flex-wrap gap-2">
            <button
              className={botao}
              aria-pressed={fixo === null}
              onClick={() => definirFixo(null)}
            >
              Compor por rubricas
            </button>
            <button
              className={botao}
              aria-pressed={fixo !== null}
              onClick={() => definirFixo(fixo ?? fmt(baseDia(m, d.data)) ?? "")}
            >
              Informar base do dia
            </button>
          </div>
        )}
        {fixo !== null && !restaurar ? (
          <div>
            {editavel && (
              <label className="block max-w-60">
                Base do dia (R$)
                <input
                  className={campo}
                  inputMode="decimal"
                  value={fixo}
                  onChange={(e) => definirFixo(e.target.value)}
                />
              </label>
            )}
            <p className="mt-1 text-xs">
              A base informada substitui a soma das rubricas somente neste dia.
            </p>
          </div>
        ) : (
          original && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs [&_td]:p-2 [&_th]:p-2">
                <thead className="bg-slate-100 text-slate-900">
                  <tr>
                    <th>Rubrica</th>
                    <th className="text-right">SARH</th>
                    <th className="text-right">Aplicado (R$)</th>
                    {editavel && !restaurar && <th>Ação</th>}
                  </tr>
                </thead>
                <tbody>
                  {original.rubricas.map((r, i) => {
                    const valor = restaurar
                      ? fmt(data ? mensal[i] : padrao[i])
                      : valores[i];
                    return (
                      <tr key={i} className="border-b">
                        <td>
                          {r.codigo} · {r.descricao}
                        </td>
                        <td className="whitespace-nowrap text-right">
                          {moeda(r.centavos)}
                        </td>
                        <td className="text-right">
                          {valor === null ? (
                            <span className="text-amber-800">Excluída</span>
                          ) : editavel && !restaurar ? (
                            <input
                              aria-label={"Valor da rubrica " + r.codigo}
                              className={campo + " min-w-28 max-w-36"}
                              inputMode="decimal"
                              value={valor}
                              onChange={(e) => trocar(i, e.target.value)}
                            />
                          ) : (
                            moeda(centavos(valor))
                          )}
                        </td>
                        {editavel && !restaurar && (
                          <td>
                            <button
                              className={botao}
                              aria-label={
                                (valor === null ? "Reincluir" : "Excluir") +
                                " rubrica " +
                                r.codigo
                              }
                              onClick={() =>
                                trocar(
                                  i,
                                  valor === null
                                    ? fmt(atuais[i] ?? r.centavos)
                                    : null,
                                )
                              }
                            >
                              {valor === null ? (
                                <>
                                  <RotateCcw size={14} />
                                  Reincluir
                                </>
                              ) : (
                                <>
                                  <Trash2 size={14} />
                                  Excluir
                                </>
                              )}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
        {podeRestaurar && (
          <button
            className={botao}
            onClick={() => definirRestaurar(!restaurar)}
          >
            <RotateCcw size={14} />
            {restaurar
              ? "Cancelar restauração"
              : m.conflitoBase
                ? "Descartar todos os ajustes"
                : d
                  ? "Usar base da competência"
                  : "Restaurar rubricas do SARH"}
          </button>
        )}
        {alterado && (
          <label className="block">
            Motivo do ajuste
            <textarea
              className="mt-1 w-full rounded-lg border p-2"
              maxLength={500}
              value={motivo}
              onChange={(e) => justificar(e.target.value)}
              required
            />
            <span className="text-xs">
              O ajuste ficará registrado e exigirá nova conferência antes da
              confirmação.
            </span>
          </label>
        )}
      </fieldset>
      {(erro || aviso) && (
        <p role="alert" className="text-red-700">
          {erro || aviso}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          className={botao}
          disabled={salvando}
          onClick={() => {
            if (confirmarSaida()) fechar();
          }}
        >
          Voltar à memória
        </button>
        {(editavel || podeRestaurar) && (
          <button
            className="rounded-lg bg-[#002f6c] px-4 py-2 font-semibold text-white disabled:opacity-40"
            disabled={salvando || !alterado || !!aviso || !motivo.trim()}
            onClick={salvar}
          >
            {salvando ? "Salvando…" : "Salvar ajuste"}
          </button>
        )}
      </div>
    </div>
  );
}
