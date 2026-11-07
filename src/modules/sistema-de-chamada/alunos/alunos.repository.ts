import { pool } from "../../../config/db.js";
import { nivelamentoValeParaIngresso } from "../dias-letivos/dias-letivos.regras.js";
import type {
  IAlunoResponse,
  IAtualizarHistoricoBody,
  ICriarAlunoBody,
  ResultadoAtualizacaoAluno,
  ResultadoCriacaoAluno,
  ResultadoHistoricoAluno,
  ResultadoReativacao,
  StatusAluno,
  StatusAlunoQuery,
  Turno,
} from "./alunos.types.js";

// Regras que o repository aplica
//
// MATRICULA ATUAL
// - O aluno eh identificado pelo RA. A "matricula atual" eh a mais recente (maior data_ingresso).
//   Aluno reentrante mantem o RA e ganha uma nova matricula.
// - Matricula com data_conclusao nao aparece na listagem (nao eh ativa nem evadida).
//
// FREQUENCIA, FALTAS E STATUS (o banco nao guarda isso: eh calculado)
// (regras conforme o levantamento de requisitos do projeto)
// - Contam os dias letivos com status normal/nivelamento, no turno da matricula, desde o
//   ingresso ate ontem (ou ate a data de evasao). O dia de hoje so entra se o aluno ja tem
//   presenca registrada nele (a aula de hoje ainda pode nao ter acontecido).
// - Dia de nivelamento so conta para o aluno que entrou no mesmo semestre da semana de
//   nivelamento (a de inicio de ano vale para quem entra no 1o semestre; a de meio de ano,
//   para quem entra no 2o). Para os demais eh dia nao letivo. Semestre: meses 1-6 = 1o, 7-12 = 2o.
// - Dia cancelado ou feriado nao entra na conta (equivale a "falta justificada para todos").
// - Presenca com status 'presente' ou 'justificado' conta como comparecimento.
//   Dia sem registro de presenca, ou com status 'falta', conta como falta.
// - Troca de turno: o banco nao guarda a data da troca, entao ela eh inferida. Os dias do turno
//   atual so contam a partir do dia seguinte a ultima presenca em um dia de outro turno, e as
//   presencas em dias do turno antigo continuam contando. Assim a troca nao vira "faltas".
//   (limite: quem trocou de turno sem nenhuma presenca anterior tem os dias do turno novo
//   contados desde o ingresso.)
// - faltasNaSemana: faltas desde a segunda-feira da semana atual.
// - faltasConsecutivas: faltas seguidas, contadas do dia letivo mais recente para tras.
// - frequencia: percentual inteiro. Sem nenhum dia letivo ainda = 100.
// - status (um so por aluno, nesta ordem de prioridade):
//     Evadido          matricula com data_evasao. Eh decisao do pedagogico (o levantamento fala em
//                      "abaixo de 30% ou 35%", mas diz que o criterio final eh o PED), entao nao eh
//                      calculado automaticamente.
//     Risco de evasao  frequencia abaixo de 75%
//     Atencao          mais de 3 faltas consecutivas nao justificadas (4 ou mais)
//     Regular          frequencia de 75% ou mais
//   Se o aluno se enquadra em Risco e em Atencao ao mesmo tempo, vale Risco de evasao
//   (o levantamento nao define esse caso).

const FREQUENCIA_MINIMA = 75; // abaixo disso = Risco de evasao
const FALTAS_CONSECUTIVAS_ATENCAO = 4; // a partir de (mais de 3) = Atencao

// conversao do status de presenca da API para o valor gravado no banco
// quais contam como comparecimento (presente e justificado) eh definido na query de listagem
const STATUS_PRESENCA_PARA_BANCO = {
  Presente: "presente",
  Justificado: "justificado",
  Falta: "falta",
} as const;

const FUSO_HORARIO = "America/Sao_Paulo";

// queries

