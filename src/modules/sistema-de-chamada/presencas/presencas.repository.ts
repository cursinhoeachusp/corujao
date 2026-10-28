import type { IdentificadorAluno, ResultadoRegistroPresenca } from './presencas.types';

import db = require('../../../config/db');
const { pool } = db;

// regras que o repository aplica
//
// - so registra presenca de aluno com matricula ATIVA (sem data de evasao nem de conclusao).
// - se o aluno tem varias matriculas (eh reentrante), vale a mais recente.
// - precisa existir um dia letivo de hoje, no turno da matricula, com status normal ou nivelamento.
//   dia feriado/cancelado, ou sem dia letivo cadastrado, nao aceita presenca.
// - uma presenca por matricula por dia letivo

// status de dia letivo que aceitam presenca 
const STATUS_DIA_QUE_ACEITA_PRESENCA = ['normal', 'nivelamento'];

// normaliza nome para comparar: ignora maiusculas, acentos e espacos repetidos
const COM_ACENTO = 'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ';
const SEM_ACENTO = 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn';
const normalizar = (expressao: string): string =>
  `lower(regexp_replace(translate(btrim(${expressao}), '${COM_ACENTO}', '${SEM_ACENTO}'), '\\s+', ' ', 'g'))`;

// queries

// uma linha por aluno, com a matricula ativa mais recente
const BUSCAR_POR_RA = `
  SELECT DISTINCT ON (a.id) a.id AS id_aluno, m.id AS id_matricula, m.turno
  FROM atenadados.alunos a
  JOIN atenadados.matriculas m ON m.id_aluno = a.id
  WHERE a.ra = $1
    AND m.data_evasao IS NULL
    AND m.data_conclusao IS NULL
  ORDER BY a.id, m.data_ingresso DESC
`;

const BUSCAR_POR_NOME = `
  SELECT DISTINCT ON (a.id) a.id AS id_aluno, m.id AS id_matricula, m.turno
  FROM atenadados.alunos a
  JOIN atenadados.usuarios u ON u.id = a.id_usuario
  JOIN atenadados.matriculas m ON m.id_aluno = a.id
  WHERE ${normalizar('u.nome')} = ${normalizar('$1')}
    AND m.data_evasao IS NULL
    AND m.data_conclusao IS NULL
  ORDER BY a.id, m.data_ingresso DESC
`;

const BUSCAR_DIA_LETIVO_DE_HOJE = `
  SELECT id, status
  FROM atenadados.dias_letivos
  WHERE data = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    AND lower(turno) = lower($1)
`;

// rowCount = 0 quando ja existia presenca daquela matricula naquele dia
const INSERIR_PRESENCA = `
  INSERT INTO atenadados.presencas (id_matricula, id_dia_letivo, status)
  VALUES ($1, $2, 'presente')
  ON CONFLICT (id_matricula, id_dia_letivo) DO NOTHING
`;

// registra a presenca de hoje para o aluno identificado por RA ou por nome
async function registrarPresenca(identificador: IdentificadorAluno): Promise<ResultadoRegistroPresenca> {
  // 1. localizar o aluno com matricula ativa
  const { rows: alunos } =
    'ra' in identificador
      ? await pool.query(BUSCAR_POR_RA, [identificador.ra])
      : await pool.query(BUSCAR_POR_NOME, [identificador.nome]);

  if (alunos.length === 0) return 'ALUNO_NAO_ENCONTRADO';

  // homonimos: nao da para adivinhar quem eh, a pessoa precisa usar o RA
  if (alunos.length > 1) return 'NOME_AMBIGUO';

  const { id_matricula: idMatricula, turno } = alunos[0];

  // 2. localizar o dia letivo de hoje no turno da matricula
  const { rows: dias } = await pool.query(BUSCAR_DIA_LETIVO_DE_HOJE, [turno]);
  const dia = dias[0];

  if (!dia || !STATUS_DIA_QUE_ACEITA_PRESENCA.includes(String(dia.status).toLowerCase())) {
    return 'DIA_NAO_LETIVO';
  }

  // 3. gravar a presenca (o banco barra a duplicidade)
  const { rowCount } = await pool.query(INSERIR_PRESENCA, [idMatricula, dia.id]);
  return rowCount === 1 ? 'REGISTRADA' : 'PRESENCA_JA_REGISTRADA';
}

export = { registrarPresenca };