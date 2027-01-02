import type { Connection } from "oracledb";
import { obterConfiguracaoSarhOracle } from "@/modules/integracoes/sarh/application/services/sarh-oracle-config.service";
import type {
  ContrachequeCompetencia,
  ContrachequeDados,
  ContrachequeDocumento,
  ContrachequeRubrica,
  ContrachequeHistorico,
} from "../../domain/contracheque.types";
import {
  competenciaParaDataFolha,
  lerIdDocumentoContracheque,
  montarIdDocumentoContracheque,
  normalizarCompetenciaContracheque,
} from "../../application/services/formatar-contracheque.service";

export type PadraoSarh = {
  matricula: string;
  inicio: string;
  fim: string;
  nivel: string | null;
  classe: string | null;
  padrao: string | null;
  vencimento: number | null;
  gaj: number | null;
  anuenios: number | null;
};

// A referência da ficha pode anteceder uma progressão já vigente no exercício.
// Consultar todos os intervalos do mês, com a movimentação mais recente primeiro.
export async function padroesHorasExtrasSarh(
  orgaoId: string,
  competencia: string,
  matriculas: string[],
) {
  if (!matriculas.length) return [];
  const { connection } = await conectar(orgaoId);
  try {
    const binds: Record<string, string> = { competencia };
    const lista = matriculas.map((matricula, i) => {
      binds["m" + i] = matricula;
      return ":m" + i;
    });
    return await executar<PadraoSarh>(connection, `
      with periodo as (
        select to_date(:competencia,'YYYY-MM') mes from dual
      )
      select upper(trim(m.mvfu_matricula_folha)) as "matricula",
             to_char(m.mvfu_dat_inic_exerc,'YYYY-MM-DD') as "inicio",
             to_char(least(nvl(m.mvfu_dat_fim_exerc,last_day(t.mes)),
                           nvl(m.mvfu_dat_fim_mov,last_day(t.mes))),'YYYY-MM-DD') as "fim",
             trim(p.pdre_nivel) as "nivel", trim(p.pdre_classe) as "classe",
             trim(p.pdre_padrao) as "padrao",
             round(v.valorrefe * 100) as "vencimento", round(v.gaj * 100) as "gaj",
             c.anuenios as "anuenios"
        from sarh.rh_movimentacao_funcional m cross join periodo t
        left join sarh.rh_padrao_referencia p
          on p.pdre_cod_padrao=m.mvfu_pdre_cod_padrao
        left join spddba01.admfpt01 v
          on v.codrefer=m.mvfu_pdre_cod_padrao and v.dat_refer=t.mes
        left join spddba01.admfpt52 c
          on c.codiserv=m.mvfu_matricula_folha and c.chave_folha=t.mes and c.sequdepe=0
       where upper(trim(m.mvfu_matricula_folha)) in (${lista.join(",")})
         and m.mvfu_pdre_cod_padrao is not null
         and m.mvfu_dat_inic_exerc < add_months(t.mes,1)
         and (m.mvfu_dat_fim_exerc is null or m.mvfu_dat_fim_exerc >= t.mes)
         and (m.mvfu_dat_fim_mov is null or m.mvfu_dat_fim_mov >= t.mes)
       order by m.mvfu_dat_inic_exerc desc, m.mvfu_cod_mov_func desc
    `, binds);
  } finally {
    await connection.close();
  }
}

export async function listarFolhasRecessoSarh(orgaoId: string, competencia: string, chave?: string) {
  const { connection } = await conectar(orgaoId);
  try {
    return await executar<{ chave: string; descricao: string }>(
      connection,
      `select to_char(chave_folha,'YYYY-MM-DD') as "chave", trim(descricao) as "descricao"
         from spddba01.admfpt50
        where ${chave ? "chave_folha=to_date(:chave,'YYYY-MM-DD')" :
          "chave_folha >= to_date(:competencia,'YYYY-MM') and tipo_folha='S' and upper(descricao) like '%RECESSO%'"}
        order by chave_folha desc`,
      chave ? { chave } : { competencia },
    );
  } finally {
    await connection.close();
  }
}