// $1 = true para listar so evadidos, false para listar so ativos
const LISTAR_ALUNOS = `
  WITH hoje AS (
    SELECT (now() AT TIME ZONE '${FUSO_HORARIO}')::date AS d
  ),
  matriculas_atuais AS (
    SELECT DISTINCT ON (m.id_aluno) m.*
    FROM atenadados.matriculas m
    WHERE m.id_aluno IS NOT NULL
    ORDER BY m.id_aluno, m.data_ingresso DESC NULLS LAST
  ),
  matriculas_listadas AS (
    SELECT m.*,
           COALESCE(m.data_ingresso, m.criado_em::date) AS ingresso,
           GREATEST(
             COALESCE(m.data_ingresso, m.criado_em::date),
             COALESCE(
               (SELECT max(d2.data) + 1
                FROM atenadados.presencas p2
                JOIN atenadados.dias_letivos d2 ON d2.id = p2.id_dia_letivo
                WHERE p2.id_matricula = m.id AND lower(d2.turno) <> lower(m.turno)),
               DATE '0001-01-01')
           ) AS inicio_turno
    FROM matriculas_atuais m
    WHERE m.data_conclusao IS NULL
      AND (m.data_evasao IS NOT NULL) = $1::boolean
  ),
  dias AS (
    SELECT m.id_aluno, d.data, COALESCE(p.status IN ('presente', 'justificado'), false) AS compareceu
    FROM matriculas_listadas m
    CROSS JOIN hoje h
    JOIN atenadados.dias_letivos d
      ON lower(d.status) IN ('normal', 'nivelamento')
     AND d.data >= m.ingresso
     AND d.data <= COALESCE(m.data_evasao, h.d)
     AND (lower(d.status) <> 'nivelamento'
          OR (EXTRACT(YEAR FROM d.data) = EXTRACT(YEAR FROM m.ingresso)
              AND (EXTRACT(MONTH FROM d.data) > 6) = (EXTRACT(MONTH FROM m.ingresso) > 6)))
    LEFT JOIN atenadados.presencas p
      ON p.id_dia_letivo = d.id AND p.id_matricula = m.id
    WHERE (lower(d.turno) = lower(m.turno) AND d.data < h.d AND d.data >= m.inicio_turno)
       OR p.id IS NOT NULL
  ),
  ordenados AS (
    SELECT id_aluno, data, compareceu,
           row_number() OVER (PARTITION BY id_aluno ORDER BY data DESC) AS posicao
    FROM dias
  ),
  metricas AS (
    SELECT o.id_aluno,
           count(*)::int AS total,
           count(*) FILTER (WHERE o.compareceu)::int AS presentes,
           count(*) FILTER (WHERE NOT o.compareceu AND o.data >= date_trunc('week', h.d)::date)::int AS faltas_semana,
           COALESCE(min(o.posicao) FILTER (WHERE o.compareceu) - 1, count(*))::int AS faltas_consecutivas
    FROM ordenados o
    CROSS JOIN hoje h
    GROUP BY o.id_aluno
  )
  SELECT a.ra,
         COALESCE(u.nome, '') AS nome,
         m.data_evasao IS NOT NULL AS evadido,
         COALESCE(x.total, 0) AS total,
         COALESCE(x.presentes, 0) AS presentes,
         COALESCE(x.faltas_semana, 0) AS faltas_semana,
         COALESCE(x.faltas_consecutivas, 0) AS faltas_consecutivas
  FROM matriculas_listadas m
  JOIN atenadados.alunos a ON a.id = m.id_aluno
  LEFT JOIN atenadados.usuarios u ON u.id = a.id_usuario
  LEFT JOIN metricas x ON x.id_aluno = m.id_aluno
  WHERE a.ra IS NOT NULL
`;

const BUSCAR_ALUNO_POR_RA = `
  SELECT id FROM atenadados.alunos WHERE ra = $1
`;

// FOR UPDATE tranca a linha do aluno ate o fim da transacao. Usado em criar matricula de reentrante
// e em reativar: requisicoes simultaneas para o mesmo aluno passam uma de cada vez, e a segunda ja
// enxerga a matricula criada pela primeira (sem isso, daria para criar duas matriculas ativas)
const BUSCAR_ALUNO_POR_RA_TRAVANDO = `
  SELECT id FROM atenadados.alunos WHERE ra = $1 FOR UPDATE
`;

// matricula mais recente do aluno, qualquer que seja o estado
const BUSCAR_MATRICULA_ATUAL = `
  SELECT id, turno, data_evasao, data_conclusao, data_ingresso::text AS data_ingresso
  FROM atenadados.matriculas
  WHERE id_aluno = $1
  ORDER BY data_ingresso DESC NULLS LAST
  LIMIT 1
`;

