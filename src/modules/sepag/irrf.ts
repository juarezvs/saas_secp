// Tabela mensal da Receita Federal em centavos. Alíquotas em milésimos.
// https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2025
type Faixa = readonly [ate: number, milesimos: number, deducao: number];
const tabelas: { inicio: string; fim: string; faixas: Faixa[] }[] = [
  {
    inicio: "2025-01",
    fim: "2025-04",
    faixas: [
      [225920, 0, 0],
      [282665, 75, 16944],
      [375105, 150, 38144],
      [466468, 225, 66277],
      [Infinity, 275, 89600],
    ],
  },
  {
    inicio: "2025-05",
    fim: "2027-12",
    faixas: [
      [242880, 0, 0],
      [282665, 75, 18216],
      [375105, 150, 39416],
      [466468, 225, 67549],
      [Infinity, 275, 90873],
    ],
  },
];
export function tabelaRra(pagamento: string) {
  return tabelas.find((t) => t.inicio <= pagamento && pagamento <= t.fim);
}
export function rubricaIR(competencia: string, pagamento: string) {
  if (
    !/^\d{4}-(01|12)$/.test(competencia) ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(pagamento) ||
    pagamento < competencia
  )
    return null;
  return pagamento.slice(0, 4) > competencia.slice(0, 4) ? 511157 : 511001;
}

export function nmValido(nm: number) {
  return (
    Number.isSafeInteger(nm) && nm > 0 && Number.isSafeInteger(nm * 466468)
  );
}

export function calcularIR(
  bruto: number,
  competencia: string,
  pagamento: string,
  nm = 1,
) {
  const codigo = rubricaIR(competencia, pagamento);
  if (!codigo || !Number.isSafeInteger(bruto) || bruto < 0)
    throw new RangeError("Competência, pagamento ou bruto inválido.");
  if (!nmValido(nm) || (codigo === 511001 && nm !== 1))
    throw new RangeError("Número de meses inválido.");
  const tabela = codigo === 511157 ? tabelaRra(pagamento) : undefined;
  if (codigo === 511157 && !tabela)
    throw new RangeError("Sem tabela de IRRF para o pagamento.");
  const faixa = tabela?.faixas.find(([limite]) => bruto <= limite * nm);
  const milesimos = faixa?.[1] ?? 275;
  const deducao = (faixa?.[2] ?? 0) * nm;
  // Inteiros exatos, inclusive no navegador. Arredondamento HALF_UP só no fim.
  const proporcional =
    Math.floor(bruto / 1000) * milesimos +
    Math.floor(((bruto % 1000) * milesimos + 500) / 1000);
  const imposto = Math.max(0, proporcional - deducao);
  return {
    codigo,
    incluirIR: codigo !== 511157 || imposto > 0,
    nm,
    aliquota: milesimos / 10,
    deducao,
    imposto,
    liquido: bruto - imposto,
  };
}
