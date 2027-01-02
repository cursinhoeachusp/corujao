import { executarTransacao } from "../../../config/db";
import { nivelamentoValeParaIngresso } from "../dias-letivos/dias-letivos.regras";
import type { IPostJustificativaBody } from "./justificativas.type";
import {pool} from "../../../config/db";
import { IGetJustificativasResponse } from "./justificativas.type";

// queries

// FOR UPDATE tranca a linha do aluno ate o fim da transacao. Requisicoes simultaneas para o mesmo
// aluno (ex.: duplo clique) passam uma de cada vez, e a segunda ja enxerga o que a primeira gravou
const BUSCAR_ALUNO_TRAVANDO = `
  SELECT id FROM atenadados.alunos WHERE ra = $1 FOR UPDATE
`;


//busca a matricula mais recente do aluno; matriculas anteriores nao podem mais receber justificativas
const BUSCAR_MATRICULA_MAIS_RECENTE = `
  SELECT m.id, m.turno, m.data_evasao::text AS data_evasao,
         COALESCE(m.data_ingresso, m.criado_em::date)::text AS ingresso
  FROM atenadados.matriculas m
  WHERE m.id_aluno = $1
  ORDER BY COALESCE(m.data_ingresso, m.criado_em::date) DESC
  LIMIT 1
`;

const BUSCAR_DIA_LETIVO = `
  SELECT id, lower(status) AS status
  FROM atenadados.dias_letivos
  WHERE data = $1::date AND lower(turno) = lower($2)
`;

// ON CONFLICT: se a presenca ja existe (ou foi criada agora por outra requisicao, como o POST /presencas),
// nao da erro; nesse caso nao retorna linha e a presenca existente eh buscada abaixo
const INSERIR_PRESENCA_FALTA = `
  INSERT INTO atenadados.presencas (id_matricula, id_dia_letivo, status)
  VALUES ($1, $2, 'falta')
  ON CONFLICT (id_matricula, id_dia_letivo) DO NOTHING
  RETURNING id
`;

const BUSCAR_PRESENCA = `
  SELECT id FROM atenadados.presencas WHERE id_matricula = $1 AND id_dia_letivo = $2
`;

// id_presenca eh UNIQUE: nao retornar linha significa que o dia ja tinha justificativa
const INSERIR_JUSTIFICATIVA = `
  INSERT INTO atenadados.justificativas (id_presenca, motivo)
  VALUES ($1, $2)
  ON CONFLICT (id_presenca) DO NOTHING
  RETURNING id
`;

export async function postJustificativa(dados: IPostJustificativaBody) {
  return executarTransacao(async (client) => {
    const aluno = await client.query(BUSCAR_ALUNO_TRAVANDO, [dados.ra]);
    if (aluno.rows.length === 0) {
      throw new Error("ALUNO_NAO_ENCONTRADO");
    }
    const idAluno = aluno.rows[0].id;

    const matricula = (await client.query(BUSCAR_MATRICULA_MAIS_RECENTE, [idAluno])).rows[0];
    if (!matricula) {
      throw new Error("DIA_NAO_LETIVO"); // aluno sem nenhuma matricula
    }

    for (const data of dados.datasFalta) {
      const dia = (await client.query(BUSCAR_DIA_LETIVO, [data, matricula.turno])).rows[0];
      if (!dia) {
        throw new Error("DIA_LETIVO_NAO_ENCONTRADO");
      }

      // mesmas regras da frequencia (alunos.repository): o dia so conta dentro do periodo da matricula,
      // so em dia normal ou de nivelamento, e o nivelamento so vale para o semestre de ingresso
      const antesDoIngresso = data < matricula.ingresso;
      const depoisDaEvasao = matricula.data_evasao !== null && data > matricula.data_evasao;
      const statusContaFrequencia = dia.status === "normal" || dia.status === "nivelamento";
      const nivelamentoValido =
        dia.status !== "nivelamento" || nivelamentoValeParaIngresso(data, matricula.ingresso);
      if (antesDoIngresso || depoisDaEvasao || !statusContaFrequencia || !nivelamentoValido) {
        throw new Error("DIA_NAO_LETIVO");
      }

      let idPresenca = (await client.query(INSERIR_PRESENCA_FALTA, [matricula.id, dia.id])).rows[0]?.id;
      if (!idPresenca) {
        idPresenca = (await client.query(BUSCAR_PRESENCA, [matricula.id, dia.id])).rows[0].id;
      }

      const inserida = await client.query(INSERIR_JUSTIFICATIVA, [idPresenca, dados.motivo]);
      if (inserida.rows.length === 0) {
        throw new Error("JUSTIFICATIVA_JA_EXISTENTE");
      }
    }
  });
}


////////////////////////
// GET/JUSTIFICATIVA //
//////////////////////

const VERIFICAR_ALUNO_EXISTE = `
  SELECT 1 FROM atenadados.alunos WHERE ra = $1
`;

const LISTAR_JUSTIFICATIVAS = `
  SELECT
    MIN(j.id::text) AS id,
    a.ra,
    u.nome,
    m.turno,
    array_agg(d.data::text ORDER BY d.data) AS "datasFalta",
    j.motivo,
    j.status AS "statusAnalise",
    j.criado_em AS "dataEnvio"
  FROM atenadados.justificativas j
  JOIN atenadados.presencas p ON p.id = j.id_presenca
  JOIN atenadados.dias_letivos d ON d.id = p.id_dia_letivo
  JOIN atenadados.matriculas m ON m.id = p.id_matricula
  JOIN atenadados.alunos a ON a.id = m.id_aluno
  JOIN atenadados.usuarios u ON u.id = a.id_usuario
  WHERE ($1::text IS NULL AND j.status = 'pendente')
     OR ($1::text IS NOT NULL AND a.ra = $1)
  GROUP BY a.ra, u.nome, m.turno, j.motivo, j.status, j.criado_em
  ORDER BY j.criado_em DESC
`;

export async function getJustificativas(ra?: string): Promise<IGetJustificativasResponse[]>{
if (ra) {
  const alunoExiste = await pool.query(VERIFICAR_ALUNO_EXISTE, [ra]);
  if (alunoExiste.rows.length === 0){
    throw new Error("ALUNO_NAO_ENCONTRADO");
  }

}

const resultado = await pool.query<IGetJustificativasResponse>(
  LISTAR_JUSTIFICATIVAS,
  [ra ?? null],
);
return resultado.rows;
}