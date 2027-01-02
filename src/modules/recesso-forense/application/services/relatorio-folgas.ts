import type { ConferenciaFolgas } from "./folgas-recesso";
import { horas } from "./apuracao-recesso";
export const dataFolga = (data: string) => data.split("-").reverse().join("/");
export function relatorioFolgas(dados: ConferenciaFolgas, competencia: string) {
  const itens = dados.linhas.filter(
    (l) =>
      l.autorizado &&
      l.porOpcao + l.folgas > 0 &&
      (!competencia || l.competencia === competencia),
  );
  const linhas = [
    [
      "Seccional",
      "Recesso",
      "Matrícula",
      "Servidor",
      "Competência",
      "Horários de origem e portaria",
      "Excedente",
      "Crédito em dobro",
      "Dias por conversão (6h)",
      "Dias por opção",
      "Total de dias para assento",
      "Resíduo inicial (fora do assento)",
    ],
    ...itens.map((l) => [
      dados.sigla,
      dados.ano,
      l.matricula,
      l.nome,
      dataFolga(l.competencia),
      l.dias
        .filter(
          (d) => d.excedente > 0 || (d.escolha === "FOLGA" && d.minutos > 0),
        )
        .map(
          (d) =>
            dataFolga(d.data) +
            " · " +
            d.portaria +
            " · " +
            (d.excedente
              ? horas(d.excedente) + " excedentes"
              : "opção por folga"),
        )
        .join(" | "),
      horas(l.excedente),
      horas(l.credito),
      l.folgas,
      l.porOpcao,
      l.folgas + l.porOpcao,
      horas(l.saldo),
    ]),
  ];
  const campo = (v: string | number) =>
    '"' +
    String(v)
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"';
  return (
    "\uFEFF" + linhas.map((l) => l.map(campo).join(";")).join("\r\n") + "\r\n"
  );
}
