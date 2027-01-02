import { resumoHoras, type Linha } from "./dominio";
import { minutosPagos } from "@/modules/recesso-forense/application/services/limite-pecunia";
import {
  csv,
  planilha,
} from "@/modules/recesso-forense/application/services/exportar-folha";
import { horas } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import {
  divisor,
  moeda,
} from "@/modules/recesso-forense/application/services/folha-recesso";
import { baseDia } from "./bases";

export function tabelas(linhas: Linha[]) {
  const itens = linhas.map((l) => {
    const m = l.memoria,
      f = l.folha!;
    const resumo = resumoHoras(m);
    return [
      m.matricula,
      m.nome,
      m.competencia,
      f.chave,
      f.rubrica,
      (m.total ?? 0) / 100,
      horas(m.minPecunia),
      m.unidade,
      0,
      "R",
      "001",
      "V",
      f.rubrica === 114050 ? "D" : "E",
      f.processo,
      f.empenho,
      l.lote!,
      l.estado,
      resumo.diasFolga,
      horas(resumo.limite.credito),
      horas(resumo.limite.saldo),
    ];
  });
  return {
    Conferencia: [
      [
        "Matrícula",
        "Servidor",
        "Competência",
        "Chave folha",
        "Rubrica",
        "Valor (R$)",
        "Horas",
        "Unidade",
        "Dependente",
        "Tipo",
        "Prazo",
        "Parâmetro",
        "Origem sugerida",
        "Processo",
        "Empenho",
        "Lote SECP",
        "Estado",
        "Folgas (dias)",
        "Crédito convertido",
        "Saldo inicial",
      ],
      ...itens,
    ],
    Memoria: [
      [
        "Matrícula",
        "Data",
        "Portaria",
        "Chefia",
        "Limite",
        "Trabalhado",
        "Pecúnia até 44h",
        "Base (R$)",
        "Adicional (%)",
        "Valor (R$)",
        "Homologação",
        "Aceite SECAD",
        "Excedente para conversão",
        "Crédito dobrado",
        "Opção",
        "Divisor (h)",
      ],
      ...linhas.flatMap(({ memoria: m }) =>
        m.dias.map((d) => [
          m.matricula,
          d.data,
          d.portaria,
          d.chefia,
          horas(d.previsto),
          horas(d.trabalhado),
          horas(minutosPagos(d)),
          d.escolha === "FOLGA" ? "" : baseDia(m, d.data)! / 100,
          d.escolha === "FOLGA" ? "" : (d.regra?.percentual ?? m.percentual),
          d.valor! / 100,
          m.homologacao,
          m.aceite,
          horas(d.excedente ?? 0),
          horas((d.excedente ?? 0) * 2),
          d.escolha,
          d.escolha === "FOLGA"
            ? ""
            : (d.regra?.divisorMinutos ?? divisor) / 60,
        ]),
      ),
    ],
  };
}
export async function baixar(linhas: Linha[], formato: string) {
  const dados = tabelas(linhas),
    nome = "SEPAG-" + linhas[0].lote;
  const total = linhas.reduce((s, l) => s + l.memoria.total!, 0);
  if (formato === "pdf") {
    const { jsPDF } = await import("jspdf");
    const { default: table } = await import("jspdf-autotable");
    const pdf = new jsPDF({ orientation: "landscape" });
    pdf.setFontSize(11);
    pdf.text(
      "Conferência SEPAG · Lote " +
        linhas[0].lote +
        " · Seleção " +
        moeda(total),
      12,
      12,
    );
    const f = linhas[0].folha!;
    pdf.text(
      "Processo " + (f.processo || "—") + "   Empenho " + (f.empenho || "—"),
      12,
      19,
    );
    const [head, ...body] = dados.Conferencia.map((row) => row.slice(0, 8));
    table(pdf, { head: [head], body, startY: 24, styles: { fontSize: 8 } });
    pdf.addPage();
    table(pdf, {
      head: [dados.Memoria[0]],
      body: dados.Memoria.slice(1),
      styles: { fontSize: 7 },
    });
    pdf.save(nome + ".pdf");
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    formato === "csv"
      ? new Blob([csv(dados.Conferencia)], { type: "text/csv;charset=utf-8" })
      : new Blob([new Uint8Array(planilha(dados))], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
  );
  a.download = nome + "." + formato;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