// Cadastro base do servidor na folha de destino. SEQUDEPE é distinto do
// sequencial de lançamento da rubrica em ADMFPT54/55.
export async function vinculosFolhaSepag(orgaoId:string,chave:string,matriculas:string[]){
  if(!matriculas.length)return [];
  const {connection}=await conectar(orgaoId);
  try{
    const binds:Record<string,string>={chave};
    const lista=matriculas.map((mat,i)=>{
      binds["m"+i]=mat.trim().toUpperCase();
      return ":m"+i;
    });
    return await executar<{matricula:string;seqdep:number|null}>(connection,`
       select upper(trim(c.codiserv)) as "matricula", c.sequdepe as "seqdep"
       from spddba01.admfpt52 c
       where c.chave_folha=to_date(:chave,'YYYY-MM-DD')
         and upper(trim(c.codiserv)) in (${lista.join(",")})
         and c.tipo_servidor <> 'PE'`,binds);
  }finally{
    await connection.close();
  }
}

// Somente o catálogo e a tabela da folha normal, sem lançamentos individuais.
export async function catalogoSepagSarh(orgaoId: string, competencia: string) {
  const { connection } = await conectar(orgaoId);
  try {
    connection.callTimeout = 10000;
    const rubricas = await executar<{codigo:number;descricao:string}>(connection,`
      select to_number(cod_rubrica) as "codigo", trim(des_rubrica) as "descricao"
        from spddba01.admfpt10
       where tip_rubrica='R' and des_rubrica is not null and cod_rubrica > 0
       order by cod_rubrica`,{});
    const tabela = await executar<{nivel:number;referencia:string;integral:number;opcao:number}>(connection,`
      select codgrati as "nivel", to_char(dat_grati,'YYYY-MM') as "referencia",
             round(valor_fc*100) as "integral", round(valor_fc_70*100) as "opcao"
        from spddba01.admfpt02
       where codgrati in (251,252,253,254,255,256,261,262,263,264)
         and dat_grati = (select max(dat_grati) from spddba01.admfpt02
                          where codgrati=261 and extract(day from dat_grati)=1
                            and dat_grati <= to_date(:competencia,'YYYY-MM'))`,{competencia});
    return {rubricas,tabela};
  } finally {
    await connection.close();
  }
}

type OracleDbModule = typeof import("oracledb");
type OracleDbImport = OracleDbModule & {
  default?: OracleDbModule;
};
type OracleRow = Record<string, unknown>;

let oracleClientInicializado = false;

async function carregarOracleDb(oracleHome?: string) {
  const imported = (await import("oracledb")) as OracleDbImport;
  const oracledb = imported.default ?? imported;

  if (!oracleClientInicializado && oracleHome) {
    oracledb.initOracleClient({ libDir: oracleHome });
    oracleClientInicializado = true;
  }

  return oracledb;
}

function toStringOrNull(valor: unknown) {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim();

  return texto ? texto : null;
}

function toNumber(valor: unknown) {
  const numero = Number(valor ?? 0);

  return Number.isFinite(numero) ? numero : 0;
}

function toNumberOrNull(valor: unknown) {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = Number(valor);

  return Number.isFinite(numero) ? numero : null;
}

function toDateOrNull(valor: unknown) {
  if (!valor) return null;
  if (valor instanceof Date) return valor;
  const data = new Date(String(valor));

  return Number.isNaN(data.getTime()) ? null : data;
}

function codigoTotalizador(descricao: string) {
  const normalizada = descricao
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, "")
    .toUpperCase();

  if (normalizada === "BRUTO") return "bruto";
  if (normalizada === "DESCONTO") return "descontos";
  if (normalizada === "LIQUIDO") return "liquido";

  return null;
}

function calcularTotais(rubricas: ContrachequeRubrica[]) {
  const totais = {
    bruto: 0,
    descontos: 0,
    liquido: 0,
  };

  for (const rubrica of rubricas) {
    const totalizador = codigoTotalizador(rubrica.descricao);

    if (totalizador) {
      totais[totalizador] = rubrica.valor;
    }
  }

  if (!totais.bruto) {
    totais.bruto = rubricas
      .filter((rubrica) => rubrica.tipo === "R")
      .reduce((total, rubrica) => total + rubrica.valor, 0);
  }

  if (!totais.descontos) {
    totais.descontos = rubricas
      .filter((rubrica) => rubrica.tipo === "D")
      .reduce((total, rubrica) => total + rubrica.valor, 0);
  }

  if (!totais.liquido) {
    totais.liquido = totais.bruto - totais.descontos;
  }

  return totais;
}

