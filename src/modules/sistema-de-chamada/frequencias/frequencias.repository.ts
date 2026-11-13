import { pool } from '../../../config/db.js';
import type { 
  RespostaResumidaFrequencia, 
  RespostaDetalhadaFrequencia, 
  StatusMatricula, 
  ItemCalendarioFrequencia 
} from './frequencias.types.js';

const FREQUENCIA_MINIMA = 75;
const FALTAS_CONSECUTIVAS_ATENCAO = 4;
const FUSO_HORARIO = "America/Sao_Paulo";

// Helper para calcular o status da matrícula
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

// 1. Busca a frequência resumida do aluno pelo RA
export async function buscarFrequenciaResumidaRepo(ra: string): Promise<RespostaResumidaFrequencia | null> {
  const query = `
    WITH hoje AS (
      SELECT (now() AT TIME ZONE '${FUSO_HORARIO}')::date AS d
    ),
    aluno_info AS (
      SELECT id FROM atenadados.alunos WHERE ra = $1
    ),
    matricula_atual AS (
      SELECT m.*
      FROM atenadados.matriculas m
      JOIN aluno_info a ON a.id = m.id_aluno
      ORDER BY m.data_ingresso DESC NULLS LAST
      LIMIT 1
    ),
    matricula_valida AS (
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
      FROM matricula_atual m
    ),
    dias AS (
      SELECT m.id AS id_matricula, d.data, 
             COALESCE(p.status, 'falta') AS status_presenca,
             COALESCE(p.status IN ('presente', 'justificado'), false) AS compareceu
      FROM matricula_valida m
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
      SELECT data, compareceu, status_presenca,
             row_number() OVER (ORDER BY data DESC) AS posicao
      FROM dias
    ),
    metricas AS (
      SELECT 
        count(*)::int AS total_esperados,
        count(*) FILTER (WHERE compareceu)::int AS dias_garantidos,
        count(*) FILTER (WHERE NOT compareceu AND status_presenca = 'falta')::int AS total_faltas,
        count(*) FILTER (WHERE NOT compareceu AND status_presenca = 'justificado')::int AS total_justificadas,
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
    FROM matricula_valida m
    LEFT JOIN metricas x ON true
  `;

  const { rows } = await pool.query(query, [ra]);
  
  // Se não encontrar nenhuma matrícula/aluno, retorna null para o Router disparar o erro 404
  if (rows.length === 0) return null;

  const linha = rows[0]!;
  const totalDiasEsperados = linha.total_esperados;
  const diasGarantidos = linha.dias_garantidos;
  const frequenciaExata = totalDiasEsperados === 0 ? 100 : (100 * diasGarantidos) / totalDiasEsperados;

  const statusMatricula = calcularStatusMatricula(
    linha.evadido,
    frequenciaExata,
    linha.faltas_consecutivas
  );

  return {
    ra,
    frequencia: Math.round(frequenciaExata * 100) / 100,
    totalFaltas: linha.total_faltas,
    diasGarantidos,
    totalDiasEsperados,
    totalFaltasJustificadas: linha.total_justificadas,
    faltasConsecutivas: linha.faltas_consecutivas,
    statusMatricula,
  };
}

// 2. Busca a frequência detalhada do aluno
export async function buscarFrequenciaDetalhadaRepo(
  ra: string,
  meses?: number[],
  ano?: number
): Promise<RespostaDetalhadaFrequencia | null> {
  // Verifica se o aluno existe primeiro
  const alunoCheck = await pool.query(`SELECT id FROM atenadados.alunos WHERE ra = $1`, [ra]);
  if (alunoCheck.rows.length === 0) return null;

  let query = `
    WITH matricula_atual AS (
      SELECT m.id, m.turno, m.data_ingresso
      FROM atenadados.matriculas m
      JOIN atenadados.alunos a ON a.id = m.id_aluno
      WHERE a.ra = $1
      ORDER BY m.data_ingresso DESC NULLS LAST
      LIMIT 1
    ),
    dias_filtrados AS (
      SELECT d.data::text AS data,
             p.status AS status_presenca_banco
      FROM matricula_atual m
      JOIN atenadados.dias_letivos d ON lower(d.turno) = lower(m.turno)
      LEFT JOIN atenadados.presencas p ON p.id_dia_letivo = d.id AND p.id_matricula = m.id
      WHERE lower(d.status) IN ('normal', 'nivelamento')
  `;

  const params: any[] = [ra];

  if (ano) {
    params.push(ano);
    query += ` AND EXTRACT(YEAR FROM d.data) = $${params.length}`;
  }

  if (meses && meses.length > 0) {
    params.push(meses);
    query += ` AND EXTRACT(MONTH FROM d.data) = ANY($${params.length}::int[])`;
  }

  query += `
      ORDER BY d.data ASC
    )
    SELECT data, status_presenca_banco FROM dias_filtrados
  `;

  const { rows } = await pool.query(query, params);

  const calendario: ItemCalendarioFrequencia[] = rows.map((row: any) => {
    let statusPresenca: 'Presente' | 'Justificado' | 'Falta' = 'Falta';
    if (row.status_presenca_banco === 'presente') statusPresenca = 'Presente';
    else if (row.status_presenca_banco === 'justificado') statusPresenca = 'Justificado';

    return {
      data: row.data,
      statusPresenca,
    };
  });

  return {
    ra,
    calendario,
  };
}