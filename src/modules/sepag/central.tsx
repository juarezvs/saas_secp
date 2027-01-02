"use client";
import { useState, useTransition, useRef } from "react";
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
import { AvisoLimiteRecesso } from "@/modules/recesso-forense/presentation/components/aviso-limite-recesso";
import { limiteMensal } from "@/modules/recesso-forense/application/services/limite-pecunia";
import { horas } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { moeda } from "@/modules/recesso-forense/application/services/folha-recesso";
import {
  resumoHoras,
  somenteFolgas,
  estimativaTeste,
  estados,
  folhaSarh,
  chaveSarh,
  mascararFolha,
  avisoReversao,
  origem,
  permissao,
  permitido,
  rubrica,
  type Linha,
  type Acao,
} from "./dominio";
import { DevolverPeriodoSepag } from "@/modules/recesso-forense/presentation/components/devolver-periodo-sepag";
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
  podeDevolver = false,
}: {
  linhas: Linha[];
  recesso: string;
  permissoes: string[];
  previa?: boolean;
  podeDevolver?: boolean;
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
  const [identificador, definir] = useState(""),
    [mensagem, avisar] = useState(""),
    [erro, falha] = useState("");
  const filtradas = linhas.filter(
    ({ memoria: m, lote }) =>
      (!mes || m.competencia === mes) &&
      norm([m.nome, m.matricula, m.unidade, lote].join(" ")).includes(
        norm(busca),
      ),
  );
  const porEstado = (filtro: string) =>
    filtradas.filter(
      (l) =>
        !filtro || (somenteFolgas(l.memoria) ? "FOLGAS" : l.estado) === filtro,
    );
  const visiveis = porEstado(estado);
  const financeiras = visiveis.filter((l) => !somenteFolgas(l.memoria));
  const selecionadas = financeiras.filter((l) => ids.includes(l.id)),
    primeira = selecionadas[0];
  const [folhas, listar] = useState<{ chave: string; descricao: string }[]>([]);
  const [descricao, descrever] = useState("");
  const [pagamento, pagar] = useState("");
  const [consultando, consultar] = useState(false);
  const ultima = useRef(0);
  const chave = chaveSarh(identificador);
  function buscarFolhas() {
    listar([]);
    void folhasRecesso(recesso, primeira.memoria.competencia)
      .then((res) => listar(res.folhas ?? []))
      .catch(() => listar([]));
  }
  async function identificar(valor: string) {
    const consulta = ++ultima.current;
    const formato = mascararFolha(valor);
    definir(formato);
    descrever("");
    pagar("");
    falha("");
    consultar(false);
    const id = chaveSarh(formato);
    if (!id) return;
    consultar(true);
    try {
      const resposta = await folhasRecesso(
        recesso,
        primeira.memoria.competencia,
        id,
      );
      if (consulta !== ultima.current) return;
      const folha = resposta.folhas?.find((f) => f.chave === id);
      if (!folha?.descricao) {
        falha(
          resposta.erro ??
            "Folha não encontrada no SARH. Confira o identificador.",
        );
        return;
      }
      descrever(folha.descricao);
      pagar(
        id.slice(0, 7) < primeira.memoria.competencia
          ? primeira.memoria.competencia
          : id.slice(0, 7),
      );
    } catch {
      if (consulta === ultima.current)
        falha("Não foi possível consultar o SARH.");
    } finally {
      if (consulta === ultima.current) consultar(false);
    }
  }
  const reversao = acao === "desconfirmar" || acao === "cancelarConferencia";
  const envolvidos =
    acao === "desconfirmar" && primeira?.lote
      ? linhas.filter((l) => l.lote === primeira.lote)
      : selecionadas;
  const codigo = descricao
    ? rubrica(primeira?.memoria.competencia ?? "", pagamento)
    : 0;
  const mesma = selecionadas.every(
    (l) =>
      l.memoria.competencia === primeira.memoria.competencia &&
      l.lote === primeira.lote,
  );
  const fechar = () => {
    abrir(undefined);
    ver(undefined);
    ultima.current++;
    definir("");
    descrever("");
    pagar("");
    consultar(false);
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
                  descricao,
                  pagamento,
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
            Apenas a pecúnia autorizada pela SECAD é enviada à folha. Folgas e
            saldo são informativos. Selecione uma competência por vez. A
            confirmação no SECP não efetua o pagamento.
          </p>
          <div className="flex flex-wrap gap-2">
            {Object.entries({
              TODOS: "Todos",
              ...estados,
              ...(filtradas.some((l) => somenteFolgas(l.memoria))
                ? { FOLGAS: "Somente folgas" }
                : {}),
            }).map(([k, t]) => {
              const filtro = k === "TODOS" ? "" : k;
              const grupo = porEstado(filtro);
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
              [...new Set(financeiras.map((l) => l.memoria.competencia))]
                .sort()
                .map((competencia) => (
                  <BotaoFolha
                    key={competencia}
                    previa={previa}
                    recesso={recesso}
                    competencia={competencia}
                    linhas={financeiras.filter(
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
                        !!financeiras.length &&
                        financeiras.length === ids.length
                      }
                      onChange={(e) =>
                        marcar(
                          e.target.checked ? financeiras.map((l) => l.id) : [],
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
                      "Horas em pecúnia",
                      "Folgas e saldo inicial",
                      "Base",
                      "Pecúnia bruta prevista",
                      "Dias com ponto",
                    ]
                  : [
                      "Servidor / Unidade",
                      "Competência",
                      "Horas previstas",
                      "Horas em pecúnia",
                      "Folgas e saldo inicial",
                      "Base",
                      "Pecúnia bruta",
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
                const resumo = resumoHoras(l.memoria);
                const bruto = previa ? estimativaTeste(l) : l.memoria.total;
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
                          disabled={somenteFolgas(m)}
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
                    <td>
                      {horas(resumo.previsto)}{" "}
                      {resumo.previsto > limiteMensal && <AvisoLimiteRecesso />}
                    </td>
                    <td>
                      {previa && !m.minPecunia ? "—" : horas(m.minPecunia)}
                    </td>
                    <td>
                      {resumo.diasFolga} dia(s) · {horas(resumo.limite.saldo)}
                    </td>
                    <td>
                      {somenteFolgas(m) ? "—" : moeda(m.base?.centavos ?? null)}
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
                    <td className="font-semibold">
                      {somenteFolgas(m) ? "—" : moeda(bruto)}
                      {resumo.limite.excedente > 0 && bruto !== null && (
                        <AvisoLimiteRecesso aplicado />
                      )}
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
                            {somenteFolgas(m)
                              ? "Somente folgas"
                              : estados[l.estado]}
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
          {detalhe && podeDevolver && !previa && !detalhe.lote && (
            <DevolverPeriodoSepag
              recesso={recesso}
              homologacao={detalhe.memoria.revisao.split(":")[0]}
              versao={detalhe.memoria.revisao.split(":").slice(1).join(":")}
              competencia={dataBr(detalhe.memoria.competencia)}
            />
          )}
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
                  histórico serão mantidos. {avisoReversao}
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
                    {avisoReversao} Descarte os arquivos TXT anteriores deste
                    lote.
                  </p>
                  <label>
                    <input type="checkbox" required /> Autorizo a desconfirmação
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
                    <label className="grid gap-1">
                      Folha de destino no SARH
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        required
                        placeholder="MM/AAAA-NN"
                        list="folhas-sarh"
                        className={campo + " font-mono"}
                        value={identificador}
                        disabled={ocupado}
                        onChange={(e) => void identificar(e.target.value)}
                      />
                    </label>
                    <datalist id="folhas-sarh">
                      {folhas.map((f) => (
                        <option key={f.chave} value={folhaSarh(f.chave)}>
                          {f.descricao}
                        </option>
                      ))}
                    </datalist>
                    <p className="text-xs text-slate-600">
                      Digite os oito números ou escolha uma sugestão de recesso.
                      Use o formato 12/2026-30.
                    </p>
                    <div aria-live="polite">
                      {consultando && "Consultando o SARH…"}
                      {identificador.length === 10 && !chave && (
                        <p className="text-red-700">
                          Identificador inválido. Confira o mês, o ano e o
                          número.
                        </p>
                      )}
                      {descricao && (
                        <div className="rounded-lg bg-blue-50 p-3 text-blue-950">
                          <strong>
                            {identificador} · {descricao}
                          </strong>
                          {(!/recesso/i.test(descricao) ||
                            /teste/i.test(descricao)) && (
                            <p className="mt-2 text-amber-900">
                              Confira o destino. A descrição indica teste ou não
                              menciona recesso.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    {chave && !consultando && (
                      <button
                        type="button"
                        className={botao}
                        onClick={() => void identificar(identificador)}
                      >
                        Consultar novamente
                      </button>
                    )}
                    {descricao && (
                      <label className="grid gap-1">
                        Mês previsto do pagamento
                        <input
                          type="month"
                          required
                          className={campo}
                          value={pagamento}
                          min={primeira.memoria.competencia}
                          onChange={(e) => pagar(e.target.value)}
                        />
                        <small>
                          O exercício do pagamento determina a rubrica. Confira
                          o mês mesmo quando usar uma folha de teste.
                        </small>
                      </label>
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
                    <label key={chave + pagamento + descricao}>
                      <input required type="checkbox" /> Confirmo a rubrica{" "}
                      {codigo === 114050
                        ? "114050 · exercício corrente"
                        : "161094 · exercícios anteriores"}{" "}
                      e os valores para a folha {identificador} · {descricao}. A
                      confirmação registra o lote somente no SECP.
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
