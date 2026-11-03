import { executarTransacao } from "../../../config/db";
import { IPostJustificativaBody } from "./justificativas.type";

export async function postJustificativa(dados: IPostJustificativaBody) {
return executarTransacao(async (client) => {
    for (const data of dados.datasFalta) {
        const ID_MATRICULA_TURNO = await client.query(`
          SELECT m.id as id_matricula, m.turno 
          FROM atenadados.matriculas as m
          JOIN atenadados.alunos as a ON m.id_aluno = a.id
          WHERE a.ra = $1 AND m.data_evasao IS NULL
          ORDER BY m.data_ingresso DESC
          LIMIT 1
            `, [dados.ra]);

        const {id_matricula, turno} = ID_MATRICULA_TURNO.rows[0];


        const ID_DIA_LETIVO = await client.query(`
            SELECT dl.id 
            FROM atenadados.dias_letivos as dl
            WHERE dl.data = $1 AND dl.turno = $2`, [data, turno]);

            const {id_dia_letivo} = ID_DIA_LETIVO.rows[0];
    
    
        
        const INSERIR_PRESENCA = await client.query(`
            INSERT INTO atenadados.presencas(id_matricula, id_dia_letivo, status)
            VALUES ($1, $2, $3)
            RETURNING id
            
            `, [id_matricula, id_dia_letivo, 'falta']);
    
            const id_presenca = INSERIR_PRESENCA.rows[0].id
        
        const INSERIR_JUSTIFICATIVA = await client.query(`
            INSERT INTO atenadados.justificativas(id_presenca, motivo)
            VALUES ($1, $2)
            `,[id_presenca, dados.motivo])



    
        }

    

})
} 