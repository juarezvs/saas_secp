import { ratearPecunia } from "./limite-pecunia";
import { cache } from "react";
import {
  rubricasHorasExtrasSarh,
  funcoesHorasExtrasSarh,
  padroesHorasExtrasSarh,
  type PadraoSarh,
  type FuncaoSarh,
} from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
import { aplicarPadrao, type BaseAcompanhamento } from "./padrao-recesso";
import type { BaseFolha } from "./folha-recesso";
import { obterPoliticaFinanceira } from "@/modules/horas-extras/application/services/calcular-autorizacao-horas-extras.service";
import { calcularValorHorasExtras } from "@/modules/horas-extras/application/services/calcular-valor-horas-extras.service";
import type { MesRecesso } from "./fechamento-recesso";

// Uma política por unidade e mês durante a renderização, inclusive no relógio.
const politicaDoMes = cache(
  (orgaoId: string, unidadeId: string, competencia: string) =>
    obterPoliticaFinanceira({ orgaoId, unidadeId, competencia }),
);

// Apenas a prévia reutiliza lotes idênticos durante as atualizações do ponto.
// Sem persistência em disco. A folha e as exportações usam consultas novas.
type Lote = ReturnType<typeof rubricasHorasExtrasSarh>;
const recentes = new Map<string, { expira: number; consulta: Lote }>();
function consultarLote(
  orgaoId: string,
  competencia: string,
  lote: string[],
  previa: boolean,
) {
  if (!previa) return rubricasHorasExtrasSarh(orgaoId, competencia, lote);
  const chave = JSON.stringify([orgaoId, competencia, lote]);
  const agora = Date.now();
  for (const [id, item] of recentes)
    if (item.expira <= agora) recentes.delete(id);
  const anterior = recentes.get(chave);
  if (anterior) return anterior.consulta;
  if (recentes.size >= 32) recentes.delete(recentes.keys().next().value!);
  const consulta = rubricasHorasExtrasSarh(orgaoId, competencia, lote);
  recentes.set(chave, { expira: agora + 60000, consulta });
  const limpar = () => {
    if (recentes.get(chave)?.consulta === consulta) recentes.delete(chave);
  };
  consulta.then((linhas) => {
    if (!linhas.length) limpar();
  }, limpar);
  return consulta;
}

// As faixas 111111–20 e 111121–30 representam, respectivamente,
// remuneração integral e opção. A categoria define o nível, não o ID do posto.
function retribuicao(linhas: FuncaoSarh[]) {
  const f = linhas[0];
  const nivel = /^(FC|CJ)-0?([1-6])$/.exec(f.categoria);
  if (!nivel) return null;
  const indice = Number(nivel[2]) + (nivel[1] === "CJ" ? 6 : 0);
  if (indice > 10) return null;
  const integral = 111110 + indice;
  const opcao = 111120 + indice;
  const codigos = new Set(
    linhas.map((l) => l.codigo).filter((c) => c === integral || c === opcao),
  );
  // Não estimar a modalidade de um cargo novo nem somar lançamentos parciais.
  if (codigos.size !== 1) return null;
  const porOpcao = codigos.has(opcao);
  const mensal = porOpcao ? f.opcao : f.integral;
  if (!mensal || mensal <= 0 || !Number.isFinite(mensal)) return null;
  return {
    codigo: porOpcao ? opcao : integral,
    descricao:
      f.categoria +
      (porOpcao ? " (OPÇÃO)" : " (INTEGRAL)") +
      " · SARH em " +
      f.referencia,
    centavos: Math.round(mensal * 100),
  };
}

