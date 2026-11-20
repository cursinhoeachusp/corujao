import { pool } from '../../../config/db.js';
import type {
  RespostaResumidaFrequencia,
  RespostaDetalhadaFrequencia,
  StatusMatricula,
  ItemCalendarioFrequencia,
} from './frequencias.types.js';

const FREQUENCIA_MINIMA = 75;
const FALTAS_CONSECUTIVAS_ATENCAO = 4;
const FUSO_HORARIO = "America/Sao_Paulo";

// regras de quais dias contam para o aluno. Usadas pelas duas visoes (resumida e detalhada), para que
// o calendario sempre bata com os totais. $1 = RA.
// Mesmas regras do LISTAR_ALUNOS em alunos.repository.ts: se mudar uma, devemos mudar tbm a outra.
//   - so a matricula mais recente (evadida ou nao)
//   - dia letivo normal ou de nivelamento, o nivelamento so vale para o semestre/ano do ingresso
//   - do ingresso (ou da troca de turno) ate a evasao ou ontem, hoje so aparece se ja tem presenca
//   - dias de outro turno so aparecem se o aluno tem presenca neles (troca de turno)

const CTES_DIAS_DA_MATRICULA = `
    hoje AS (
      SELECT (now() AT TIME ZONE '${FUSO_HORARIO}')::date AS d
    ),
    matricula_atual AS (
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
      FROM atenadados.matriculas m
      JOIN atenadados.alunos a ON a.id = m.id_aluno
      WHERE a.ra = $1
      ORDER BY m.data_ingresso DESC NULLS LAST
      LIMIT 1
    ),
    dias AS (
      SELECT d.data,
             COALESCE(p.status, 'falta') AS status_presenca,
             COALESCE(p.status IN ('presente', 'justificado'), false) AS compareceu
      FROM matricula_atual m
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
    )
`;

const BUSCAR_RESUMO = `
  WITH ${CTES_DIAS_DA_MATRICULA},
  ordenados AS (
    SELECT data, compareceu, status_presenca,
           row_number() OVER (ORDER BY data DESC) AS posicao
    FROM dias
  ),
  metricas AS (
    SELECT
      count(*)::int AS total_esperados,
      count(*) FILTER (WHERE compareceu)::int AS dias_garantidos,
      count(*) FILTER (WHERE NOT compareceu)::int AS total_faltas,
      count(*) FILTER (WHERE status_presenca = 'justificado')::int AS total_justificadas,
      COALESCE(min(posicao) FILTER (WHERE compareceu) - 1, count(*))::int AS faltas_consecutivas
    FROM ordenados
  )
  SELECT
    m.data_evasao IS NOT NULL AS evadido,
    COALESCE(x.total_esperados, 0) AS total_esperados,
    COALESCE(x.dias_garantidos, 0) AS dias_garantidos,
    COALESCE(x.total_faltas, 0) AS total_faltas,
    COALESCE(x.total_justificadas, 0) AS total_justificadas,
    COALESCE(x.faltas_consecutivas, 0) AS faltas_consecutivas
  FROM matricula_atual m
  LEFT JOIN metricas x ON true
`;

// $2 = ano (ou null para todos), $3 = meses (array vazio para todos)
const BUSCAR_CALENDARIO = `
  WITH ${CTES_DIAS_DA_MATRICULA}
  SELECT data::text AS data, status_presenca
  FROM dias
  WHERE ($2::int IS NULL OR EXTRACT(YEAR FROM data) = $2::int)
    AND (cardinality($3::int[]) = 0 OR EXTRACT(MONTH FROM data) = ANY($3::int[]))
  ORDER BY data ASC
`;

const BUSCAR_ALUNO_POR_RA = `SELECT id FROM atenadados.alunos WHERE ra = $1`;

function calcularStatusMatricula(
  evadido: boolean,
  frequenciaExata: number,
  faltasConsecutivas: number
): StatusMatricula {
  if (evadido) return "Evadido";
  if (frequenciaExata < FREQUENCIA_MINIMA) return "Risco de evasão";
  if (faltasConsecutivas >= FALTAS_CONSECUTIVAS_ATENCAO) return "Atenção";
  return "Regular";
}

// busca a frequencia resumida do aluno pelo RA
export async function buscarFrequenciaResumidaRepo(ra: string): Promise<RespostaResumidaFrequencia | null> {
  const { rows } = await pool.query(BUSCAR_RESUMO, [ra]);

  // se nao encontrar nenhuma matricula/aluno, retorna null para o Router disparar o erro 404
  if (rows.length === 0) return null;

  const linha = rows[0]!;
  const totalDiasEsperados = linha.total_esperados;
  const diasGarantidos = linha.dias_garantidos;
  const frequenciaExata = totalDiasEsperados === 0 ? 100 : (100 * diasGarantidos) / totalDiasEsperados;

  return {
    ra,
    // inteiro, igual ao GET /api/alunos (o status usa o valor exato, sem arredondar)
    frequencia: Math.round(frequenciaExata),
    totalFaltas: linha.total_faltas,
    diasGarantidos,
    totalDiasEsperados,
    totalFaltasJustificadas: linha.total_justificadas,
    faltasConsecutivas: linha.faltas_consecutivas,
    statusMatricula: calcularStatusMatricula(linha.evadido, frequenciaExata, linha.faltas_consecutivas),
  };
}

// busca a frequencia detalhada do aluno (meses vazio/ausente = todos, ano ausente = todos)
export async function buscarFrequenciaDetalhadaRepo(
  ra: string,
  meses?: number[],
  ano?: number
): Promise<RespostaDetalhadaFrequencia | null> {
  const aluno = await pool.query(BUSCAR_ALUNO_POR_RA, [ra]);
  if (aluno.rows.length === 0) return null;

  const { rows } = await pool.query(BUSCAR_CALENDARIO, [ra, ano ?? null, meses ?? []]);

  const calendario: ItemCalendarioFrequencia[] = rows.map((row: any) => ({
    data: row.data,
    statusPresenca:
      row.status_presenca === 'presente' ? 'Presente'
      : row.status_presenca === 'justificado' ? 'Justificado'
      : 'Falta',
  }));

  return { ra, calendario };
}