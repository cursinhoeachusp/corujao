import { executarTransacao, pool } from '../../../config/db.js';
import type { CSVLivro, LivroInput } from './livros.handler.js';
import { inserirExemplares, type Exemplar } from '../exemplares/exemplares.queries.js';

export interface Livro {
  id: string; created_at: string; isbn: string; autor: string; titulo: string;
  editora: string; edicao: string; categoria: string;
}
export interface LivroComTotais extends Livro { total_exemplares: number; exemplares_disponiveis: number }
export interface LivroDetalhado extends Livro { exemplares: Exemplar[] }
const livroColumns = `id::text AS id,
  created_at,
  isbn,
  autor,
  titulo,
  COALESCE(editora, '') AS editora,
  COALESCE(edicao, '') AS edicao,
  COALESCE(categoria, '') AS categoria`;
const fieldSql: Record<string, string> = {
  id: 'id::text AS id', created_at: 'created_at', isbn: 'isbn', autor: 'autor',
  titulo: 'titulo', editora: 'editora', edicao: 'edicao', categoria: 'categoria',
};

export async function listarLivros(fields?: string[]) {
  if (fields) {
    const columns = fields.map((field) => fieldSql[field]).join(',\n        ');
    const result = await pool.query(
      `
      SELECT
        ${columns}
      FROM livros
      `,
    );
    return result.rows;
  }
  const result = await pool.query<LivroComTotais>(
    `
      SELECT
        l.id::text AS id,
        l.created_at,
        l.isbn,
        l.autor,
        l.titulo,
        COALESCE(l.editora, '') AS editora,
        COALESCE(l.edicao, '') AS edicao,
        COALESCE(l.categoria, '') AS categoria,
        COUNT(e.id)::int AS total_exemplares,
        COUNT(e.id) FILTER (WHERE e.status = 'disponivel')::int AS exemplares_disponiveis
      FROM livros l
      LEFT JOIN exemplares e
        ON e.id_livro = l.id
      GROUP BY l.id
      ORDER BY l.titulo
    `,
  );
  return result.rows;
}

export async function buscarLivroPorISBN(isbn: string): Promise<LivroDetalhado | null> {
  const found = await pool.query<Livro>(
    `
      SELECT ${livroColumns}
      FROM livros
      WHERE isbn = $1
    `,
    [isbn],
  );
  if (!found.rows[0]) return null;
  const livro = found.rows[0];
  const copies = await pool.query<Exemplar>(
    `
      SELECT
        id::text AS id,
        codigo,
        (status = 'disponivel') AS status_disponibilidade
      FROM exemplares
      WHERE id_livro = $1
      ORDER BY codigo
    `,
    [livro.id],
  );
  return { ...livro, exemplares: copies.rows };
}

export async function criarLivro(input: LivroInput, quantidade: number) {
  return executarTransacao(async (client) => {
    const result = await client.query<Livro>(
      `
      INSERT INTO livros (
        isbn,
        titulo,
        autor,
        editora,
        edicao,
        categoria
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING ${livroColumns}
      `,
      [input.isbn, input.titulo, input.autor, input.editora ?? '', input.edicao ?? '', input.categoria ?? ''],
    );
    const livro = result.rows[0]!;
    await inserirExemplares(client, livro.id, livro.isbn, quantidade);
    return { ...livro, total_exemplares: quantidade, exemplares_disponiveis: quantidade };
  });
}

export async function importarLivros(rows: CSVLivro[]) {
  return executarTransacao(async (client) => {
    for (const row of rows) {
      const result = await client.query<{ id: string }>(
        `
        INSERT INTO livros (
          isbn,
          titulo,
          autor,
          editora,
          edicao,
          categoria
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (isbn) DO NOTHING
        RETURNING id::text AS id
        `,
        [row.isbn, row.titulo, row.autor, row.editora ?? '', row.edicao ?? '', row.categoria ?? ''],
      );
      const livro = result.rows[0];
      if (livro) await inserirExemplares(client, livro.id, row.isbn, row.quantidade_exemplares);
    }
  });
}

export async function atualizarLivro(id: string, input: LivroInput): Promise<Livro | null> {
  const result = await pool.query<Livro>(
    `
      UPDATE livros
      SET isbn = $1,
        titulo = $2,
        autor = $3,
        editora = $4,
        edicao = $5,
        categoria = $6
      WHERE id = $7
      RETURNING ${livroColumns}
    `,
    [input.isbn, input.titulo, input.autor, input.editora ?? '', input.edicao ?? '', input.categoria ?? '', id],
  );
  return result.rows[0] ?? null;
}

export async function excluirLivro(id: string): Promise<'nao_encontrado' | 'emprestimo_ativo' | 'excluido'> {
  return executarTransacao(async (client) => {
    const book = await client.query(
      `
      SELECT id
      FROM livros
      WHERE id = $1
      FOR UPDATE
      `,
      [id],
    );
    if (!book.rowCount) return 'nao_encontrado';
    await client.query(
      `
      SELECT id
      FROM exemplares
      WHERE id_livro = $1
      FOR UPDATE
      `,
      [id],
    );
    const active = await client.query(
      `
      SELECT EXISTS (
        SELECT 1
        FROM emprestimos em
        JOIN exemplares e
          ON e.id = em.id_exemplar
        WHERE e.id_livro = $1
          AND em.data_devolucao IS NULL
      ) AS active
      `,
      [id],
    );
    if (active.rows[0]?.active) return 'emprestimo_ativo';
    await client.query(
      `
      DELETE FROM exemplares
      WHERE id_livro = $1
      `,
      [id],
    );
    await client.query(
      `
      DELETE FROM livros
      WHERE id = $1
      `,
      [id],
    );
    return 'excluido';
  });
}