export async function basesPrevisao(
  orgaoId: string,
  grupos: Map<
    string,
    {
      dataConvocacao: Date;
      escolha?: string | null;
      servidor: {
        orgaoId: string | null;
        matricula: string;
      };
    }[]
  >,
  previa = false,
) {
  const meses = new Map<string, Map<string, string>>();
  const bases = new Map<string, BaseAcompanhamento | null>();
  for (const [key, [dia]] of grupos) {
    if (dia.servidor.orgaoId !== orgaoId) continue;
    const mes = dia.dataConvocacao.toISOString().slice(0, 7);
    const pessoas = meses.get(mes) ?? new Map<string, string>();
    pessoas.set(dia.servidor.matricula.trim().toUpperCase(), key);
    meses.set(mes, pessoas);
  }
  await Promise.all(
    [...meses].map(async ([competencia, pessoas]) => {
      const matriculas = [...pessoas.keys()].sort();
      for (let i = 0; i < matriculas.length; i += 250) {
        const lote = matriculas.slice(i, i + 250);
        try {
          // Só a parte ordinária pode vir do cache. Consultar sempre a função
          // vigente por matrícula, inclusive ao atualizar uma prévia já aberta.
          const [linhas, funcoes, padroes] = await Promise.all([
            consultarLote(orgaoId, competencia, lote, previa),
            funcoesHorasExtrasSarh(orgaoId, competencia, lote),
            previa
              ? padroesHorasExtrasSarh(orgaoId, competencia, lote).catch(() => {
                  console.warn(
                    "Padrões funcionais indisponíveis no SARH",
                    competencia,
                  );
                  return [];
                })
              : [],
          ]);
          const porMatricula = new Map<string, FuncaoSarh[]>();
          for (const f of funcoes) {
            const mat = f.matricula.trim().toUpperCase();
            const itens = porMatricula.get(mat) ?? [];
            itens.push(f);
            porMatricula.set(mat, itens);
          }
          for (const matricula of lote)
            bases.set(pessoas.get(matricula)!, null);
          for (const linha of linhas) {
            const key = pessoas.get(linha.matricula.trim().toUpperCase());
            if (!key || (linha.codigo >= 111111 && linha.codigo <= 111130))
              continue;
            const base: BaseFolha = bases.get(key) ?? {
              competencia,
              descricao: linha.folha,
              centavos: 0,
              rubricas: [],
            };
            const centavos = Math.round(linha.valor * 100);
            base.rubricas.push({
              codigo: linha.codigo,
              descricao: linha.descricao,
              centavos,
            });
            base.centavos += centavos;
            bases.set(key, base);
          }
          for (const [mat, itens] of porMatricula) {
            const key = pessoas.get(mat);
            if (!key) continue;
            const base = bases.get(key);
            if (!base) continue;
            const parcela = retribuicao(itens);
            if (!parcela) {
              // Falta a tabela ou uma modalidade inequívoca para o nível vigente.
              bases.delete(key);
              continue;
            }
            base.rubricas.push(parcela);
            base.centavos += parcela.centavos;
          }
          if (previa) {
            const historicos = new Map<string, PadraoSarh[]>();
            for (const p of padroes) {
              const mat = p.matricula.trim().toUpperCase();
              const registros = historicos.get(mat) ?? [];
              registros.push(p);
              historicos.set(mat, registros);
            }
            for (const mat of lote) {
              const key = pessoas.get(mat)!;
              const base = bases.get(key);
              if (!base) continue;
              const dias = grupos.get(key)!;
              const pecunia = dias.filter((d) => d.escolha === "PECUNIA");
              const datas = (pecunia.length ? pecunia : dias).map((d) =>
                d.dataConvocacao.toISOString().slice(0, 10),
              );
              const ajustada = aplicarPadrao(
                base,
                datas,
                historicos.get(mat) ?? [],
              );
              if (ajustada) bases.set(key, ajustada);
              else bases.delete(key);
            }
          }
        } catch {
          // Um lote indisponível não deve impedir a consulta dos pontos.
          console.warn("SARH indisponível para a base 114050", competencia);
        }
      }
    }),
  );
  // Uma função isolada não substitui uma base de incidências indisponível.
  for (const [key, base] of bases) {
    if (!base) continue;
    const origem = base.rubricas.filter(
      (r) => r.codigo === 990089 || r.codigo === 990090,
    );
    if (origem.length) {
      // VPI isolada, versões ambíguas ou vencimento local simultâneo não
      // comprovam a remuneração mensal do requisitado.
      if (
        !origem.some((r) => r.codigo === 990089 && r.centavos > 0) ||
        new Set(origem.map((r) => r.codigo)).size !== origem.length ||
        origem.some(
          (r) => !Number.isSafeInteger(r.centavos) || r.centavos < 0,
        ) ||
        base.rubricas.some((r) => r.codigo >= 111100 && r.codigo <= 111102)
      ) {
        bases.set(key, null);
        continue;
      }
      base.descricao +=
        " · Estimativa. Conferir a remuneração de origem com a folha antes do pagamento.";
    }
    if (
      base.centavos <= 0 ||
      !base.rubricas.some((r) => r.codigo < 111111 || r.codigo > 111130)
    )
      bases.set(key, null);
  }
  return bases;
}