const INSERIR_USUARIO = `
  INSERT INTO atenadados.usuarios (nome, email)
  VALUES ($1, $2)
  RETURNING id, nupe::text AS nupe
`;

const INSERIR_PERFIL_ALUNO = `
  INSERT INTO atenadados.perfis (id_usuario, perfil) VALUES ($1, 'aluno')
`;

const INSERIR_ALUNO = `
  INSERT INTO atenadados.alunos (id_usuario, identidade, ra)
  VALUES ($1, $2, $3)
  RETURNING id
`;

const INSERIR_MATRICULA = `
  INSERT INTO atenadados.matriculas (id_aluno, turno, data_ingresso)
  VALUES ($1, $2, $3)
`;

const BUSCAR_NUPE_DO_ALUNO = `
  SELECT u.nupe::text AS nupe
  FROM atenadados.alunos a
  JOIN atenadados.usuarios u ON u.id = a.id_usuario
  WHERE a.id = $1
`;

const ATUALIZAR_TURNO = `
  UPDATE atenadados.matriculas SET turno = $2 WHERE id = $1
`;

// dias letivos de um mes no turno da matricula
const BUSCAR_DIAS_DO_MES = `
  SELECT id, EXTRACT(DAY FROM data)::int AS dia, lower(status) AS status
  FROM atenadados.dias_letivos
  WHERE lower(turno) = lower($1)
    AND data >= make_date($2::int, $3::int, 1)
    AND data < make_date($2::int, $3::int, 1) + interval '1 month'
`;

const GRAVAR_PRESENCAS = `
  INSERT INTO atenadados.presencas (id_matricula, id_dia_letivo, status)
  SELECT $1, dia, status FROM unnest($2::uuid[], $3::text[]) AS t(dia, status)
  ON CONFLICT (id_matricula, id_dia_letivo) DO UPDATE SET status = EXCLUDED.status
`;

const MARCAR_EVASAO = `
  UPDATE atenadados.matriculas
  SET data_evasao = (now() AT TIME ZONE '${FUSO_HORARIO}')::date
  WHERE id = $1 AND data_evasao IS NULL
`;

// reativar = nova matricula com ingresso hoje e o mesmo turno da anterior
const INSERIR_MATRICULA_REATIVADA = `
  INSERT INTO atenadados.matriculas (id_aluno, turno, data_ingresso)
  VALUES ($1, $2, (now() AT TIME ZONE '${FUSO_HORARIO}')::date)
`;

// helpers

// recebe a frequencia exata (nao arredondada)
function calcularStatus(
  evadido: boolean,
  frequenciaExata: number,
  faltasConsecutivas: number,
): StatusAluno {
  if (evadido) return "Evadido";
  if (frequenciaExata < FREQUENCIA_MINIMA) return "Risco de evasão";
  if (faltasConsecutivas >= FALTAS_CONSECUTIVAS_ATENCAO) return "Atenção";
  return "Regular";
}

const STATUS_QUERY_PARA_STATUS: Record<StatusAlunoQuery, StatusAluno> = {
  regular: "Regular",
  emAtencao: "Atenção",
  riscoEvasao: "Risco de evasão",
};

function constraintViolada(erro: unknown): string | undefined {
  const e = erro as { code?: string; constraint?: string } | null;
  return e?.code === "23505" ? e.constraint : undefined;
}

export interface FiltrosListagemAlunos {
  status?: StatusAlunoQuery | undefined;
  evadidos?: boolean | undefined;
  ordem?: "faltasSemanaDesc" | undefined;
}

// lista os alunos. por padrao so os ativos; evadidos: true lista so os evadidos
export async function listarAlunos(
  filtros: FiltrosListagemAlunos = {},
): Promise<IAlunoResponse[]> {
  const { rows } = await pool.query(LISTAR_ALUNOS, [filtros.evadidos === true]);

  let alunos: IAlunoResponse[] = rows.map((linha: any) => {
    const frequenciaExata =
      linha.total === 0 ? 100 : (100 * linha.presentes) / linha.total;
    return {
      ra: linha.ra,
      nome: linha.nome,
      frequencia: Math.round(frequenciaExata),
      status: calcularStatus(linha.evadido, frequenciaExata, linha.faltas_consecutivas),
      faltasConsecutivas: linha.faltas_consecutivas,
      faltasNaSemana: linha.faltas_semana,
    };
  });

  if (filtros.status) {
    const statusAlvo = STATUS_QUERY_PARA_STATUS[filtros.status];
    alunos = alunos.filter((a) => a.status === statusAlvo);
  }

  alunos.sort((a, b) =>
    filtros.ordem === "faltasSemanaDesc" && b.faltasNaSemana !== a.faltasNaSemana
      ? b.faltasNaSemana - a.faltasNaSemana
      : a.nome.localeCompare(b.nome, "pt-BR"),
  );

  return alunos;
}

