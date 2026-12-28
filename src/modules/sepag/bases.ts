import {
  folhaServidor,
  moeda,
  type BaseFolha,
} from "@/modules/recesso-forense/application/services/folha-recesso";
import type { Memoria } from "./dominio";

// Índices da lista ordenada do SARH, inclusive quando o código se repete.
// null significa parcela excluída. Uma exceção diária congela sua própria composição.
export type Valores = (number | null)[];
export type Ajustes = {
  original: BaseFolha;
  mensal: Valores;
  dias: Record<
    string,
    { portaria: string; valores: Valores; fixo: number | null }
  >;
};
export type Mudanca =
  | { tipo: "rubricas"; data: string | null; valores: Valores }
  | { tipo: "fixo"; data: string; centavos: number }
  | { tipo: "restaurar"; data: string | null }
  | { tipo: "descartar"; data: null };

export const parcelas = (base: BaseFolha) =>
  base.rubricas.map((r) => r.centavos);
export const somar = (v: Valores) =>
  v.reduce<number>((s, n) => s + (n ?? 0), 0);
export function baseDia(m: Memoria, data: string) {
  if (m.conflitoBase) return null;
  const dia = m.ajustes?.dias[data];
  return dia ? (dia.fixo ?? somar(dia.valores)) : (m.base?.centavos ?? null);
}
const iguais = (a: Valores, b: Valores) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
function conferirFonte(a: BaseFolha, b: BaseFolha | null) {
  return (
    b &&
    a.competencia === b.competencia &&
    a.centavos === b.centavos &&
    a.rubricas.length === b.rubricas.length &&
    a.rubricas.every((r, i) => {
      const atual = b.rubricas[i];
      return (
        r.codigo === atual.codigo &&
        r.descricao === atual.descricao &&
        r.centavos === atual.centavos
      );
    })
  );
}

export function aplicarBases(m: Memoria, ajustes?: Ajustes): Memoria {
  const fonte = m.conflitoBase ? m.base : (m.ajustes?.original ?? m.base);
  const conflito =
    !!ajustes &&
    (!conferirFonte(ajustes.original, fonte) ||
      Object.entries(ajustes.dias).some(
        ([data, dia]) =>
          m.dias.filter((d) => d.data === data).length !== 1 ||
          !m.dias.some(
            (d) =>
              d.data === data && d.portaria === dia.portaria && d.minutos > 0,
          ),
      ));
  const ativos = conflito ? undefined : ajustes;
  const base =
    ativos && fonte
      ? {
          ...fonte,
          centavos: somar(ativos.mensal),
          rubricas: fonte.rubricas.flatMap((r, i) => {
            const centavos = ativos.mensal[i];
            return centavos === null ? [] : [{ ...r, centavos }];
          }),
        }
      : fonte;
  const bases = Object.fromEntries(
    Object.entries(ativos?.dias ?? {}).map(([data, d]) => [
      data,
      d.fixo ?? somar(d.valores),
    ]),
  );
  const resultado: Memoria = folhaComMemoria(m, base, bases);
  delete resultado.ajustes;
  delete resultado.conflitoBase;
  if (ajustes) resultado.ajustes = ajustes;
  if (conflito) resultado.conflitoBase = true;
  if (m.revisao === "PREVIA" || conflito) {
    resultado.total = resultado.dezembro = resultado.janeiro = null;
    for (const dia of resultado.dias)
      if (!dia.minutos || conflito) dia.valor = null;
  }
  return resultado;
}

function folhaComMemoria(
  m: Memoria,
  base: BaseFolha | null,
  bases: Record<string, number>,
) {
  return { ...m, ...folhaServidor({ ...m, base }, m.percentual, false, bases) };
}
export class ErroAjuste extends Error {}
function validarValor(n: number) {
  if (!Number.isSafeInteger(n) || n <= 0 || n > 9999999999)
    throw new ErroAjuste("Informe uma base positiva de até R$ 99.999.999,99.");
}
export function ajustar(m: Memoria, mudanca: Mudanca) {
  if (mudanca.tipo === "descartar") {
    if (!m.ajustes || !m.conflitoBase || !m.base)
      throw new ErroAjuste("Não foi possível restaurar a base do SARH.");
    return {
      memoria: aplicarBases(m),
      descricao: "Restaurada a base do SARH para toda a competência.",
    };
  }
  const original = m.ajustes?.original ?? m.base;
  if (
    !original ||
    m.conflitoBase ||
    somar(parcelas(original)) !== original.centavos
  )
    throw new ErroAjuste("Base do SARH indisponível ou alterada.");
  const anterior = m.ajustes ?? {
    original,
    mensal: parcelas(original),
    dias: {} as Ajustes["dias"],
  };
  const ajustes: Ajustes = { ...anterior, dias: { ...anterior.dias } };
  const data = mudanca.data;
  const alvo = m.dias.filter((d) => d.data === data);
  if (data && (alvo.length !== 1 || alvo[0].minutos <= 0))
    throw new ErroAjuste("Escolha uma data única com trabalho efetivo.");
  const excecao = data ? anterior.dias[data] : undefined;
  const antes = excecao?.valores ?? anterior.mensal;
  const valorAntes = excecao?.fixo ?? somar(antes);
  let descricao = "";
  if (mudanca.tipo === "restaurar") {
    if (data) {
      if (!excecao) throw new ErroAjuste("Este dia já segue a competência.");
      delete ajustes.dias[data];
    } else {
      if (iguais(anterior.mensal, parcelas(original)))
        throw new ErroAjuste("A competência já usa a base original.");
      ajustes.mensal = parcelas(original);
    }
    descricao = data
      ? "Voltou a seguir a competência"
      : "Restauradas as rubricas do SARH";
  } else if (mudanca.tipo === "fixo") {
    validarValor(mudanca.centavos);
    if (excecao?.fixo === mudanca.centavos)
      throw new ErroAjuste("Nenhuma alteração.");
    ajustes.dias[mudanca.data] = {
      portaria: alvo[0].portaria,
      valores: antes,
      fixo: mudanca.centavos,
    };
    descricao = "Base diária informada diretamente";
  } else {
    const v = mudanca.valores;
    if (v.length !== original.rubricas.length)
      throw new ErroAjuste("A composição da base mudou.");
    validarValor(somar(v));
    const alteradas: string[] = [];
    v.forEach((n, i) => {
      if (n === antes[i]) return;
      const r = original.rubricas[i];
      if (n !== null && n !== r.centavos) validarValor(n);
      const rotulo = (n: number | null) => (n === null ? "excluída" : moeda(n));
      alteradas.push(r.codigo + " " + rotulo(antes[i]) + " → " + rotulo(n));
    });
    if (!alteradas.length && excecao?.fixo == null)
      throw new ErroAjuste("Nenhuma alteração.");
    if (data)
      ajustes.dias[data] = {
        portaria: alvo[0].portaria,
        valores: v,
        fixo: null,
      };
    else ajustes.mensal = v;
    descricao = alteradas.join(", ") || "Base recomposta por rubricas";
  }
  const manter =
    Object.keys(ajustes.dias).length ||
    !iguais(ajustes.mensal, parcelas(original));
  const memoria = aplicarBases(m, manter ? ajustes : undefined);
  const depois = data ? baseDia(memoria, data) : memoria.base!.centavos;
  return {
    memoria,
    descricao:
      (data ?? m.competencia) +
      " · " +
      descricao +
      " · " +
      moeda(valorAntes) +
      " → " +
      moeda(depois),
  };
}