async function conectar(orgaoId: string | null | undefined) {
  const config = await obterConfiguracaoSarhOracle(orgaoId);

  if (!config.username || !config.password || !config.connectString) {
    throw new Error("Configuração Oracle do SARH não encontrada para o órgão.");
  }

  const oracledb = await carregarOracleDb(config.oracleHome);
  const connection = await oracledb.getConnection({
    user: config.username,
    password: config.password,
    connectString: config.connectString,
  });

  return { connection, oracledb };
}

async function executar<T extends OracleRow>(
  connection: Connection,
  sql: string,
  binds: Record<string, string | number>,
) {
  const oracledb = await carregarOracleDb();
  const resultado = await connection.execute<T>(sql, binds, {
    outFormat: oracledb.OUT_FORMAT_OBJECT,
  });

  return resultado.rows ?? [];
}

// Consulta a folha indicada, inclusive de teste, e possíveis duplicidades
// do mesmo exercício nas demais suplementares de recesso.
export async function consultarSepag(
  orgaoId: string,
  chave: string,
  competencia: string,
  rubrica: number,
  matriculas: string[],
  descricaoConfirmada?: string,
  pagamento = chave.slice(0,7),
) {
  const { connection } = await conectar(orgaoId);
  try {
    const folhas = await executar<{ descricao: string }>(
      connection,
      `
 select trim(descricao) as "descricao" from spddba01.admfpt50
 where chave_folha=to_date(:chave,'YYYY-MM-DD')`,
      { chave },
    );
    if (folhas.length !== 1 || (descricaoConfirmada !== undefined && folhas[0].descricao !== descricaoConfirmada)) return null;
    const binds: Record<string, string | number> = {
      chave,
      pagamento,
      competencia,
      rubrica,
    };
    const lista = matriculas
      .map((m, i) => {
        binds["m" + i] = m.trim().toUpperCase();
        return ":m" + i;
      })
      .join(",");
    const consulta = (digitacao: boolean) => `
 select upper(trim(r.codiserv)) as "matricula", '${digitacao ? "Digitação" : "Ficha"}' as "etapa",
 to_char(r.chave_folha,'YYYY-MM-DD') as "chave", to_number(r.cod_rubrica) as "rubrica",
 round(r.${digitacao ? "valor" : "valor_rubrica"}*100) as "valor", r.sequencial as "sequencia",
 to_number(r.ano_referencia) as "ano", to_number(r.mes_referencia) as "mes"
 from spddba01.${digitacao ? "admfpt55" : "admfpt54"} r
 join spddba01.admfpt50 f on f.chave_folha=r.chave_folha
 where upper(trim(r.codiserv)) in (${lista}) and r.sequdepe=0 ${digitacao ? "" : "and r.sequpa=0"}
 and r.tip_rubrica='R'
 and ((r.chave_folha=to_date(:chave,'YYYY-MM-DD') and r.cod_rubrica in (114050,161094))
 or (f.tipo_folha='S' and upper(f.descricao) like '%RECESSO%' and r.cod_rubrica=:rubrica and r.chave_folha>=to_date(:competencia,'YYYY-MM')
 and r.chave_folha<add_months(trunc(to_date(:pagamento,'YYYY-MM'),'YYYY'),12)
 and (r.ano_referencia is null or r.ano_referencia=to_number(substr(:competencia,1,4)))
 and (r.mes_referencia is null or r.mes_referencia=to_number(substr(:competencia,6,2)))))`;
    return await executar<import("@/modules/sepag/dominio").Registro>(
      connection,
      consulta(true) + " union all " + consulta(false),
      binds,
    );
  } finally {
    await connection.close();
  }
}