// cria a matricula de um aluno.
// - RA novo: cria usuario (nome/email), perfil 'aluno', aluno (identidade/RA) e matricula.
// - RA existente (reentrante): reaproveita o aluno e so cria a nova matricula; nome, email
//   e identidade enviados sao ignorados. Nao permite se ja existe matricula ativa, nem data de
//   ingresso anterior a da matricula mais recente (DATA_INVALIDA).
export async function criarAluno(
  dados: Omit<ICriarAlunoBody, "userid">,
): Promise<ResultadoCriacaoAluno> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: existentes } = await client.query(BUSCAR_ALUNO_POR_RA_TRAVANDO, [dados.ra]);
    let idAluno: string;
    let nupe: string | undefined;

    if (existentes.length > 0) {
      idAluno = existentes[0].id;
      const { rows: atuais } = await client.query(BUSCAR_MATRICULA_ATUAL, [idAluno]);
      const atual = atuais[0];
      if (atual && atual.data_evasao === null && atual.data_conclusao === null) {
        await client.query("ROLLBACK");
        return { ok: false, erro: "MATRICULA_ATIVA_EXISTENTE" };
      }
      // a nova matricula precisa ser a mais recente; com ingresso anterior ao da ultima, ela
      // nao seria reconhecida como a matricula atual do aluno
      if (atual?.data_ingresso && dados.dataIngresso < atual.data_ingresso) {
        await client.query("ROLLBACK");
        return { ok: false, erro: "DATA_INVALIDA" };
      }
      const { rows: nupes } = await client.query(BUSCAR_NUPE_DO_ALUNO, [idAluno]);
      nupe = nupes[0]?.nupe;
    } else {
      const { rows: usuarios } = await client.query(INSERIR_USUARIO, [
        dados.nome,
        dados.email,
      ]);
      await client.query(INSERIR_PERFIL_ALUNO, [usuarios[0].id]);
      const { rows: alunos } = await client.query(INSERIR_ALUNO, [
        usuarios[0].id,
        dados.identidade,
        dados.ra,
      ]);
      idAluno = alunos[0].id;
      nupe = usuarios[0].nupe;
    }

    await client.query(INSERIR_MATRICULA, [idAluno, dados.turno, dados.dataIngresso]);
    await client.query("COMMIT");
    return { ok: true, nupe: Number(nupe) };
  } catch (erro) {
    await client.query("ROLLBACK").catch(() => {});

    switch (constraintViolada(erro)) {
      case "usuarios_email_key":
        return { ok: false, erro: "EMAIL_JA_CADASTRADO" };
      case "alunos_identidade_key":
        return { ok: false, erro: "IDENTIDADE_JA_CADASTRADA" };
      case "matriculas_aluno_data_ingresso_key":
      case "alunos_ra_key":
        return { ok: false, erro: "MATRICULA_REPETIDA" };
      default:
        throw erro;
    }
  } finally {
    client.release();
  }
}

// troca o turno da matricula ativa do aluno
export async function atualizarTurnoAluno(
  ra: string,
  novoTurno: Turno,
): Promise<ResultadoAtualizacaoAluno> {
  const { rows: alunos } = await pool.query(BUSCAR_ALUNO_POR_RA, [ra]);
  if (alunos.length === 0) return "ALUNO_NAO_ENCONTRADO";

  const { rows: atuais } = await pool.query(BUSCAR_MATRICULA_ATUAL, [alunos[0].id]);
  const atual = atuais[0];
  if (!atual || atual.data_evasao !== null || atual.data_conclusao !== null) {
    return "ALUNO_NAO_ENCONTRADO";
  }

  await pool.query(ATUALIZAR_TURNO, [atual.id, novoTurno]);
  return "ATUALIZADO";
}

