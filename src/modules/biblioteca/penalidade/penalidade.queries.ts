import { pool } from '../../../config/db.js';

export interface PenalidadeListada {
  id: string;
  id_aluno: string;
  id_emprestimo: string;
  data_penalidade: string;
  tipo: string;
  causa: string;
  status_cumprida: boolean;
  usuario_nome: string | null;
  titulo_livro: string | null;
}

export async function listarPenalidades(): Promise<PenalidadeListada[]> {
  const result = await pool.query<PenalidadeListada>(
    `
      SELECT
        p.id::text AS id,
        p.id_aluno::text AS id_aluno,
        p.id_emprestimo::text AS id_emprestimo,
        p.data_inicio::text AS data_penalidade,
        p.tipo,
        p.causa,
        (p.data_fim IS NOT NULL AND p.data_fim <= CURRENT_DATE) AS status_cumprida,
        u.nome AS usuario_nome,
        l.titulo AS titulo_livro
      FROM atenadados.penalidades p
      LEFT JOIN atenadados.alunos a ON a.id = p.id_aluno
      LEFT JOIN atenadados.usuarios u ON u.id = a.id_usuario
      LEFT JOIN atenadados.emprestimos em ON em.id = p.id_emprestimo
      LEFT JOIN atenadados.exemplares ex ON ex.id = em.id_exemplar
      LEFT JOIN atenadados.livros l ON l.id = ex.id_livro
      ORDER BY p.criado_em DESC
    `
  );
  return result.rows;
}

export async function excluirPenalidade(id: string): Promise<boolean> {
  const result = await pool.query(
    `
      DELETE FROM atenadados.penalidades
      WHERE id = $1
    `,
    [id]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function marcarComoCumprida(id: string) {
  const result = await pool.query(
    `
      UPDATE atenadados.penalidades
      SET data_fim = CURRENT_DATE
      WHERE id = $1
      RETURNING 
        id::text, 
        (data_fim IS NOT NULL AND data_fim <= CURRENT_DATE) AS status_cumprida
    `,
    [id]
  );
  return result.rows[0] ?? null;
}