// Uma folha ordinária por matrícula. A subconsulta de incidências evita
// multiplicar lançamentos quando há várias versões da descrição da rubrica.
export async function rubricasHorasExtrasSarh(
  orgaoId: string,
  competencia: string,
  matriculas: string[],
) {
  const { connection } = await conectar(orgaoId);
  try {
    const binds: Record<string, string> = { competencia };
    const lista = matriculas.map((matricula, i) => {
      binds["m" + i] = matricula;
      return ":m" + i;
    });
    return await executar<{
      matricula: string;
      codigo: number;
      descricao: string;
      valor: number;
      folha: string;
    }>(connection, `
      with folhas as (
        select upper(c.codiserv) as mat, c.chave_folha, c.sequdepe, c.sequpa, c.descricao,
               row_number() over (partition by upper(c.codiserv)
                 order by c.chave_folha desc, c.sequdepe, c.sequpa) as posicao
          from spddba01.sfpt_contracheque c
         where upper(c.codiserv) in (${lista.join(",")})
           and c.chave_folha >= to_date(:competencia, 'YYYY-MM')
           and c.chave_folha < add_months(to_date(:competencia, 'YYYY-MM'), 1)
           and upper(c.descricao) not like '%EXTRAORDIN%'
           and (upper(c.descricao) like '%ORDIN%' or upper(c.descricao) like '%NORMAL%')
      ), incidencias as (
        select distinct a.cod_incidencia codigo
          from spddba01.admfpt20 a
         where a.cod_rubrica = 114050
           and a.dat_rubrica = (
             select max(x.dat_rubrica) from spddba01.admfpt20 x
              where x.cod_rubrica = 114050
                and x.dat_rubrica < add_months(to_date(:competencia, 'YYYY-MM'), 1)
           )
      ), origem as (
        -- Divisão 12 = requisitado. A folha local não reproduz o cadastro
        -- de origem. Não misturar versões nem carregar uma VPI antiga.
        select f.mat, f.descricao, o.cod_rubrica, o.valor_rubrica, o.data_fim,
               nvl(o.data_inicio, o.chave_folha) inicio,
               dense_rank() over (
                 partition by f.mat
                 order by o.chave_folha desc, nvl(o.data_inicio, o.chave_folha) desc
               ) versao
          from folhas f
          join spddba01.admfpt87 o on upper(o.codiserv) = f.mat
           and o.sequdepe = f.sequdepe
         where f.posicao = 1 and f.sequdepe = 0 and f.sequpa = 0
           and o.tip_rubrica = 'R' and o.cod_rubrica in (990089, 990090)
           and o.chave_folha < add_months(to_date(:competencia, 'YYYY-MM'), 1)
           and nvl(o.data_inicio, o.chave_folha) < add_months(to_date(:competencia, 'YYYY-MM'), 1)
           and exists (
             select 1 from spddba01.admfpt58 s
              where s.codiserv = o.codiserv and s.chave_folha = f.chave_folha
                and s.sequdepe = 0 and s.cod_divisao = 12
                and s.dat_inicio <= last_day(to_date(:competencia, 'YYYY-MM'))
                and (s.dat_fim is null or s.dat_fim >= last_day(to_date(:competencia, 'YYYY-MM')))
           )
      )
      select f.mat as "matricula", f.descricao as "folha",
             r.cod_rubrica as "codigo", r.des_rubrica as "descricao",
             r.valor_rubrica as "valor"
        from folhas f
        join spddba01.sfpv_rubricas_contracheque r
          on upper(r.codiserv) = f.mat and r.chave_folha = f.chave_folha
         and r.sequdepe = f.sequdepe and (f.sequpa = 0 or r.sequpa = f.sequpa)
       where f.posicao = 1 and r.tip_rubrica = 'R'
         -- A titularidade vem da movimentação funcional, inclusive após a folha.
         and r.cod_rubrica not between 111111 and 111130
         and r.cod_rubrica not in (990089, 990090)
         and r.cod_rubrica in (select codigo from incidencias)
         and exists (select 1 from spddba01.admfpt10 t
                      where t.cod_rubrica = r.cod_rubrica and t.tip_rubrica = 'R')
      union all
      select o.mat, o.descricao, o.cod_rubrica,
             case o.cod_rubrica when 990089 then 'Remuneração bruta' else 'VPI' end
               || ' (órgão de origem) · SARH em ' || to_char(o.inicio, 'DD/MM/YYYY'),
             o.valor_rubrica
        from origem o
       where o.versao = 1 and o.cod_rubrica in (select codigo from incidencias)
         and (o.data_fim is null or o.data_fim >= last_day(to_date(:competencia, 'YYYY-MM')))
       order by 1, 3
    `, binds);
  } finally {
    await connection.close();
  }
}

