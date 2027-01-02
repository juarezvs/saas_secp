import { folgasConvertidas } from "./limite-pecunia";
import { strToU8, zipSync } from "fflate";
import { horas } from "./apuracao-recesso";
import { type LinhaFolha, moeda } from "./folha-recesso";
type Tabela = (string | number)[][];
const xml = (v: string) =>
  v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const letra = (n: number): string =>
  (n >= 26 ? letra(Math.floor(n / 26) - 1) : "") +
  String.fromCharCode(65 + (n % 26));
export function planilha(tabelas: Record<string, Tabela>) {
  const arquivos: Record<string, Uint8Array> = {};
  const nomes = Object.keys(tabelas);
  const ns = "http://schemas.openxmlformats.org/";
  const rel = ns + "officeDocument/2006/relationships";
  const tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const pasta = ns + "spreadsheetml/2006/main";
  const links = (v: string) =>
    '<Relationships xmlns="' +
    ns +
    'package/2006/relationships">' +
    v +
    "</Relationships>";
  arquivos["[Content_Types].xml"] = strToU8(
    '<Types xmlns="' +
      ns +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      tipo +
      'sheet.main+xml"/>' +
      nomes
        .map(
          (_, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) +
            '.xml" ContentType="' +
            tipo +
            'worksheet+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  arquivos["_rels/.rels"] = strToU8(
    links(
      '<Relationship Id="rId1" Type="' +
        rel +
        '/officeDocument" Target="xl/workbook.xml"/>',
    ),
  );
  arquivos["xl/workbook.xml"] = strToU8(
    '<workbook xmlns="' +
      pasta +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      nomes
        .map(
          (nome, i) =>
            '<sheet name="' +
            xml(nome) +
            '" sheetId="' +
            (i + 1) +
            '" r:id="rId' +
            (i + 1) +
            '"/>',
        )
        .join("") +
      "</sheets></workbook>",
  );
  arquivos["xl/_rels/workbook.xml.rels"] = strToU8(
    links(
      nomes
        .map(
          (_, i) =>
            '<Relationship Id="rId' +
            (i + 1) +
            '" Type="' +
            rel +
            '/worksheet" Target="worksheets/sheet' +
            (i + 1) +
            '.xml"/>',
        )
        .join(""),
    ),
  );
  nomes.forEach((nome, i) => {
    arquivos["xl/worksheets/sheet" + (i + 1) + ".xml"] = strToU8(
      '<worksheet xmlns="' +
        pasta +
        '"><cols><col min="1" max="32" width="22" customWidth="1"/></cols><sheetData>' +
        tabelas[nome]
          .map(
            (row, r) =>
              '<row r="' +
              (r + 1) +
              '">' +
              row
                .map(
                  (v, c) =>
                    '<c r="' +
                    letra(c) +
                    (r + 1) +
                    '" ' +
                    (typeof v === "number"
                      ? 't="n"><v>' + v + "</v>"
                      : 't="inlineStr"><is><t>' + xml(v) + "</t></is>") +
                    "</c>",
                )
                .join("") +
              "</row>",
          )
          .join("") +
        "</sheetData></worksheet>",
    );
  });
  return zipSync(arquivos, { level: 1 });
}
export function csv(rows: Tabela) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((v) =>
            typeof v === "number"
              ? String(v).replace(".", ",")
              : '"' +
                v.replace(/^[\s]*[=+@-]/, "'$&").replaceAll('"', '""') +
                '"',
          )
          .join(";"),
      )
      .join("\r\n")
  );
}
export function tabelasFolha(
  linhas: LinhaFolha[],
  titulo: string,
  pct: number,
  financeiro: boolean,
  simulacao: boolean,
) {
  const reais = (v: number | null) => (v === null ? "Indisponível" : v / 100);
  const consolidado: Tabela = [
    [
      "Relatório",
      "Matrícula",
      "Servidor",
      "Cargo",
      "Unidade",
      "Portarias",
      "Dezembro",
      "Janeiro",
      ...(financeiro
        ? [
            ...["Dez", "Jan"].flatMap((m) =>
              ["Folha SARH", "Base (R$)", "Hora normal", "Hora recesso"].map(
                (t) => m + " · " + t,
              ),
            ),
            "Rubrica",
            "Dias pecúnia",
            "Horas pecúnia",
            "Dez (R$)",
            "Jan (R$)",
            "Total (R$)",
          ]
        : []),
      "Dias trabalhados para folga",
      simulacao ? "Previsão de folgas (dias)" : "Folgas previstas (dias)",
      "Horas folga",
      "Crédito em dobro por opção",
      "Dias por opção",
      "Dias por excedente de 44h",
    ],
  ];
  const diario: Tabela = [
    [
      "Relatório",
      "Matrícula",
      "Servidor",
      "Data",
      "Portaria",
      "Chefia",
      "Situação",
      "Opção",
      "Limite",
      "Apurado",
      "Considerado",
      "Excedente mensal",
      "Origem",
      ...(financeiro ? ["Pecúnia (R$)"] : []),
    ],
  ];
  for (const l of linhas) {
    const status = (mes: string) =>
      l.dias.find((d) => d.data.slice(5, 7) === mes)?.fluxo ?? "—";
    consolidado.push([
      titulo,
      l.matricula,
      l.nome,
      l.cargo,
      l.unidade,
      [...new Set(l.dias.map((d) => d.portaria))].join(", "),
      status("12"),
      status("01"),
      ...(financeiro
        ? [
            ...["12", "01"].flatMap((m) => {
              const ref = l.referencias.find((r) =>
                r.competencia.endsWith("-" + m),
              );
              return ref
                ? [
                    ref.competencia,
                    reais(ref.base?.centavos ?? null),
                    reais(ref.hora),
                    reais(ref.horaRecesso),
                  ]
                : ["—", "—", "—", "—"];
            }),
            "HE_RECESSO_" + pct,
            l.pecunia,
            horas(l.minPecunia),
            reais(l.dezembro),
            reais(l.janeiro),
            reais(l.total),
          ]
        : []),
      l.folgas,
      l.folgasComAdicional + folgasConvertidas(l.dias),
      horas(l.minFolga),
      horas(l.creditoFolga),
      l.folgasComAdicional,
      folgasConvertidas(l.dias),
    ]);
    for (const d of l.dias)
      diario.push([
        titulo,
        l.matricula,
        l.nome,
        d.data,
        d.portaria,
        d.chefia,
        d.fluxo,
        d.escolha,
        horas(d.previsto),
        horas(d.trabalhado),
        horas(d.minutos),
        horas(d.excedente ?? 0),
        d.origem,
        ...(financeiro ? [reais(d.valor)] : []),
      ]);
  }
  return { Consolidado: consolidado, "Memória diária": diario };
}
export async function exportarFolha(
  formato: string,
  linhas: LinhaFolha[],
  titulo: string,
  pct: number,
  financeiro: boolean,
  simulacao: boolean,
  arquivo: string,
) {
  const tabelas = tabelasFolha(linhas, titulo, pct, financeiro, simulacao);
  if (formato === "pdf") {
    const { jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");
    const pdf = new jsPDF({ orientation: "landscape" });
    pdf.setFontSize(12);
    pdf.text(titulo, 14, 13);
    autoTable(pdf, {
      startY: 19,
      head: [
        [
          "Matrícula",
          "Servidor / Unidade",
          "Folgas previstas (dias)",
          "Horas folga",
          ...(financeiro
            ? ["Horas pecúnia", "Dezembro", "Janeiro", "Total"]
            : []),
        ],
      ],
      body: linhas.map((l) => [
        l.matricula,
        l.nome + " / " + l.unidade,
        l.folgasComAdicional,
        horas(l.minFolga),
        ...(financeiro
          ? [
              horas(l.minPecunia),
              moeda(l.dezembro),
              moeda(l.janeiro),
              moeda(l.total),
            ]
          : []),
      ]),
      styles: { fontSize: 8 },
    });
    pdf.addPage();
    pdf.text(titulo + " · Memória diária", 14, 13);
    const [head, ...body] = tabelas["Memória diária"];
    autoTable(pdf, {
      startY: 19,
      head: [head.slice(1)],
      body: body.map((row) => row.slice(1)),
      styles: { fontSize: 7 },
    });
    pdf.save(arquivo + ".pdf");
    return;
  }
  const blob =
    formato === "csv"
      ? new Blob([csv(tabelas.Consolidado)], { type: "text/csv;charset=utf-8" })
      : new Blob([new Uint8Array(planilha(tabelas))], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = arquivo + "." + formato;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
