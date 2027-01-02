import { minutosPagos } from "@/modules/recesso-forense/application/services/limite-pecunia";
import { useState } from "react";
import { ModalBase } from "./modal-base";
import { baseDia } from "./bases";
import { horas } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { moeda } from "@/modules/recesso-forense/application/services/folha-recesso";
import { estados, folhaSarh, type Linha } from "./dominio";
export const dataBr = (s: string) => s.split("-").reverse().join("/");
export function Detalhes({
  linha: l,
  previa = false,
  recesso,
  podeAjustar,
  competencias,
  aoSalvar,
}: {
  linha: Linha;
  previa?: boolean;
  recesso: string;
  podeAjustar: boolean;
  competencias: Linha[];
  aoSalvar: () => void;
}) {
  const [aberto, abrir] = useState<number | "mes" | null>(null);
  const dias = competencias
    .flatMap((linha) =>
      linha.memoria.dias.map((dia, indice) => ({ linha, indice, dia })),
    )
    .sort((a, b) => a.dia.data.localeCompare(b.dia.data));
  const alvo =
    aberto === "mes"
      ? { linha: l, indice: null }
      : aberto !== null
        ? dias[aberto]
        : undefined;
  const m = l.memoria,
    f = l.folha;
  return (
    <section className="space-y-4 text-sm">
      {previa && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 font-semibold text-amber-950">
          PRÉVIA · Valores diários provisórios. A totalização depende da
          liberação para a folha e do aceite da SECAD.
        </p>
      )}
      <div>
        <strong>
          {m.matricula} · {m.nome}
        </strong>
        <p>
          {m.cargo} · {m.unidade} · {dataBr(m.competencia)}
        </p>
      </div>
      {l.alerta && <p className="text-amber-800">{l.alerta}</p>}
      {f && (
        <div className="rounded-lg bg-blue-50 p-3">
          Lote {l.lote}
          {f.descricao && <p>{f.descricao}</p>}
          {f.pagamento && <p>Pagamento previsto {dataBr(f.pagamento)}</p>}
          <p>
            Folha {folhaSarh(f.chave)} · Rubrica {f.rubrica} · Processo{" "}
            {f.processo || "—"} · Empenho {f.empenho || "—"}
          </p>
        </div>
      )}
      <div>
        <h3 className="font-semibold">
          Base da competência · {moeda(m.base?.centavos ?? null)}
        </h3>
        <p>{m.base?.descricao}</p>
        <button
          className="my-2 rounded-lg border px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50"
          onClick={() => abrir("mes")}
        >
          {podeAjustar && !l.lote
            ? "Ajustar rubricas da competência"
            : "Consultar rubricas da competência"}
        </button>
        {m.base?.rubricas.map((r, i) => (
          <p key={i} className="flex justify-between gap-3 border-b py-1">
            <span>
              {r.codigo} · {r.descricao}
            </span>
            <span className="whitespace-nowrap">{moeda(r.centavos)}</span>
          </p>
        ))}
      </div>
      <div>
        <p>
          Divisor 200 · Adicional {m.percentual}% · {m.norma}
        </p>
        <p>
          Hora normal {moeda(m.referencias[0].hora)} · Hora de recesso{" "}
          {moeda(m.referencias[0].horaRecesso)}
        </p>
      </div>
      <p className="text-xs text-slate-600">
        Clique no dia para ver a base e o demonstrativo de cálculo.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs [&_td]:p-2 [&_th]:p-2">
          <thead className="bg-slate-100">
            <tr>
              {[
                "Dia / Portaria / Chefia",
                "Limite",
                "Trabalhado",
                "Considerado",
                "Base do dia",
                previa ? "Estimativa" : "Valor",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.dias.map((d, i) => (
              <tr key={i} className="border-b">
                <td>
                  <button
                    className="font-semibold text-blue-800 underline underline-offset-2"
                    onClick={() =>
                      abrir(
                        dias.findIndex(
                          (item) => item.linha.id === l.id && item.indice === i,
                        ),
                      )
                    }
                  >
                    {dataBr(d.data)}
                  </button>{" "}
                  · {d.portaria}
                  <br />
                  {d.chefia}
                </td>
                <td>{horas(d.previsto)}</td>
                <td>
                  {previa && !d.trabalhado
                    ? "Sem ponto completo"
                    : horas(d.trabalhado)}
                </td>
                <td>
                  {previa && !d.minutos ? "—" : horas(minutosPagos(d))}
                  {!!d.excedente && (
                    <p className="text-amber-900">
                      +{horas(d.excedente)} para conversão
                    </p>
                  )}
                </td>
                <td>
                  {moeda(baseDia(m, d.data))}
                  {m.ajustes?.dias[d.data] && !m.conflitoBase && (
                    <p className="text-blue-800">Específica</p>
                  )}
                </td>
                <td>{previa && !d.minutos ? "—" : moeda(d.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!previa && (
        <>
          <p className="text-right font-semibold">
            Total · {horas(m.minPecunia)} · {moeda(m.total)}
          </p>
          <div>
            <p>Homologação · {m.homologacao}</p>
            <p>Aceite SECAD · {m.aceite}</p>
          </div>
        </>
      )}
      {(!previa || l.historico.length > 0) && (
        <>
          <h3 className="font-semibold">Histórico da SEPAG</h3>
          {!l.historico.length && <p>Nenhuma decisão registrada.</p>}
          {l.historico.map((e, i) => (
            <div key={i} className="border-l-2 border-blue-400 pl-3">
              <strong>{estados[e.estado]}</strong> · {e.autor} ·{" "}
              {new Date(e.data).toLocaleString("pt-BR")}
              <p>{e.motivo}</p>
              <p>{e.resultado?.mensagem}</p>
              {e.resultado?.registros.map((r, j) => (
                <p key={j}>
                  {r.etapa} · {folhaSarh(r.chave)} · {r.rubrica} / {r.sequencia}{" "}
                  · {moeda(r.valor)}
                </p>
              ))}
            </div>
          ))}
        </>
      )}
      {alvo && (
        <ModalBase
          linha={alvo.linha}
          indice={alvo.indice}
          recesso={recesso}
          podeAjustar={podeAjustar}
          anterior={typeof aberto === "number" && aberto > 0}
          proximo={typeof aberto === "number" && aberto < dias.length - 1}
          navegar={(passo) => {
            if (typeof aberto === "number") abrir(aberto + passo);
          }}
          fechar={() => abrir(null)}
          aoSalvar={aoSalvar}
        />
      )}
    </section>
  );
}
