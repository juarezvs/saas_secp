"use client";

import { useState, type ReactElement } from "react";
import { Search } from "lucide-react";

type Cartao = {
  id: string;
  nome: string;
  matricula: string;
  podeVerAusencia: boolean;
  periodos: Partial<Record<12 | 1, ReactElement>>;
};
function normalizar(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
export function ListaAcompanhamentoRecesso({
  ano,
  cartoes,
}: {
  ano: number;
  cartoes: Cartao[];
}) {
  const [busca, setBusca] = useState("");
  const [dezembro, setDezembro] = useState(true);
  const [janeiro, setJaneiro] = useState(true);
  const meses = ([12, 1] as const).filter((m) =>
    m === 12 ? dezembro : janeiro,
  );
  const termos = normalizar(busca).split(/\s+/);
  const filtrados = cartoes.filter((c) => {
    if (!meses.some((m) => c.periodos[m])) return false;
    const texto = normalizar(c.nome + " " + c.matricula);
    return termos.every((t) => texto.includes(t));
  });
  return (
    <>
      <div className="flex flex-wrap items-end gap-4 rounded-xl border bg-[var(--card)] p-4">
        <label className="min-w-0 flex-auto space-y-1.5 text-sm font-semibold">
          <span>Localizar servidor</span>
          <span className="relative block">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
            />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nome ou matrícula"
              className="h-10 w-full rounded-md border bg-[var(--card)] pl-9 pr-3 font-normal"
            />
          </span>
        </label>
        <fieldset className="min-w-0 text-sm">
          <legend className="mb-1.5 font-semibold">Períodos do recesso</legend>
          <div className="flex flex-wrap gap-x-5">
            <label className="flex h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={dezembro}
                onChange={(e) => setDezembro(e.target.checked)}
              />
              Dezembro/{ano}
            </label>
            <label className="flex h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={janeiro}
                onChange={(e) => setJaneiro(e.target.checked)}
              />
              Janeiro/{ano + 1}
            </label>
          </div>
        </fieldset>
        <button
          type="button"
          disabled={!busca && dezembro && janeiro}
          onClick={() => {
            setBusca("");
            setDezembro(true);
            setJaneiro(true);
          }}
          className="h-10 rounded-md border px-3 text-sm font-semibold disabled:opacity-50"
        >
          Limpar filtros
        </button>
      </div>
      <p role="status" className="text-sm text-[var(--muted-foreground)]">
        {!meses.length
          ? "Selecione pelo menos um período."
          : !cartoes.length
            ? "Nenhuma competência disponível neste perfil."
            : !filtrados.length
              ? "Nenhum servidor encontrado com os filtros selecionados."
              : filtrados.length === 1
                ? "1 servidor"
                : filtrados.length + " servidores"}
      </p>
      {filtrados.map((c) => (
        <article
          key={c.id}
          className="@container/cartao min-w-0 overflow-hidden rounded-xl border bg-[var(--card)] shadow-sm"
        >
          <h2 className="border-b px-5 py-4 text-lg font-bold">
            {c.nome} · {c.matricula}
          </h2>
          <div
            className={
              meses.length === 2
                ? "grid grid-cols-1 @min-[48rem]/cartao:grid-cols-2"
                : "grid grid-cols-1"
            }
          >
            {meses.map((m) => (
              <section
                key={m}
                className="@container min-w-0 p-5 even:border-t @min-[48rem]/cartao:even:border-t-0 @min-[48rem]/cartao:even:border-l"
              >
                {c.periodos[m] ?? (
                  <>
                    <h3 className="font-bold">
                      {m === 12 ? "Dezembro" : "Janeiro"} /{" "}
                      {ano + Number(m === 1)}
                    </h3>
                    <p className="mt-4 rounded-lg border border-dashed p-4 text-sm text-[var(--muted-foreground)]">
                      {c.podeVerAusencia
                        ? "Sem convocação neste período."
                        : "Período indisponível neste perfil."}
                    </p>
                  </>
                )}
              </section>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}