export type FuncaoSarh = {
  matricula: string;
  categoria: string;
  referencia: string;
  integral: number | null;
  opcao: number | null;
  codigo: number | null;
};

// Uma linha por lançamento, inclusive de folhas complementares. Só o código
// identifica a modalidade. O valor pago pode ser proporcional ou retroativo.
export async function funcoesHorasExtrasSarh(
  orgaoId: string,
  competencia: string,
  matriculas: string[],
) {
  const { connection } = await conectar(orgaoId);
  try {
    const binds: Record<string, string> = { competencia };
    const lista = matriculas.map((matricula, i) => {
      binds["m" + i] = matricula;
      return ":m" + i;
    });
    return await executar<FuncaoSarh>(connection, `
      with referencia as (
        select to_date(:competencia,'YYYY-MM') mes,
               least(trunc(sysdate),last_day(to_date(:competencia,'YYYY-MM'))) dia
          from dual
      ), titulares as (
        select upper(trim(m.mvfu_matricula_folha)) mat,
               trim(m.mvfu_hifc_categ_func_conf) categoria,
               m.mvfu_fcon_cod_folha gratificacao, ref.mes, ref.dia,
               row_number() over (
                 partition by upper(trim(m.mvfu_matricula_folha))
                 order by m.mvfu_dat_inic_exerc desc, m.mvfu_cod_mov_func desc
               ) pos
          from sarh.rh_movimentacao_funcional m cross join referencia ref
         where upper(trim(m.mvfu_matricula_folha)) in (${lista.join(",")})
           and m.mvfu_sitf_cod_sit_func_conf in (1,4,5,6,8,9,10)
           and substr(m.mvfu_hifc_categ_func_conf,1,2) in ('FC','CJ')
           and m.mvfu_dat_inic_exerc < ref.dia + 1
           and (m.mvfu_dat_fim_exerc is null or m.mvfu_dat_fim_exerc >= ref.dia)
           and (m.mvfu_dat_fim_mov is null or m.mvfu_dat_fim_mov >= ref.dia)
      ), tabela as (
        select g.codgrati, g.valor_fc, g.valor_fc_70,
               row_number() over (partition by g.codgrati order by g.dat_grati desc) pos
          from spddba01.admfpt02 g cross join referencia ref
         where g.dat_grati < ref.dia + 1
      )
      select f.mat as "matricula", f.categoria as "categoria",
             to_char(f.dia,'DD/MM/YYYY') as "referencia",
             t.valor_fc as "integral", t.valor_fc_70 as "opcao",
             r.cod_rubrica as "codigo"
        from titulares f
        left join tabela t on t.codgrati = f.gratificacao and t.pos = 1
        left join spddba01.sfpv_rubricas_contracheque r
          on upper(r.codiserv) = f.mat and r.chave_folha >= f.mes
         and r.chave_folha < add_months(f.mes,1)
         and r.sequdepe = 0 and r.sequpa = 0 and r.tip_rubrica = 'R'
         and r.cod_rubrica between 111111 and 111130
       where f.pos = 1
    `, binds);
  } finally {
    await connection.close();
  }
}

export async function listarCompetenciasContrachequeSarh(params: {
  matricula: string;
  orgaoId?: string | null;
}): Promise<ContrachequeCompetencia[]> {
  const { connection } = await conectar(params.orgaoId);

  try {
    const rows = await executar<OracleRow>(
      connection,
      `
      select trunc(c.chave_folha, 'MM') as "chaveFolha",
             max(c.descricao) keep (dense_rank first order by c.chave_folha desc) as "descricao"
      from spddba01.sfpt_contracheque c
      where upper(c.codiserv) = upper(:matricula)
      group by trunc(c.chave_folha, 'MM')
      order by trunc(c.chave_folha, 'MM') desc
      fetch first 36 rows only
      `,
      { matricula: params.matricula },
    );

    return rows
      .map((row) => {
        const data = toDateOrNull(row.chaveFolha);

        if (!data) return null;

        return {
          competencia: `${data.getUTCFullYear()}-${String(
            data.getUTCMonth() + 1,
          ).padStart(2, "0")}`,
          data,
          descricao: toStringOrNull(row.descricao) ?? "",
        };
      })
      .filter((item): item is ContrachequeCompetencia => Boolean(item));
  } finally {
    await connection.close();
  }
}

