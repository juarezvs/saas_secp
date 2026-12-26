"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Search,
  SlidersHorizontal,
  Plus,
  Maximize2,
  Minimize2,
  RefreshCw,
  Copy,
  Users,
  FileText,
  Pencil,
  Download,
  Eye,
  ListChecks,
  ClipboardCheck,
  Wallet,
} from "lucide-react";
import { ExcluirRecessoForenseButton } from "./excluir-recesso-forense-button";
import { excluirRecessoForenseAction } from "../../application/actions/recesso-forense.actions";
type Registro = {
  id: string;
  ano: number;
  inicio: string;
  fim: string;
  portarias: string;
  status: string;
  obs: string;
  excluir: boolean;
  orgao: string;
};
type Props = {
  registros: Registro[];
  gestor: boolean;
  convocar: boolean;
  folha: boolean;
  homologar: boolean;
  somenteFolha: boolean;
  buscaInicial: string;
  statusInicial: string;
  acompanhar: boolean;
};
const colunas = [
  ["ano", "Ano"],
  ["orgao", "Órgão"],
  ["inicio", "Data início"],
  ["fim", "Data fim"],
  ["portarias", "Portarias"],
  ["status", "Status"],
  ["obs", "Observação"],
] as const;
const btn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border bg-[var(--card)] px-3 text-xs font-semibold hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-45";
const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
export function GradeRecessos({
  registros,
  gestor,
  convocar,
  folha,
  homologar,
  somenteFolha,
  buscaInicial,
  statusInicial,
  acompanhar,
}: Props) {
  const [q, setQ] = useState(buscaInicial),
    [estado, setEstado] = useState(statusInicial),
    [filtros, setFiltros] = useState(!!statusInicial),
    [tela, setTela] = useState(false);
  const [marcados, setMarcados] = useState<string[]>([]),
    [limite, setLimite] = useState(20),
    [pagina, setPagina] = useState(1);
  const [ordem, setOrdem] = useState<(typeof colunas)[number][0]>("ano"),
    [desc, setDesc] = useState(true);
  const [busy, start] = useTransition(),
    router = useRouter();
  const lista = registros
    .filter(
      (r) =>
        (!estado || r.status === estado) &&
        normalizar(colunas.map(([k]) => r[k]).join(" ")).includes(
          normalizar(q),
        ),
    )
    .sort(
      (a, b) =>
        String(a[ordem]).localeCompare(String(b[ordem]), "pt-BR", {
          numeric: true,
        }) * (desc ? -1 : 1),
    );
  const paginas = Math.max(1, Math.ceil(lista.length / limite)),
    pg = Math.min(pagina, paginas);
  const visiveis = lista.slice((pg - 1) * limite, pg * limite);
  const selecao = lista.filter((r) => marcados.includes(r.id));
  const unico = selecao.length === 1 ? selecao[0] : null;
  const todos =
    visiveis.length > 0 && visiveis.every((r) => marcados.includes(r.id));
  const cadastro = "/cadastros/recessos-forenses?";
  const base = "/recesso-forense/";
  const abrir = (id: string) =>
    base +
    id +
    (somenteFolha
      ? "/folha"
      : convocar
        ? "/convocacoes"
        : homologar
          ? "/homologacao"
          : "/acompanhamento");
  function antecipar(acao: string) {
    const rota = cadastro + acao + "=" + unico?.id;
    const carregar = () => {
      if (unico) router.prefetch?.(rota);
    };
    return {
      onMouseEnter: carregar,
      onFocus: carregar,
      onTouchStart: carregar,
    };
  }
  function limpar() {
    setQ("");
    setEstado("");
    setPagina(1);
    setMarcados([]);
  }
  function destino(icone: React.ReactNode, texto: string, sufixo?: string) {
    return unico ? (
      <Link
        className={btn}
        prefetch={false}
        href={sufixo ? base + unico.id + sufixo : abrir(unico.id)}
      >
        {icone}
        {texto}
      </Link>
    ) : (
      <button className={btn} type="button" disabled>
        {icone}
        {texto}
      </button>
    );
  }
  function marcar(id: string) {
    setMarcados((atual) =>
      atual.includes(id) ? atual.filter((v) => v !== id) : [...atual, id],
    );
  }
  async function exportar() {
    const { csv } = await import("../../application/services/exportar-folha");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          csv([
            colunas.map(([, label]) => label),
            ...selecao.map((r) => colunas.map(([k]) => r[k])),
          ]),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    link.download = "recessos-forenses.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  return (
    <section
      className={
        (tela ? "fixed inset-0 z-50 overflow-auto " : "") +
        "rounded-2xl border bg-[var(--card)] shadow-sm"
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") setTela(false);
      }}
    >
      <header className="space-y-3 p-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold tracking-tight text-[#002f6c] dark:text-blue-200">
            Recessos Forenses{" "}
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-[#007a33]">
              {lista.length} {lista.length === 1 ? "registro" : "registros"}
            </span>
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Marque um recesso para acessar as ações ou abra o período pelo ano.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPagina(1);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="search"
            aria-label="Pesquisar neste cadastro"
            placeholder="Pesquisar neste cadastro..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPagina(1);
              setMarcados([]);
            }}
            className="h-10 min-w-0 flex-1 basis-56 rounded-xl border bg-transparent px-3 text-sm"
          />
          <button className="flex h-10 items-center gap-2 rounded-xl bg-[#002f6c] px-4 text-xs font-bold text-white">
            <Search size={15} />
            Buscar
          </button>
          <button
            type="button"
            aria-expanded={filtros}
            className={btn}
            onClick={() => setFiltros(!filtros)}
          >
            <SlidersHorizontal size={15} />
            Filtros{estado ? " (1)" : ""}
          </button>
          {(estado || q) && (
            <button type="button" className={btn} onClick={limpar}>
              Limpar filtros
            </button>
          )}
          {filtros && (
            <select
              className={btn}
              aria-label="Status"
              value={estado}
              onChange={(e) => {
                setEstado(e.target.value);
                setPagina(1);
                setMarcados([]);
              }}
            >
              <option value="">Todos os status</option>
              {[...new Set(registros.map((r) => r.status))].map((s) => (
                <option key={s} value={s}>
                  {s.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          )}
          <span className="text-xs">
            Página {pg} de {paginas}
          </span>
        </form>
        <div className="flex flex-wrap gap-2">
          {gestor && (
            <Link
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#007a33] px-4 text-xs font-bold text-white"
              href={cadastro + "criar=1"}
            >
              <Plus size={15} />
              Criar
            </Link>
          )}
          <button
            className={btn}
            disabled={busy}
            onClick={() => start(() => router.refresh())}
          >
            <RefreshCw size={14} />
            Atualizar
          </button>
          <button className={btn} onClick={() => setTela(!tela)}>
            {tela ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {tela ? "Sair da tela inteira" : "Tela inteira"}
          </button>
          {gestor && (
            <>
              <button
                {...antecipar("editar")}
                className={btn}
                disabled={!unico}
                onClick={() => router.push(cadastro + "editar=" + unico?.id)}
              >
                <Pencil size={14} />
                Editar
              </button>
              <button
                {...antecipar("clonar")}
                className={btn}
                disabled={!unico}
                onClick={() => router.push(cadastro + "clonar=" + unico?.id)}
              >
                <Copy size={14} />
                Clonar
              </button>
            </>
          )}
          {convocar && (
            <>
              <button
                {...antecipar("portarias")}
                className={btn}
                disabled={!unico}
                onClick={() => router.push(cadastro + "portarias=" + unico?.id)}
              >
                <FileText size={14} />
                Portarias
              </button>
              <button
                {...antecipar("servidores")}
                className={btn}
                disabled={!unico?.portarias}
                onClick={() =>
                  router.push(cadastro + "servidores=" + unico?.id)
                }
              >
                <Users size={14} />
                Servidores
              </button>
            </>
          )}
          {destino(<Eye size={15} />, "Abrir")}
          {acompanhar &&
            destino(
              <ListChecks size={15} />,
              "Acompanhamento",
              "/acompanhamento",
            )}
          {homologar &&
            destino(
              <ClipboardCheck size={15} />,
              "Homologação",
              "/homologacao",
            )}
          {folha && destino(<Wallet size={15} />, "Folha", "/folha")}
          <button className={btn} disabled={!selecao.length} onClick={exportar}>
            <Download size={14} />
            Exportar CSV
          </button>
          {gestor &&
            (unico?.excluir ? (
              <ExcluirRecessoForenseButton
                action={excluirRecessoForenseAction}
                recessoId={unico.id}
                ano={unico.ano}
              />
            ) : (
              <button className={btn} disabled>
                Excluir
              </button>
            ))}
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-3 border-y bg-[var(--muted)] px-5 py-3 text-xs">
        <strong role="status">
          {unico
            ? `Recesso ${unico.ano} · ${unico.orgao}`
            : selecao.length
              ? `${selecao.length} selecionados · Selecione apenas um para abrir`
              : "Nenhum recesso selecionado"}
        </strong>
        <button
          disabled={!selecao.length}
          className="underline disabled:opacity-40"
          onClick={() => setMarcados([])}
        >
          Desmarcar
        </button>
        <span className="ml-auto">
          Exibindo {visiveis.length} de {lista.length} registros
        </span>
        <label>
          Itens/pág.{" "}
          <select
            className="rounded-md border bg-[var(--card)] p-1"
            value={limite}
            onChange={(e) => {
              setLimite(+e.target.value);
              setPagina(1);
            }}
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          disabled={pg === 1}
          onClick={() => setPagina(1)}
          aria-label="Primeira página"
        >
          «
        </button>
        <button disabled={pg === 1} onClick={() => setPagina(pg - 1)}>
          ‹ Anterior
        </button>
        {pg} / {paginas}
        <button disabled={pg === paginas} onClick={() => setPagina(pg + 1)}>
          Próxima ›
        </button>
        <button
          aria-label="Última página"
          disabled={pg === paginas}
          onClick={() => setPagina(paginas)}
        >
          »
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs [&_td]:px-3 [&_td]:py-4 [&_th]:p-3">
          <thead className="whitespace-nowrap text-[11px] text-[#002f6c] dark:text-blue-200">
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Selecionar todos da página"
                  checked={todos}
                  onChange={() =>
                    setMarcados(
                      todos
                        ? marcados.filter(
                            (id) => !visiveis.some((r) => r.id === id),
                          )
                        : [
                            ...new Set([
                              ...marcados,
                              ...visiveis.map((r) => r.id),
                            ]),
                          ],
                    )
                  }
                />
              </th>
              {colunas.map(([k, label]) => (
                <th
                  key={k}
                  aria-sort={
                    k === ordem
                      ? desc
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                >
                  <button
                    className="uppercase"
                    onClick={() => {
                      setDesc(k === ordem ? !desc : false);
                      setOrdem(k);
                      setPagina(1);
                    }}
                  >
                    {label} {k === ordem ? (desc ? "↓" : "↑") : "⇅"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((r) => (
              <tr
                key={r.id}
                className={
                  "cursor-pointer border-t hover:bg-[var(--muted)] " +
                  (marcados.includes(r.id) ? "bg-blue-50 dark:bg-blue-950" : "")
                }
                aria-selected={marcados.includes(r.id)}
                onClick={() => marcar(r.id)}
              >
                <td>
                  <input
                    type="checkbox"
                    checked={marcados.includes(r.id)}
                    aria-label={"Selecionar recesso " + r.ano}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => marcar(r.id)}
                  />
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <Link className="font-bold underline" href={abrir(r.id)}>
                    {r.ano}
                  </Link>
                </td>
                <td>{r.orgao}</td>
                <td>{r.inicio}</td>
                <td>{r.fim}</td>
                <td>{r.portarias || "—"}</td>
                <td>
                  <span className="whitespace-nowrap rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-900">
                    {r.status.replaceAll("_", " ")}
                  </span>
                </td>
                <td>{r.obs || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!lista.length && (
        <p className="p-8 text-center text-sm">Nenhum recesso encontrado.</p>
      )}
    </section>
  );
}
