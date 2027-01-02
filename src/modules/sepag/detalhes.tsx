import { ResumoHorasRecesso } from "@/modules/recesso-forense/presentation/components/resumo-horas-recesso";
import { AvisoLimiteRecesso } from "@/modules/recesso-forense/presentation/components/aviso-limite-recesso";
import { minutosPagos } from "@/modules/recesso-forense/application/services/limite-pecunia";
import { useState } from "react";
import { ModalBase } from "./modal-base";
import { baseDia } from "./bases";
import { horas } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import {
  divisor,
  moeda,
} from "@/modules/recesso-forense/application/services/folha-recesso";
import {
  estados,
  folhaSarh,
  resumoHoras,
  somenteFolgas,
  estimativaTeste,
  type Linha,
} from "./dominio";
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
    .filter(({ dia }) => dia.escolha === "PECUNIA")
    .sort((a, b) => a.dia.data.localeCompare(b.dia.data));
  const alvo =
    aberto === "mes"
      ? { linha: l, indice: null }
      : aberto !== null
        ? dias[aberto]
        : undefined;
  const m = l.memoria,
    f = l.folha;
  const resumo = resumoHoras(m, l.ponto);
  const bruto = previa ? estimativaTeste(l) : m.total;
  const regra = m.dias.find((d) => d.escolha === "PECUNIA")?.regra;
  const variavel = m.dias.some(
    (d) =>
      d.escolha === "PECUNIA" &&
      (d.regra?.divisorMinutos !== regra?.divisorMinutos ||
        d.regra?.percentual !== regra?.percentual),
  );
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
      <ResumoHorasRecesso resumo={resumo} limite={resumo.limite} />
      {resumo.excessoDiario > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
          {horas(resumo.excessoDiario)} acima dos limites diários. Esse tempo
          não gera folga nem pecúnia.
        </p>
      )}
      {l.ponto &&
        m.dias.some(
          (d) =>
            l.ponto?.[d.data] !== undefined &&
            Math.min(l.ponto[d.data], d.previsto) !== d.minutos,
        ) && (
          <p role="alert">
            O ponto atual difere do aceite. Confira a competência antes de
            enviar à folha. O cálculo usa os minutos autorizados.
          </p>
        )}
      {!somenteFolgas(m) && (
        <>
          <p className="font-semibold">
            Pecúnia bruta {previa ? "prevista" : "da competência"} ·{" "}
            {moeda(bruto)}{" "}
            {bruto !== null && resumo.limite.excedente > 0 && (
              <AvisoLimiteRecesso aplicado />
            )}
          </p>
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
          {variavel || regra === null || m.base?.porDia ? (
            <p>
              Consulte o divisor, o adicional e a base vigente em cada dia de
              pecúnia.
            </p>
          ) : (
            <div>
              <p>
                Divisor {(regra?.divisorMinutos ?? divisor) / 60} · Adicional{" "}
                {regra?.percentual ?? m.percentual}% · {m.norma}
              </p>
              <p>
                Hora normal {moeda(m.referencias[0].hora)} · Hora de recesso{" "}
                {moeda(m.referencias[0].horaRecesso)}
              </p>
            </div>
          )}
          <p className="text-xs text-slate-600">
            Clique no dia para ver a base e o demonstrativo de cálculo.
          </p>
        </>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs [&_td]:p-2 [&_th]:p-2">
          <thead className="bg-slate-100">
            <tr>
              {[
                "Dia / Portaria / Chefia",
                "Limite",
                "Trabalhado",
                "Computado",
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
                  {d.escolha === "FOLGA" ? (
                    dataBr(d.data)
                  ) : (
                    <button
                      className="font-semibold text-blue-800 underline underline-offset-2"
                      onClick={() =>
                        abrir(
                          dias.findIndex(
                            (item) =>
                              item.linha.id === l.id && item.indice === i,
                          ),
                        )
                      }
                    >
                      {dataBr(d.data)}
                    </button>
                  )}{" "}
                  · {d.portaria}
                  <br />
                  {d.chefia}
                </td>
                <td>{horas(d.previsto)}</td>
                <td>
                  {previa && !d.trabalhado
                    ? "Sem ponto completo"
                    : horas(l.ponto?.[d.data] ?? d.trabalhado)}
                </td>
                <td>
                  {d.escolha === "FOLGA"
                    ? d.minutos
                      ? "2 dias por opção"
                      : "Folga · sem ponto"
                    : d.excedente
                      ? minutosPagos(d) > 0
                        ? horas(minutosPagos(d)) + " em pecúnia"
                        : null
                      : previa && !d.minutos
                        ? "—"
                        : horas(minutosPagos(d))}
                  {!!d.excedente && (
                    <p className="text-amber-900">
                      {horas(d.excedente * 2)} convertido em folga
                    </p>
                  )}
                </td>
                <td>
                  {d.escolha === "FOLGA" ? "—" : moeda(baseDia(m, d.data))}
                  {m.ajustes?.dias[d.data] && !m.conflitoBase && (
                    <p className="text-blue-800">Específica</p>
                  )}
                </td>
                <td>
                  {d.escolha === "FOLGA" || (previa && !d.minutos)
                    ? "—"
                    : moeda(d.valor)}
                </td>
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