export async function listarDocumentosContrachequeSarh(params: {
  matricula: string;
  competencia: string;
  orgaoId?: string | null;
}): Promise<ContrachequeDocumento[]> {
  const competencia = normalizarCompetenciaContracheque(params.competencia);
  const { connection } = await conectar(params.orgaoId);

  try {
    const rows = await executar<OracleRow>(
      connection,
      `
      select c.chave_folha as "chaveFolha",
             c.sequdepe as "sequdepe",
             c.sequpa as "sequpa",
             c.descricao as "descricao"
      from spddba01.sfpt_contracheque c
      where upper(c.codiserv) = upper(:matricula)
        and c.chave_folha >= to_date(:competencia, 'YYYY-MM')
        and c.chave_folha < add_months(to_date(:competencia, 'YYYY-MM'), 1)
      order by c.chave_folha, c.sequdepe, c.sequpa
      `,
      { matricula: params.matricula, competencia },
    );

    return rows
      .map((row) => {
        const chaveFolha = toDateOrNull(row.chaveFolha);

        if (!chaveFolha) return null;

        const sequdepe = toNumber(row.sequdepe);
        const sequpa = toNumber(row.sequpa);

        return {
          id: montarIdDocumentoContracheque(chaveFolha, sequdepe, sequpa),
          competencia,
          chaveFolha,
          sequdepe,
          sequpa,
          descricao: toStringOrNull(row.descricao) ?? "",
        };
      })
      .filter((item): item is ContrachequeDocumento => Boolean(item));
  } finally {
    await connection.close();
  }
}