// corrige as presencas de um mes da matricula atual (qualquer estado) do aluno.
// - cada dia do historico vira (ou atualiza) a presenca daquele dia letivo, no turno da matricula.
// - o dia precisa ser um dia letivo normal/nivelamento (nivelamento so do semestre de ingresso do
//   aluno). se algum nao for, nada eh gravado.
// - status 'Evadido' marca a matricula como evadida hoje. Os demais status sao calculados
//   pelo sistema (ver regras no topo) e portanto nao sao gravados.
export async function atualizarHistoricoAluno(
  ra: string,
  dados: IAtualizarHistoricoBody,
): Promise<ResultadoHistoricoAluno> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: alunos } = await client.query(BUSCAR_ALUNO_POR_RA, [ra]);
    const matriculas = alunos[0]
      ? (await client.query(BUSCAR_MATRICULA_ATUAL, [alunos[0].id])).rows
      : [];
    const matricula = matriculas[0];
    if (!matricula) {
      await client.query("ROLLBACK");
      return "ALUNO_NAO_ENCONTRADO";
    }

    const { rows: dias } = await client.query(BUSCAR_DIAS_DO_MES, [
      matricula.turno,
      dados.ano,
      dados.mes,
    ]);
    const diasPorNumero = new Map<number, { id: string; status: string }>(
      dias.map((d: any) => [d.dia, { id: d.id, status: d.status }]),
    );

    // se o mesmo dia vier repetido, vale o ultimo
    const porDia = new Map<number, string>();
    for (const item of dados.historico) porDia.set(item.dia, item.status);

    const idsDias: string[] = [];
    const statusDias: string[] = [];
    for (const [dia, status] of porDia) {
      const diaLetivo = diasPorNumero.get(dia);
      const dataDoDia = `${dados.ano}-${String(dados.mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      if (
        !diaLetivo ||
        !["normal", "nivelamento"].includes(diaLetivo.status) ||
        (diaLetivo.status === "nivelamento" &&
          !nivelamentoValeParaIngresso(dataDoDia, matricula.data_ingresso))
      ) {
        await client.query("ROLLBACK");
        return "DIA_NAO_LETIVO";
      }
      idsDias.push(diaLetivo.id);
      statusDias.push(STATUS_PRESENCA_PARA_BANCO[status as keyof typeof STATUS_PRESENCA_PARA_BANCO]);
    }

    await client.query(GRAVAR_PRESENCAS, [matricula.id, idsDias, statusDias]);
    if (dados.status === "Evadido") await client.query(MARCAR_EVASAO, [matricula.id]);

    await client.query("COMMIT");
    return "ATUALIZADO";
  } catch (erro) {
    await client.query("ROLLBACK").catch(() => {});
    throw erro;
  } finally {
    client.release();
  }
}

// reativa um aluno evadido: cria uma nova matricula (ingresso hoje, mesmo turno da anterior).
// a matricula antiga fica como estava, preservando o historico, e a frequencia recomeca do zero.
// em transacao, com a linha do aluno travada: reativar duas vezes (ou junto com uma reentrada pelo
// POST) nunca deixa duas matriculas ativas.
export async function reativarMatricula(ra: string): Promise<ResultadoReativacao> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: alunos } = await client.query(BUSCAR_ALUNO_POR_RA_TRAVANDO, [ra]);
    if (alunos.length === 0) {
      await client.query("ROLLBACK");
      return "ALUNO_NAO_ENCONTRADO";
    }

    const { rows: atuais } = await client.query(BUSCAR_MATRICULA_ATUAL, [alunos[0].id]);
    const atual = atuais[0];
    if (!atual) {
      await client.query("ROLLBACK");
      return "ALUNO_NAO_ENCONTRADO";
    }
    if (atual.data_evasao === null) {
      await client.query("ROLLBACK");
      return "MATRICULA_NAO_EVADIDA";
    }

    await client.query(INSERIR_MATRICULA_REATIVADA, [alunos[0].id, atual.turno]);
    await client.query("COMMIT");
    return "REATIVADA";
  } catch (erro) {
    await client.query("ROLLBACK").catch(() => {});

    if (constraintViolada(erro) === "matriculas_aluno_data_ingresso_key") {
      return "MATRICULA_REPETIDA";
    }
    throw erro;
  } finally {
    client.release();
  }
}