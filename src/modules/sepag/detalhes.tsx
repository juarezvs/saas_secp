import { horas } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { moeda } from "@/modules/recesso-forense/application/services/folha-recesso";
import { estados, type Linha } from "./dominio";
export const dataBr = (s: string) => s.split("-").reverse().join("/");
export function Detalhes({
  linha: l,
  previa = false,
}: {
  linha: Linha;
  previa?: boolean;
}) {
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
          <p>
            Folha {dataBr(f.chave)} · Rubrica {f.rubrica} · Processo{" "}
            {f.processo || "—"} · Empenho {f.empenho || "—"}
          </p>
        </div>
      )}
      <div>
        <h3 className="font-semibold">
          Base de cálculo · {moeda(m.base?.centavos ?? null)}
        </h3>
        <p>{m.base?.descricao}</p>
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
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs [&_td]:p-2 [&_th]:p-2">
          <thead className="bg-slate-100">
            <tr>
              {[
                "Dia / Portaria / Chefia",
                "Limite",
                "Trabalhado",
                "Considerado",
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
                  {dataBr(d.data)} · {d.portaria}
                  <br />
                  {d.chefia}
                </td>
                <td>{horas(d.previsto)}</td>
                <td>
                  {previa && !d.trabalhado
                    ? "Sem ponto completo"
                    : horas(d.trabalhado)}
                </td>
                <td>{previa && !d.minutos ? "—" : horas(d.minutos)}</td>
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
                  {r.etapa} · {dataBr(r.chave)} · {r.rubrica} / {r.sequencia} ·{" "}
                  {moeda(r.valor)}
                </p>
              ))}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