export async function buscarContrachequeSarh(params: {
  matricula: string;
  competencia: string;
  documentoId?: string | null;
  orgaoId?: string | null;
}): Promise<ContrachequeDados | null> {
  const competencia = normalizarCompetenciaContracheque(params.competencia);
  const chaveFolha = competenciaParaDataFolha(competencia);
  const documento = lerIdDocumentoContracheque(params.documentoId);
  if (params.documentoId && (!documento || documento.data.slice(0, 7) !== competencia)) return null;
  const { connection } = await conectar(params.orgaoId);
  const filtroDocumentoCabecalho = documento
    ? `and c.chave_folha = to_date(:documentoData, 'YYYY-MM-DD')
        and c.sequdepe = :sequdepe
        and c.sequpa = :sequpa`
    : `and c.chave_folha >= to_date(:competencia, 'YYYY-MM')
        and c.chave_folha < add_months(to_date(:competencia, 'YYYY-MM'), 1)`;
  const bindsDocumento: Record<string, string | number> = documento
    ? {
        documentoData: documento.data,
        sequdepe: documento.sequdepe,
        sequpa: documento.sequpa,
      }
    : {};
  const bindsCabecalho: Record<string, string | number> = {
    matricula: params.matricula,
    ...(documento ? bindsDocumento : { competencia }),
  };

  try {
    const [cabecalho] = await executar<OracleRow>(
      connection,
      `
      select c.chave_folha as "chaveFolha",
             c.descricao as "descricao",
             c.codiserv as "codiserv",
             c.nomeserv as "nome",
             c.sequdepe as "sequdepe",
             c.sequpa as "sequpa",
             c.cpf as "cpf",
             c.cargo as "cargo",
             c.funcao as "funcao",
             c.lotacao as "lotacao",
             c.orgao as "orgao",
             c.exercicio as "exercicio",
             c.referencia as "referencia",
             c.anuenio as "anuenio",
             c.sf as "dependentesSalarioFamilia",
             c.ir as "dependentesIr",
             c.banco as "banco",
             c.agencia as "agencia",
             c.conta as "conta",
             c.tipo_servidor as "tipoServidor"
      from spddba01.sfpt_contracheque c
      where upper(c.codiserv) = upper(:matricula)
        ${filtroDocumentoCabecalho}
      order by c.chave_folha, c.sequdepe, c.sequpa
      fetch first 1 rows only
      `,
      bindsCabecalho,
    );

    if (!cabecalho) {
      return null;
    }

    const chaveFolhaSelecionada =
      toDateOrNull(cabecalho.chaveFolha) ?? chaveFolha;
    const documentoSelecionado = {
      id: montarIdDocumentoContracheque(
        chaveFolhaSelecionada,
        toNumber(cabecalho.sequdepe),
        toNumber(cabecalho.sequpa),
      ),
      competencia,
      chaveFolha: chaveFolhaSelecionada,
      sequdepe: toNumber(cabecalho.sequdepe),
      sequpa: toNumber(cabecalho.sequpa),
      descricao: toStringOrNull(cabecalho.descricao) ?? "",
    };

    const rubricasRows = await executar<OracleRow>(
      connection,
      `
      select r.cod_rubrica as "codigo",
             r.sequencial as "sequencial",
             r.tip_rubrica as "tipo",
             r.des_rubrica as "descricao",
             r.prazo as "prazo",
             r.valor_rubrica as "valor"
      from spddba01.sfpv_rubricas_contracheque r
      where upper(r.codiserv) = upper(:matricula)
        and r.chave_folha = to_date(:documentoData, 'YYYY-MM-DD')
        and r.sequdepe = :sequdepe
        and (:sequpa = 0 or r.sequpa = :sequpa)
        and r.tip_rubrica in ('R', 'D')
      order by
        case when r.sequpa = :sequpa then 0 else 1 end,
        r.sequpa,
        r.ordem,
        r.tip_rubrica,
        r.cod_rubrica,
        r.sequencial
      `,
      {
        matricula: params.matricula,
        documentoData: documentoSelecionado.id.slice(0, 10),
        sequdepe: documentoSelecionado.sequdepe,
        sequpa: documentoSelecionado.sequpa,
      },
    );
    const margemRows = await executar<OracleRow>(
      connection,
      `
      select m.margem_consignavel as "margemConsignavel"
      from spddba01.sfpt_margem_consignavel m
      where upper(m.codiserv) = upper(:matricula)
        and m.chave_folha = to_date(:documentoData, 'YYYY-MM-DD')
      fetch first 1 rows only
      `,
      {
        matricula: params.matricula,
        documentoData: documentoSelecionado.id.slice(0, 10),
      },
    );
    const rubricas = rubricasRows
      .map((row): ContrachequeRubrica => ({
        codigo: toNumber(row.codigo),
        sequencial: toNumber(row.sequencial),
        tipo: toStringOrNull(row.tipo) ?? "",
        descricao: toStringOrNull(row.descricao) ?? "",
        prazo: toStringOrNull(row.prazo),
        valor: toNumber(row.valor),
        anoReferencia: null,
        mesReferencia: null,
      }))
      .filter(
        (rubrica) =>
          rubrica.codigo !== 0 ||
          rubrica.descricao.trim() ||
          rubrica.valor !== 0,
      );

    return {
      competencia,
      documento: documentoSelecionado,
      fonte: "SARH",
      consultadoEm: new Date(),
      cabecalho: {
        chaveFolha: chaveFolhaSelecionada,
        descricao: toStringOrNull(cabecalho.descricao) ?? "",
        codiserv: toStringOrNull(cabecalho.codiserv) ?? params.matricula,
        nome: toStringOrNull(cabecalho.nome) ?? "",
        cpf: toStringOrNull(cabecalho.cpf),
        cargo: toStringOrNull(cabecalho.cargo),
        funcao: toStringOrNull(cabecalho.funcao),
        lotacao: toStringOrNull(cabecalho.lotacao),
        orgao: toStringOrNull(cabecalho.orgao),
        exercicio: toDateOrNull(cabecalho.exercicio),
        referencia: toStringOrNull(cabecalho.referencia),
        anuenio: toNumberOrNull(cabecalho.anuenio),
        dependentesSalarioFamilia: toNumberOrNull(
          cabecalho.dependentesSalarioFamilia,
        ),
        dependentesIr: toNumberOrNull(cabecalho.dependentesIr),
        banco: toNumberOrNull(cabecalho.banco),
        agencia: toStringOrNull(cabecalho.agencia),
        conta: toStringOrNull(cabecalho.conta),
        tipoServidor: toStringOrNull(cabecalho.tipoServidor),
      },
      margemConsignavel: toNumberOrNull(margemRows[0]?.margemConsignavel),
      rubricas,
      totais: calcularTotais(rubricas),
    };
  } finally {
    await connection.close();
  }
}

