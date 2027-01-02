import {
  folhaServidor,
  moeda,
  type BaseFolha,
} from "@/modules/recesso-forense/application/services/folha-recesso";
import type { Memoria } from "./dominio";

// Índices da lista ordenada do SARH, inclusive quando o código se repete.
// null significa parcela excluída. Uma exceção diária congela sua própria composição.
// Os números mantêm o código e descrição originais (inclui o histórico legado).
// Edições de identificação e novas parcelas levam a rubrica completa.
export type Rubrica = BaseFolha["rubricas"][number];
export type Valores = (number | Rubrica | null)[];
export function rubrica(
  original: BaseFolha,
  valor: Valores[number],
  i: number,
) {
  if (typeof valor !== "number") return valor;
  if (!original.rubricas[i])
    throw new ErroAjuste("Informe o código e a descrição da nova rubrica.");
  return { ...original.rubricas[i], centavos: valor };
}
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
  v.reduce<number>(
    (s, n) => s + (typeof n === "number" ? n : (n?.centavos ?? 0)),
    0,
  );
// As parcelas sem edição acompanham a vigência funcional do dia.
export function valoresVigentes(
  original: BaseFolha,
  mensal: Valores,
  data: string,
): Valores {
  const vigente = original.porDia?.[data];
  if (!vigente) return mensal;
  return mensal.map((valor, i) => {
    const fonte = original.rubricas[i],
      dia = vigente.rubricas[i];
    return fonte &&
      dia &&
      dia.codigo === fonte.codigo &&
      valor === fonte.centavos
      ? dia.centavos
      : valor;
  });
}
export function baseDia(m: Memoria, data: string) {
  if (m.conflitoBase) return null;
  const dia = m.ajustes?.dias[data];
  if (dia) return dia.fixo ?? somar(dia.valores);
  if (m.ajustes)
    return somar(valoresVigentes(m.ajustes.original, m.ajustes.mensal, data));
  return m.base?.porDia
    ? (m.base.porDia[data]?.centavos ?? null)
    : (m.base?.centavos ?? null);
}
const iguais = (a: Valores, b: Valores) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
export function conferirFonte(a: BaseFolha, b: BaseFolha | null): boolean {
  return (
    !!b &&
    a.competencia === b.competencia &&
    Object.keys(a.porDia ?? {}).length === Object.keys(b.porDia ?? {}).length &&
    Object.entries(a.porDia ?? {}).every(([data, origem]) =>
      conferirFonte(origem, b.porDia?.[data] ?? null),
    ) &&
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

export function ordenarRubricas(base: BaseFolha) {
  for (const b of [base, ...Object.values(base.porDia ?? {})]) {
    b.rubricas.sort(
      (a, b) =>
        a.codigo - b.codigo ||
        a.centavos - b.centavos ||
        a.descricao.localeCompare(b.descricao),
    );
  }
  return base;
}

export function comporRubricas(
  fonte: BaseFolha,
  valores: Valores,
  fixo?: number | null,
): BaseFolha {
  const rubricas =
    fixo != null ? [] : valores.flatMap((v, i) => rubrica(fonte, v, i) ?? []);
  return {
    competencia: fonte.competencia,
    descricao: fonte.descricao,
    centavos: fixo ?? somar(valores),
    rubricas,
  };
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
              d.escolha === "PECUNIA" &&
              d.data === data &&
              d.portaria === dia.portaria &&
              d.minutos > 0,
          ),
      ));
  const ativos = conflito ? undefined : ajustes;
  const base =
    ativos && fonte
      ? {
          ...fonte,
          ...comporRubricas(fonte, ativos.mensal),
        }
      : fonte;
  const bases = Object.fromEntries(
    Object.entries(ativos?.dias ?? {}).map(([data, d]) => [
      data,
      d.fixo ?? somar(d.valores),
    ]),
  );
  if (ativos && fonte?.porDia)
    for (const data of Object.keys(fonte.porDia)) {
      bases[data] ??= somar(valoresVigentes(fonte, ativos.mensal, data));
    }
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
  if (
    data &&
    (alvo.length !== 1 || alvo[0].escolha !== "PECUNIA" || alvo[0].minutos <= 0)
  )
    throw new ErroAjuste("Escolha uma data única com trabalho efetivo.");
  const excecao = data ? anterior.dias[data] : undefined;
  const antes =
    excecao?.valores ??
    (data ? valoresVigentes(original, anterior.mensal, data) : anterior.mensal);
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
    const tamanho = original.rubricas.length;
    if (mudanca.valores.length < tamanho || mudanca.valores.length > 500)
      throw new ErroAjuste("Confira a quantidade de rubricas (máximo de 500).");
    const usados = new Map<number, boolean>();
    const v: Valores = mudanca.valores.map((valor, i) => {
      const fonte = original.rubricas[i];
      if (valor === null) {
        if (!fonte) throw new ErroAjuste("Remova a parcela vazia.");
        return null;
      }
      const r = rubrica(original, valor, i)!;
      const codigoOriginal = fonte?.codigo === r.codigo;
      const mesma = codigoOriginal && fonte.descricao === r.descricao;
      if (
        !mesma &&
        (!Number.isSafeInteger(r.codigo) ||
          r.codigo <= 0 ||
          r.codigo > 999999999)
      )
        throw new ErroAjuste("Informe um código de rubrica de 1 a 9 dígitos.");
      if (!mesma && (!r.descricao.trim() || r.descricao.length > 160))
        throw new ErroAjuste(
          "Informe a descrição da rubrica (até 160 caracteres).",
        );
      if (usados.has(r.codigo) && !(codigoOriginal && usados.get(r.codigo)))
        throw new ErroAjuste("Código de rubrica repetido: " + r.codigo + ".");
      usados.set(r.codigo, codigoOriginal);
      if (!mesma || r.centavos !== fonte.centavos) validarValor(r.centavos);
      return mesma ? r.centavos : { ...r, descricao: r.descricao.trim() };
    });
    validarValor(somar(v));
    const alteradas: string[] = [];
    const rotulo = (r: Rubrica) =>
      r.codigo + " · " + r.descricao + " (" + moeda(r.centavos) + ")";
    function registrar(a: Rubrica | null, b: Rubrica | null) {
      if (!a && b) alteradas.push("Incluída " + rotulo(b));
      else if (a && !b) alteradas.push("Excluída " + rotulo(a));
      else if (
        a &&
        b &&
        (a.codigo !== b.codigo ||
          a.descricao !== b.descricao ||
          a.centavos !== b.centavos)
      )
        alteradas.push(rotulo(a) + " → " + rotulo(b));
    }
    for (let i = 0; i < tamanho; i++) {
      registrar(rubrica(original, antes[i], i), rubrica(original, v[i], i));
    }
    // A remoção de uma parcela manual desloca as seguintes na lista.
    const extras = (lista: Valores) =>
      new Map(
        lista.slice(tamanho).map((valor, i) => {
          const r = rubrica(original, valor, i + tamanho)!;
          return [r.codigo, r] as const;
        }),
      );
    const anteriores = extras(antes),
      novas = extras(v);
    for (const codigo of new Set([...anteriores.keys(), ...novas.keys()])) {
      registrar(anteriores.get(codigo) ?? null, novas.get(codigo) ?? null);
    }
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
