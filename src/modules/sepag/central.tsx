"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCheck,
  Undo2,
  ArchiveRestore,
  Check,
  RefreshCw,
  FileDown,
  Flag,
  Scale,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { horas } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { moeda } from "@/modules/recesso-forense/application/services/folha-recesso";
import {
  estados,
  folhaSarh,
  origem,
  permissao,
  permitido,
  rubrica,
  type Linha,
  type Acao,
} from "./dominio";
import { BotaoFolha } from "./botao-folha";
import { executarSepag, folhasRecesso } from "./acoes";
import { Detalhes, dataBr } from "./detalhes";

const acoes = {
  conferir: ["Conferir", Check],
  cancelarConferencia: ["Cancelar Conferência", Undo2],
  pendencia: ["Registrar pendência", Flag],
  confirmar: ["Confirmar lote", CheckCheck],
  desconfirmar: ["Desconfirmar Lote", ArchiveRestore],
  exportar: ["Exportar", FileDown],
  conciliar: ["Conciliar SARH", Scale],
} as const;
const campo = "rounded-lg border bg-white px-3 py-2 text-sm";
const botao =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold enabled:hover:bg-blue-50 disabled:opacity-40";
const total = (lista: Linha[]) =>
  moeda(lista.reduce((s, l) => s + (l.memoria.total ?? 0), 0));
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function Central({
  linhas,
  recesso,
  permissoes,
  previa = false,
}: {
  linhas: Linha[];
  recesso: string;
  permissoes: string[];
  previa?: boolean;
}) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const [busca, buscar] = useState(""),
    [mes, periodo] = useState(""),
    [estado, filtrar] = useState("");
  const [ids, marcar] = useState<string[]>([]);
  const [acao, abrir] = useState<Acao>(),
    [detalheId, ver] = useState<string>();
  const detalhe = linhas.find((l) => l.id === detalheId);
  const podeAjustar = permissoes.includes(permissao("ajustar-base"));
  const [chave, definir] = useState(""),
    [mensagem, avisar] = useState(""),
    [erro, falha] = useState("");
  const filtradas = linhas.filter(
    ({ memoria: m, lote }) =>
      (!mes || m.competencia === mes) &&
      norm([m.nome, m.matricula, m.unidade, lote].join(" ")).includes(
        norm(busca),
      ),
  );
  const visiveis = filtradas.filter((l) => !estado || l.estado === estado);
  const selecionadas = visiveis.filter((l) => ids.includes(l.id)),
    primeira = selecionadas[0];
  const [folhas, listar] = useState<{ chave: string; descricao: string }[]>([]);
  const [consultando, consultar] = useTransition();
  function buscarFolhas() {
    definir("");
    listar([]);
    falha("");
    consultar(async () => {
      try {
        const resposta = await folhasRecesso(
          recesso,
          primeira.memoria.competencia,
        );
        if (resposta.folhas) listar(resposta.folhas);
        else falha(resposta.erro);
      } catch {
        falha("Falha ao consultar o SARH. Tente novamente.");
      }
    });
  }
  const reversao = acao === "desconfirmar" || acao === "cancelarConferencia";
  const envolvidos =
    acao === "desconfirmar" && primeira?.lote
      ? linhas.filter((l) => l.lote === primeira.lote)
      : selecionadas;
  const codigo = rubrica(primeira?.memoria.competencia ?? "", chave);
  const mesma = selecionadas.every(
    (l) =>
      l.memoria.competencia === primeira.memoria.competencia &&
      l.lote === primeira.lote,
  );
  const fechar = () => {
    abrir(undefined);
    ver(undefined);
    definir("");
    falha("");
  };
  function executar(form: FormData) {
    if (!acao) return;
    iniciar(async () => {
      falha("");
      avisar("");
      try {
        const resposta = await executarSepag({
          recesso,
          acao,
          itens: envolvidos.map(({ id, versao, resumo }) => ({
            id,
            versao,
            resumo,
          })),
          motivo: form.get("motivo") ?? "",
          validou: form.has("validou"),
          folha:
            acao === "confirmar"
              ? {
                  chave,
                  rubrica: codigo,
                  processo: form.get("processo"),
                  empenho: form.get("empenho"),
                }
              : undefined,
        });
        if ("erro" in resposta) {
          falha(resposta.erro);
          return;
        }
        if (resposta.linhas) {
          const { baixar } = await import("./exportar");
          await baixar(resposta.linhas, String(form.get("formato")));
        } else {
          marcar([]);
          router.refresh();
        }
        fechar();
        avisar(resposta.ok);
      } catch {
        falha("Falha na operação. Atualize para verificar o resultado.");
      }
    });
  }
  return (
    <div className="space-y-3 text-sm text-slate-800">
      {previa ? (
        <aside
          role="note"
          className="rounded-lg border border-amber-300 border-l-4 bg-amber-50 px-4 py-3 text-amber-950"
        >
          <strong className="block">
            PRÉVIA · Recesso ainda não liberado para a folha
          </strong>
          <p>
            Os dados são provisórios.{" "}
            {podeAjustar && "Você pode ajustar as bases para revisão."} A
            totalização financeira será feita após a liberação para a folha, com
            as horas em pecúnia aceitas pela SECAD.
          </p>
        </aside>
      ) : (
        <>
          <p className="text-slate-600">
            Somente pecúnia aceita pela SECAD. Selecione uma competência por
            vez. A confirmação no SECP não efetua o pagamento.
          </p>
          <div className="flex flex-wrap gap-2">
            {Object.entries({ TODOS: "Todos", ...estados }).map(([k, t]) => {
              const filtro = k === "TODOS" ? "" : k;
              const grupo = filtradas.filter(
                (l) => !filtro || l.estado === filtro,
              );
              return (
                <button
                  key={k}
                  aria-pressed={estado === filtro}
                  onClick={() => {
                    filtrar(filtro);
                    marcar([]);
                  }}
                  className={
                    "min-w-32 flex-1 rounded-xl border p-3 text-left text-xs " +
                    (estado === filtro
                      ? "border-blue-600 bg-blue-50"
                      : "bg-white hover:border-blue-400")
                  }
                >
                  <span className="flex justify-between gap-2">
                    {t}
                    <b>{grupo.length}</b>
                  </span>
                  <strong className="mt-1 block text-sm text-[#002f6c]">
                    {total(grupo)}
                  </strong>
                </button>
              );
            })}
          </div>
        </>
      )}
      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap gap-2 p-3">
          <input
            type="search"
            aria-label="Buscar servidor ou lote"
            placeholder={
              previa
                ? "Nome, matrícula ou unidade"
                : "Nome, matrícula, unidade ou lote"
            }
            className={campo + " min-w-52 flex-1"}
            value={busca}
            onChange={(e) => {
              buscar(e.target.value);
              marcar([]);
            }}
          />
          <select
            aria-label="Competência"
            className={campo}
            value={mes}
            onChange={(e) => {
              periodo(e.target.value);
              marcar([]);
            }}
          >
            <option value="">Todas as competências</option>
            {[...new Set(linhas.map((l) => l.memoria.competencia))]
              .sort()
              .map((m) => (
                <option key={m} value={m}>
                  {dataBr(m)}
                </option>
              ))}
          </select>
          <button
            className={botao}
            disabled={ocupado}
            onClick={() => {
              marcar([]);
              avisar("");
              iniciar(() => router.refresh());
            }}
          >
            <RefreshCw size={15} />
            Atualizar bases
          </button>
        </div>
        {(!previa || permissoes.includes(permissao("exportar"))) && (
          <div className="flex flex-wrap items-center gap-2 border-y bg-slate-50 p-3 text-[#002f6c]">
            {!previa &&
              (Object.keys(acoes) as Acao[])
                .filter((a) => permissoes.includes(permissao(a)))
                .map((a) => {
                  const [titulo, Icone] = acoes[a];
                  return (
                    <button
                      className={botao + " bg-white"}
                      key={a}
                      disabled={
                        ocupado ||
                        !primeira ||
                        !mesma ||
                        selecionadas.length > 200 ||
                        !selecionadas.every((l) => permitido(a, l))
                      }
                      onClick={() => {
                        abrir(a);
                        if (a === "confirmar") buscarFolhas();
                      }}
                    >
                      <Icone size={15} />
                      {titulo}
                    </button>
                  );
                })}
            {permissoes.includes(permissao("exportar")) &&
              [...new Set(visiveis.map((l) => l.memoria.competencia))]
                .sort()
                .map((competencia) => (
                  <BotaoFolha
                    key={competencia}
                    previa={previa}
                    recesso={recesso}
                    competencia={competencia}
                    linhas={visiveis.filter(
                      (l) => l.memoria.competencia === competencia,
                    )}
                    ocupado={ocupado}
                    avisar={avisar}
                  />
                ))}
            {!previa && (
              <span className="ml-auto text-xs font-semibold">
                {selecionadas.length} selecionado(s) · {total(selecionadas)}
              </span>
            )}
          </div>
        )}
        <p role="status" className="px-3 text-sm text-[#002f6c]">
          {ocupado
            ? "Processando…"
            : !mesma
              ? "Selecione itens da mesma competência e do mesmo lote."
              : selecionadas.length > 200
                ? "Limite de 200 itens por operação."
                : mensagem}
        </p>
        <div className="max-h-[58vh] overflow-auto">
          <table className="w-full text-left text-xs tabular-nums [&_td]:p-3 [&_th]:p-3">
            <thead className="sticky top-0 bg-slate-100 text-[#002f6c]">
              <tr>
                {!previa && (
                  <th>
                    <input
                      aria-label="Selecionar todos os visíveis"
                      type="checkbox"
                      checked={
                        !!visiveis.length && visiveis.length === ids.length
                      }
                      onChange={(e) =>
                        marcar(
                          e.target.checked ? visiveis.map((l) => l.id) : [],
                        )
                      }
                    />
                  </th>
                )}
                {(previa
                  ? [
                      "Servidor / Unidade",
                      "Competência",
                      "Horas previstas",
                      "Horas consideradas",
                      "Base",
                      "Hora de recesso",
                      "Dias com ponto",
                    ]
                  : [
                      "Servidor / Unidade",
                      "Competência",
                      "Horas",
                      "Base",
                      "Valor",
                      "Situação",
                      "Lote / Folha",
                    ]
                ).map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visiveis.map((l) => {
                const m = l.memoria,
                  ativo = ids.includes(l.id);
                return (
                  <tr
                    key={l.id}
                    className={
                      "border-t hover:bg-blue-50 " + (ativo ? "bg-blue-50" : "")
                    }
                  >
                    {!previa && (
                      <td>
                        <input
                          aria-label={
                            "Selecionar " + m.nome + " " + m.competencia
                          }
                          type="checkbox"
                          checked={ativo}
                          onChange={() =>
                            marcar(
                              ativo
                                ? ids.filter((id) => id !== l.id)
                                : [...ids, l.id],
                            )
                          }
                        />
                      </td>
                    )}
                    <td>
                      <button
                        className="text-left font-semibold text-blue-800 underline underline-offset-2"
                        onClick={() => ver(l.id)}
                      >
                        {m.nome}
                      </button>
                      <p>
                        {m.matricula} · {m.unidade}
                      </p>
                    </td>
                    <td>{dataBr(m.competencia)}</td>
                    {previa && (
                      <td>
                        {horas(m.dias.reduce((s, d) => s + d.previsto, 0))}
                      </td>
                    )}
                    <td>
                      {previa && !m.minPecunia ? "—" : horas(m.minPecunia)}
                    </td>
                    <td>
                      {moeda(m.base?.centavos ?? null)}
                      {m.ajustes && (
                        <p className="text-blue-800">
                          {m.conflitoBase
                            ? "Revisar ajustes"
                            : Object.keys(m.ajustes.dias).length
                              ? "Bases por dia"
                              : "Base ajustada"}
                        </p>
                      )}
                      {origem(m) && (
                        <p className="text-amber-800">Requisitado</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap font-semibold">
                      {moeda(previa ? m.referencias[0].horaRecesso : m.total)}
                    </td>
                    {previa ? (
                      <td>
                        <span className="rounded-full bg-amber-50 px-2 py-1 font-medium text-amber-900">
                          {m.dias.filter((d) => d.trabalhado > 0).length} de{" "}
                          {m.dias.length}
                        </span>
                      </td>
                    ) : (
                      <>
                        <td>
                          <span
                            className={
                              "rounded-full px-2 py-1 font-medium " +
                              (l.alerta ||
                              ["DIVERGENTE", "PENDENTE"].includes(l.estado)
                                ? "bg-amber-100 text-amber-900"
                                : l.estado === "CONCILIADO"
                                  ? "bg-green-100 text-green-900"
                                  : "bg-blue-50 text-blue-900")
                            }
                          >
                            {estados[l.estado]}
                          </span>
                          <p className="mt-2 max-w-60 break-words text-amber-900">
                            {l.alerta ||
                              (l.estado === "PENDENTE"
                                ? l.historico[0].motivo
                                : l.estado === "DIVERGENTE"
                                  ? l.historico[0].resultado?.mensagem
                                  : "")}
                          </p>
                        </td>
                        <td>
                          {l.lote && l.folha ? (
                            <button
                              title="Filtrar lote"
                              className="text-blue-800 underline"
                              onClick={() => {
                                buscar(l.lote!);
                                filtrar("");
                                marcar([]);
                              }}
                            >
                              {l.lote.slice(0, 8)} · {folhaSarh(l.folha.chave)}
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!visiveis.length && (
            <p className="p-8 text-center">
              Nenhum item para os filtros selecionados.
            </p>
          )}
        </div>
        <footer className="border-t p-3 text-xs">
          {visiveis.length} item(ns) ·{" "}
          {previa
            ? "Clique no nome para consultar os dias e as portarias. Só entram na prévia horas com ponto completo, limitadas à convocação."
            : "Clique no nome para ver a memória e o histórico. Totais incluem apenas valores calculados."}
        </footer>
      </section>
      <Sheet
        open={!!detalhe || !!acao}
        onOpenChange={(v) => {
          if (!v && !ocupado) fechar();
        }}
      >
        <SheetContent className="left-auto right-0 w-[min(44rem,100vw)] gap-4 overflow-auto p-6">
          <SheetTitle className="pr-10 text-lg font-semibold text-[#002f6c]">
            {acao ? acoes[acao][0] : "Memória de cálculo"}
          </SheetTitle>
          <SheetDescription>Recesso forense · SEPAG</SheetDescription>
          {detalhe && (
            <Detalhes
              linha={detalhe}
              previa={previa}
              recesso={recesso}
              podeAjustar={podeAjustar}
              competencias={linhas.filter(
                (l) => l.memoria.id === detalhe.memoria.id,
              )}
              aoSalvar={() => {
                marcar([]);
                avisar("Base atualizada. Confira os valores recalculados.");
              }}
            />
          )}
          {acao && primeira && (
            <form
              className="grid gap-4 text-sm"
              onSubmit={(e) => {
                e.preventDefault();
                executar(new FormData(e.currentTarget));
              }}
            >
              <b>
                {dataBr(primeira.memoria.competencia)} · {envolvidos.length}{" "}
                item(ns) · {total(envolvidos)}
              </b>
              {acao === "cancelarConferencia" && (
                <p>
                  Os itens voltarão para “A conferir”. Os ajustes de base e o
                  histórico serão mantidos.
                </p>
              )}
              {acao === "desconfirmar" && (
                <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-amber-950">
                  <strong>
                    Lote {primeira.lote?.slice(0, 8)} · Folha{" "}
                    {folhaSarh(primeira.folha!.chave)}
                  </strong>
                  <p>
                    Esta ação atinge o lote inteiro, inclusive itens fora do
                    filtro. Os itens voltarão a “Conferido”. Se a origem mudou,
                    precisarão de nova conferência.
                  </p>
                  <p>
                    O SECP consulta o SARH e bloqueia a reversão se houver
                    lançamentos. Descarte os arquivos TXT anteriores deste lote.
                  </p>
                  <label>
                    <input type="checkbox" required /> Confirmo a desconfirmação
                    de todos os itens listados.
                  </label>
                </div>
              )}
              <ul className="max-h-52 overflow-auto">
                {envolvidos.map(({ memoria: m }) => (
                  <li
                    className="flex justify-between gap-2 border-b py-2"
                    key={m.id}
                  >
                    <span>
                      {m.matricula} · {m.nome}
                      {origem(m) ? " · Requisitado" : ""}
                    </span>
                    <strong>{moeda(m.total)}</strong>
                  </li>
                ))}
              </ul>
              {acao === "conferir" &&
                selecionadas.some((l) => origem(l.memoria)) && (
                  <label>
                    <input name="validou" required type="checkbox" /> Validei a
                    remuneração de origem de todos os requisitados selecionados.
                  </label>
                )}
              {acao === "confirmar" && (
                <>
                  <div className="grid min-w-0 gap-2">
                    <label className="grid min-w-0 gap-1">
                      Folha suplementar de recesso no SARH
                      <select
                        aria-label="Folha suplementar de recesso no SARH"
                        required
                        className={campo + " w-full min-w-0"}
                        disabled={consultando || ocupado || !folhas.length}
                        value={chave}
                        onChange={(e) => definir(e.target.value)}
                      >
                        <option value="">
                          {consultando
                            ? "Consultando o SARH…"
                            : "Selecione a folha"}
                        </option>
                        {folhas.map((f) => (
                          <option key={f.chave} value={f.chave}>
                            {folhaSarh(f.chave)} · {f.descricao}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="text-xs text-slate-600">
                      O identificador segue o formato mês/ano–número do SARH. A
                      chave identifica a folha de destino e não define a data de
                      pagamento.
                    </p>
                    {chave && (
                      <p className="rounded bg-blue-50 p-2">
                        {folhas.find((f) => f.chave === chave)?.descricao} ·
                        Chave {dataBr(chave)}
                      </p>
                    )}
                    {!consultando && !folhas.length && (
                      <>
                        {!erro && (
                          <p role="status">
                            Nenhuma folha suplementar com RECESSO na descrição
                            foi encontrada a partir desta competência. Folhas de
                            teste não servem para confirmação oficial.
                          </p>
                        )}
                        <button
                          type="button"
                          className={botao}
                          onClick={buscarFolhas}
                        >
                          Consultar novamente
                        </button>
                      </>
                    )}
                  </div>
                  <label className="grid gap-1">
                    Processo SEI (opcional)
                    <input name="processo" maxLength={80} className={campo} />
                  </label>
                  <label className="grid gap-1">
                    Empenho (opcional)
                    <input name="empenho" maxLength={80} className={campo} />
                  </label>
                  {!!codigo && (
                    <label key={chave}>
                      <input required type="checkbox" /> Confirmo a rubrica{" "}
                      {codigo === 114050
                        ? "114050 · exercício corrente"
                        : "161094 · exercícios anteriores"}{" "}
                      e os valores. O lote será congelado no SECP.
                    </label>
                  )}
                </>
              )}
              {acao === "exportar" ? (
                <label className="grid gap-1">
                  Formato para conferência (sem importação automática)
                  <select name="formato" className={campo}>
                    <option value="xlsx">Excel</option>
                    <option value="csv">CSV</option>
                    <option value="pdf">PDF</option>
                  </select>
                </label>
              ) : acao === "conciliar" ? (
                <p>
                  Comparar a digitação e a ficha financeira da folha{" "}
                  {folhaSarh(primeira.folha!.chave)}. O SARH será apenas
                  consultado.
                </p>
              ) : (
                <textarea
                  className={campo}
                  name="motivo"
                  required={reversao || acao === "pendencia"}
                  maxLength={500}
                  aria-label={reversao ? "Motivo da reversão" : "Observação"}
                  placeholder={
                    reversao
                      ? "Motivo da reversão (obrigatório)"
                      : acao === "pendencia"
                        ? "Descreva a pendência"
                        : "Observação (opcional)"
                  }
                />
              )}
              {erro && (
                <p role="alert" className="text-red-700">
                  {erro}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={botao}
                  disabled={ocupado}
                  onClick={fechar}
                >
                  Cancelar
                </button>
                <button
                  className="rounded-lg bg-[#002f6c] px-4 py-2 text-white disabled:opacity-50"
                  disabled={
                    ocupado ||
                    (acao === "confirmar" && (!codigo || consultando))
                  }
                >
                  {ocupado ? "Aguarde…" : acoes[acao][0]}
                </button>
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