export async function previsao(
  r: MesRecesso,
  orgaoId: string,
  base: BaseAcompanhamento | null | undefined,
  lotacao?: string,
) {
  const pecunia = ratearPecunia(r.resumo.pecunia, (d) => d.valido)
    .filter((x) => x.pagos > 0)
    .map(({ dia, pagos }) => ({ ...dia, valido: pagos }));
  if (!pecunia.length) return 0;
  const competencia = pecunia[0].data.slice(0, 7);
  try {
    if (!base || base.competencia !== competencia || base.centavos <= 0)
      return null;
    const vigenciasRemuneratorias = [
      ...new Set(pecunia.map((d) => d.data)),
    ].map((data) => ({
      id: "SARH:114050:" + data,
      inicio: data,
      fim: data,
      remuneracaoBaseCentavos: base.porDia
        ? base.porDia[data]?.centavos
        : base.centavos,
      origem: "SARH" as const,
    }));
    const grupos = new Map<string, typeof pecunia>();
    for (const d of pecunia) {
      const unidade =
        r.escala.find(
          (e) => e.dataConvocacao.toISOString().slice(0, 10) === d.data,
        )?.convocacao.unidadeId ?? lotacao;
      if (!unidade) return null;
      grupos.set(unidade, [...(grupos.get(unidade) ?? []), d]);
    }
    let valor = 0;
    for (const [unidadeId, dias] of grupos) {
      const politica = await politicaDoMes(orgaoId, unidadeId, competencia);
      valor += calcularValorHorasExtras({
        vigenciasRemuneratorias,
        divisorMinutos: politica.divisorMinutes,
        regrasFinanceiras: politica.rateRules.map((r) => ({
          tipoDia: r.dayType,
          percentual: Number(r.ratePercent),
        })),
        horasReconhecidas: dias.map((d) => ({
          data: d.data,
          minutos: d.valido,
          tipoDia: "RECESSO",
        })),
      }).totalCentavos;
    }
    return valor;
  } catch {
    return null;
  }
}

// A prévia em aberto é somada aos dias já apurados. Não envia a base salarial
// nem as rubricas ao relógio do navegador.
export async function taxaRecessoPorSegundo(
  orgaoId: string,
  unidadeId: string | undefined | null,
  data: string,
  base: BaseAcompanhamento | null | undefined,
) {
  const competencia = data.slice(0, 7);
  if (base?.porDia) base = base.porDia[data];
  if (
    !unidadeId ||
    !base ||
    base.competencia !== competencia ||
    base.centavos <= 0
  )
    return null;
  try {
    const politica = await politicaDoMes(orgaoId, unidadeId, competencia);
    const regras = politica.rateRules.filter((r) => r.dayType === "RECESSO");
    const percentual = Number(regras[0]?.ratePercent);
    if (
      regras.length !== 1 ||
      !Number.isFinite(percentual) ||
      percentual < 0 ||
      !Number.isSafeInteger(politica.divisorMinutes) ||
      politica.divisorMinutes <= 0
    )
      return null;
    return (
      (base.centavos * (100 + percentual)) / (6000 * politica.divisorMinutes)
    );
  } catch {
    return null;
  }
}
