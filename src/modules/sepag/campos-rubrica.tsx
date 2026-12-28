"use client";
import { useId, useRef, useState, useEffect } from "react";
import { buscarRubricas } from "./buscar-rubricas";
import type { Sugestao } from "./catalogo";
import { moeda } from "@/modules/recesso-forense/application/services/folha-recesso";
const campo = "mt-1 w-full rounded-lg border bg-white p-2 text-slate-900";
type Dados = { codigo: string; descricao: string; valor: string };
const fmt = (n: number) => (n / 100).toFixed(2).replace(".", ",");
export function CamposRubrica({
  recesso,
  competencia,
  indice,
  nova,
  codigo,
  descricao,
  valor,
  trocar,
}: Dados & {
  recesso: string;
  competencia: string;
  indice: number;
  nova: boolean;
  trocar: (v: Partial<Dados>) => void;
}) {
  const [lista, mostrar] = useState<Sugestao[]>([]);
  const [ativo, destacar] = useState(0);
  const [aviso, avisar] = useState("");
  const [escolha, definir] = useState<Sugestao>();
  const id = useId();
  const busca = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const campoDescricao = useRef<HTMLInputElement>(null);
  const atual = useRef({ codigo, descricao, valor, trocar });
  useEffect(() => {
    atual.current = { codigo, descricao, valor, trocar };
  });
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      busca.current++;
    },
    [],
  );
  function parar() {
    clearTimeout(timer.current);
    busca.current++;
    mostrar([]);
    avisar("");
    destacar(0);
  }
  function selecionar(s: Sugestao) {
    parar();
    definir(s);
    const mesmo = Number(atual.current.codigo) === s.codigo;
    atual.current.trocar({
      codigo: String(s.codigo),
      descricao: s.descricao,
      valor:
        s.opcoes.length === 1 ||
        (s.opcoes.length > 1 &&
          s.codigo !== 114002 &&
          !(mesmo && atual.current.valor))
          ? fmt(s.opcoes[0].centavos)
          : mesmo
            ? atual.current.valor
            : "",
    });
  }
  function pesquisar(termo: string, exato: boolean) {
    parar();
    definir(undefined);
    if (!termo.trim()) return;
    const seq = busca.current;
    timer.current = setTimeout(async () => {
      avisar("Consultando SARH…");
      const res = await buscarRubricas({
        recesso,
        competencia,
        termo,
        exato,
      }).catch(() => null);
      if (
        seq !== busca.current ||
        (exato ? atual.current.codigo : atual.current.descricao) !== termo
      )
        return;
      avisar("");
      if (!res) {
        avisar(
          "Catálogo indisponível. Confira e preencha os campos manualmente.",
        );
        return;
      }
      if (!res.length) {
        avisar(
          "Nenhuma rubrica encontrada. Confira os dados ou preencha manualmente.",
        );
        return;
      }
      if (exato) selecionar(res[0]);
      else if (document.activeElement === campoDescricao.current) mostrar(res);
    }, 250);
  }
  const tabela =
    escolha &&
    String(escolha.codigo) === codigo &&
    escolha.descricao === descricao
      ? escolha
      : null;
  return (
    <>
      <label>
        Código
        <input
          autoFocus={nova && !codigo && !descricao && !valor}
          aria-label={"Código da rubrica " + indice}
          className={campo}
          inputMode="numeric"
          maxLength={9}
          value={codigo}
          onChange={(e) => {
            const novo = e.target.value.replace(/[^0-9]/g, "");
            if (novo === codigo) return;
            trocar({ codigo: novo, descricao: "", valor: "" });
            pesquisar(novo, true);
          }}
        />
      </label>
      <div className="relative col-span-2 row-start-2 sm:col-span-1 sm:row-auto">
        <label>
          Descrição
          <input
            ref={campoDescricao}
            aria-label={"Descrição da rubrica " + indice}
            onFocus={(e) => e.target.select()}
            placeholder="Pesquisar no SARH"
            role="combobox"
            aria-expanded={!!lista.length}
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={lista.length ? id + "-" + ativo : undefined}
            autoComplete="off"
            className={campo}
            maxLength={160}
            value={descricao}
            onChange={(e) => {
              trocar({ descricao: e.target.value });
              pesquisar(e.target.value, false);
            }}
            onBlur={() => {
              mostrar([]);
              destacar(0);
            }}
            onKeyDown={(e) => {
              if (!lista.length) return;
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                parar();
              }
              if (e.key === "Enter") {
                e.preventDefault();
                selecionar(lista[ativo]);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const i =
                  (ativo + (e.key === "ArrowDown" ? 1 : -1) + lista.length) %
                  lista.length;
                destacar(i);
                document
                  .getElementById(id + "-" + i)
                  ?.scrollIntoView?.({ block: "nearest" });
              }
            }}
          />
        </label>
        {lista.length > 0 && (
          <ul
            role="listbox"
            aria-label="Rubricas do SARH"
            id={id}
            className="absolute left-0 z-20 mt-1 max-h-52 w-full overflow-auto rounded-lg border bg-white text-slate-900 shadow-lg sm:w-[min(26rem,55vw)]"
          >
            {lista.map((s, i) => (
              <li
                key={s.codigo}
                role="option"
                id={id + "-" + i}
                aria-selected={ativo === i}
                className={
                  "cursor-pointer border-b p-2 " +
                  (ativo === i ? "bg-blue-100" : "hover:bg-blue-50")
                }
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selecionar(s)}
              >
                <b>{s.codigo}</b> · {s.descricao}
                {s.opcoes.length === 1 && (
                  <strong className="block">
                    {moeda(s.opcoes[0].centavos)}
                  </strong>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <label>
        Valor (R$)
        <input
          aria-label={"Valor da rubrica " + (codigo || String(indice))}
          className={campo + " text-right tabular-nums"}
          inputMode="decimal"
          value={valor}
          onChange={(e) => {
            parar();
            trocar({ valor: e.target.value });
          }}
        />
      </label>
      {aviso && (
        <p
          role="status"
          className="col-span-full row-start-4 text-slate-600 sm:row-start-2"
        >
          {aviso}
        </p>
      )}
      {tabela && tabela.opcoes.length > 0 && (
        <div className="col-span-full row-start-4 flex flex-wrap items-center gap-2 rounded-lg bg-blue-50 p-2 text-blue-950 sm:row-start-2">
          <span>
            Tabela SARH · {tabela.referencia.split("-").reverse().join("/")}
            {tabela.referencia !== competencia
              ? " · Última referência disponível, confira o valor"
              : ""}
          </span>
          {tabela.opcoes.length > 1 && (
            <strong>Confira a modalidade e a quantidade.</strong>
          )}
          {tabela.opcoes.map((o) => (
            <button
              key={o.rotulo}
              type="button"
              aria-pressed={valor === fmt(o.centavos)}
              className="rounded-md border bg-white px-2 py-1 hover:border-blue-600 aria-pressed:border-blue-600 aria-pressed:bg-blue-100"
              onClick={() => trocar({ valor: fmt(o.centavos) })}
            >
              {o.rotulo} · {moeda(o.centavos)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
