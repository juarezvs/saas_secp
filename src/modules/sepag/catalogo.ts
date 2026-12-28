import type { catalogoSepagSarh } from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
type Dados = Awaited<ReturnType<typeof catalogoSepagSarh>>;
type Opcao = { rotulo: string; centavos: number };
export type Sugestao = {
  codigo: number;
  descricao: string;
  referencia: string;
  opcoes: Opcao[];
};
const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

export function prepararCatalogo({ rubricas, tabela }: Dados) {
  return {
    tabela,
    rubricas: rubricas
      .filter((r) => r.descricao)
      .map((r) => {
        let busca = normal(r.descricao);
        if (busca.includes("ADICIONAL DE QUALIFICACAO")) busca += " AQ";
        if (r.codigo >= 111111 && r.codigo <= 111130) {
          const i = (r.codigo - 111111) % 10;
          const categoria = i < 6 ? "FC" : "CJ",
            nivel = i < 6 ? i + 1 : i - 5;
          busca +=
            " " +
            categoria +
            " 0" +
            nivel +
            " " +
            categoria +
            "0" +
            nivel +
            " " +
            categoria +
            nivel +
            " " +
            (r.codigo <= 111120 ? "INTEGRAL" : "OPCAO");
        }
        return { ...r, busca };
      }),
  };
}

function sugerir(
  { codigo, descricao }: Dados["rubricas"][number],
  tabela: Dados["tabela"],
  competencia: string,
): Sugestao {
  const opcoes: Opcao[] = [];
  const incluir = (rotulo: string, centavos: number) => {
    if (Number.isSafeInteger(centavos) && centavos > 0)
      opcoes.push({ rotulo, centavos });
  };
  if (codigo >= 111111 && codigo <= 111130) {
    const i = (codigo - 111111) % 10;
    const f = tabela.find((t) => t.nivel === (i < 6 ? 251 + i : 261 + i - 6));
    if (f) {
      if (codigo <= 111120) incluir("Integral", f.integral);
      else incluir("Opção", f.opcao);
    }
  }
  const cj = tabela.find((t) => t.nivel === 261);
  if (competencia >= "2026-01" && cj && cj.referencia >= "2026-01") {
    // VR = 6,5% do CJ-01 integral. Arredondamento da parcela unitária em centavos.
    const vr = Math.round((cj.integral * 65) / 1000);
    if (codigo === 114002 || codigo === 114102) {
      incluir("Especialização", vr);
      incluir("Duas especializações", 2 * vr);
    }
    if (codigo === 114002 || codigo === 114103)
      incluir("Mestrado", Math.round((vr * 7) / 2));
    if (codigo === 114002 || codigo === 114104) incluir("Doutorado", 5 * vr);
    if (codigo === 114108 || codigo === 116042) incluir("Graduação", vr);
    if (codigo === 114100)
      for (let n = 1; n <= 3; n++)
        incluir("Treinamento · " + n * 120 + " h", n * Math.round(vr / 5));
    if (codigo === 114010)
      for (let n = 1; n <= 2; n++)
        incluir(
          n === 1 ? "Uma certificação" : "Duas certificações",
          Math.round((vr * n) / 2),
        );
  }
  return { codigo, descricao, opcoes, referencia: tabela[0]?.referencia ?? "" };
}
export function pesquisar(
  c: ReturnType<typeof prepararCatalogo>,
  termo: string,
  competencia: string,
  exato: boolean,
) {
  const q = normal(termo);
  if (!q) return [];
  const termos = q.split(" ");
  const encontrados = c.rubricas.filter((r) =>
    exato
      ? r.codigo === Number(q)
      : String(r.codigo).startsWith(q) ||
        termos.every((t) => r.busca.includes(t)),
  );
  const prioridade = (r: (typeof encontrados)[number]) =>
    r.codigo === Number(q)
      ? 0
      : r.codigo >= 111111 && r.codigo <= 111130
        ? 1
        : r.codigo >= 114000 && r.codigo <= 114110
          ? 2
          : r.busca.startsWith(q)
            ? 3
            : 4;
  return encontrados
    .sort((a, b) => prioridade(a) - prioridade(b) || a.codigo - b.codigo)
    .slice(0, 30)
    .map((r) => sugerir(r, c.tabela, competencia));
}