/** Twelve calendar months ending in the selected month. One connection and two
 * bounded, person-scoped reads; never query one payslip per history row. */
export async function listarHistoricoContrachequeSarh(params: {
  matricula: string; competencia: string; orgaoId?: string | null;
}): Promise<ContrachequeHistorico[]> {
  const competencia = normalizarCompetenciaContracheque(params.competencia);
  const { connection } = await conectar(params.orgaoId);
  const binds = { matricula: params.matricula, competencia };
  try {
    const documentos = await executar<OracleRow>(connection, `
      select c.chave_folha as "chaveFolha", c.sequdepe as "sequdepe",
             c.sequpa as "sequpa", c.descricao as "descricao"
      from spddba01.sfpt_contracheque c
      where upper(c.codiserv) = upper(:matricula)
        and c.chave_folha >= add_months(to_date(:competencia, 'YYYY-MM'), -11)
        and c.chave_folha < add_months(to_date(:competencia, 'YYYY-MM'), 1)
      order by c.chave_folha desc, c.sequdepe desc, c.sequpa desc
    `, binds);
    if (!documentos.length) return [];
    const rows = await executar<OracleRow>(connection, `
      select r.chave_folha as "chaveFolha", r.sequdepe as "sequdepe", r.sequpa as "sequpa",
             r.cod_rubrica as "codigo", r.sequencial as "sequencial", r.tip_rubrica as "tipo",
             r.des_rubrica as "descricao", r.valor_rubrica as "valor"
      from spddba01.sfpv_rubricas_contracheque r
      where upper(r.codiserv) = upper(:matricula)
        and r.chave_folha >= add_months(to_date(:competencia, 'YYYY-MM'), -11)
        and r.chave_folha < add_months(to_date(:competencia, 'YYYY-MM'), 1)
        and r.tip_rubrica in ('R', 'D')
      order by r.chave_folha, r.sequdepe,
        case when r.sequpa = 0 then 0 else 1 end,
        r.sequpa, r.ordem, r.tip_rubrica, r.cod_rubrica, r.sequencial
    `, binds);
    return documentos.flatMap(row => {
      const data = toDateOrNull(row.chaveFolha);
      if (!data) return [];
      const sequdepe = toNumber(row.sequdepe), sequpa = toNumber(row.sequpa);
      const dataId = montarIdDocumentoContracheque(data, sequdepe, sequpa).slice(0, 10);
      const rubricas: ContrachequeRubrica[] = rows.filter(r => {
        const date = toDateOrNull(r.chaveFolha);
        return date && montarIdDocumentoContracheque(date, 0, 0).slice(0, 10) === dataId &&
          toNumber(r.sequdepe) === sequdepe && (sequpa === 0 || toNumber(r.sequpa) === sequpa);
      }).map(r => ({ codigo: toNumber(r.codigo), sequencial: toNumber(r.sequencial), tipo: toStringOrNull(r.tipo) ?? "",
        descricao: toStringOrNull(r.descricao) ?? "", valor: toNumber(r.valor), prazo: null, anoReferencia: null, mesReferencia: null }));
      return [{ id: montarIdDocumentoContracheque(data, sequdepe, sequpa), competencia: dataId.slice(0, 7),
        chaveFolha: data, sequdepe, sequpa, descricao: toStringOrNull(row.descricao) ?? "Contracheque",
        totais: rubricas.length ? calcularTotais(rubricas) : null }];
    });
  } finally { await connection.close(); }
}
