import { executarTransacao } from "../../../config/db";
import { IPostJustificativaBody } from "./justificativas.type";

export async function postJustificativa(dados: IPostJustificativaBody) {
  return executarTransacao(async (client) => {
    const ID_MATRICULA_TURNO = await client.query(
      `
          SELECT m.id as id_matricula, m.turno 
          FROM atenadados.matriculas as m
          JOIN atenadados.alunos as a ON m.id_aluno = a.id
          WHERE a.ra = $1 AND m.data_evasao IS NULL
          ORDER BY m.data_ingresso DESC
          LIMIT 1
            `,
      [dados.ra],
    );

    if (ID_MATRICULA_TURNO.rows.length === 0) {
      throw new Error("ALUNO_NAO_ENCONTRADO");
    }

    const { id_matricula, turno } = ID_MATRICULA_TURNO.rows[0];

    for (const data of dados.datasFalta) {
      const ID_DIA_LETIVO = await client.query(
        `
            SELECT dl.id 
            FROM atenadados.dias_letivos as dl
            WHERE dl.data = $1 AND dl.turno = $2`,
        [data, turno],
      );

      if (ID_DIA_LETIVO.rows.length === 0) {
        throw new Error("DIA_LETIVO_NAO_ENCONTRADO");
      }

      const id_dia_letivo = ID_DIA_LETIVO.rows[0].id;

      const PRESENCA_EXISTENTE = await client.query(
        `
            SELECT p.id
            FROM atenadados.presencas as p
            WHERE p.id_matricula = $1 AND p.id_dia_letivo = $2
            LIMIT 1
            `,
        [id_matricula, id_dia_letivo],
      );

      const id_presenca =
        PRESENCA_EXISTENTE.rows.length > 0
          ? PRESENCA_EXISTENTE.rows[0].id
          : (
              await client.query(
                `
                    INSERT INTO atenadados.presencas(id_matricula, id_dia_letivo, status)
                    VALUES ($1, $2, $3)
                    RETURNING id
                    `,
                [id_matricula, id_dia_letivo, "falta"],
              )
            ).rows[0].id;

      const JUSTIFICATIVA_EXISTENTE = await client.query(
        `
            SELECT 1
            FROM atenadados.justificativas
            WHERE id_presenca = $1
            LIMIT 1
            `,
        [id_presenca],
      );

      if (JUSTIFICATIVA_EXISTENTE.rows.length > 0) {
        throw new Error("JUSTIFICATIVA_JA_EXISTENTE");
      }

      // Inserir justificativa
      await client.query(
        `
            INSERT INTO atenadados.justificativas(id_presenca, motivo)
            VALUES ($1, $2)
            `,
        [id_presenca, dados.motivo],
      );
    }
  });
}
