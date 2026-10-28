import { executarTransacao, pool } from '../../../config/db.js';
import type { PoolClient } from 'pg';

export interface Exemplar { id: string; codigo: string; status_disponibilidade: boolean }
export interface ExemplarResumo { id: string; codigo: string }

export async function inserirExemplares(
  cliente: PoolClient,
  idLivro: string,
  isbn: string,
  quantidade: number,
  numeroInicial = 0n,
): Promise<Exemplar[]> {
  const exemplares: Exemplar[] = [];
  for (let indice = 1; indice <= quantidade; indice++) {
    const codigo = `${isbn}-${numeroInicial + BigInt(indice)}`;
    const resultado = await cliente.query<Exemplar>(
      `
        INSERT INTO exemplares (id_livro, codigo, status)
        VALUES ($1, $2, 'disponivel')
        RETURNING id::text AS id,
          codigo,
          (status = 'disponivel') AS status_disponibilidade
      `,
      [idLivro, codigo],
    );
    exemplares.push(...resultado.rows);
  }
  return exemplares;
}

export async function listarExemplares(id: string, status: 'disponivel' | 'indisponivel') {
  const book = await pool.query(
    `
      SELECT 1
      FROM livros
      WHERE id = $1
    `,
    [id],
  );
  if (!book.rowCount) return null;
  const result = await pool.query<ExemplarResumo>(
    `
      SELECT
        id::text AS id,
        codigo
      FROM exemplares
      WHERE id_livro = $1
        AND ${status === 'disponivel' ? "status = 'disponivel'" : "status != 'disponivel'"}
      ORDER BY codigo
    `,
    [id],
  );
  return result.rows;
}

export async function adicionarExemplares(idLivro: string, quantidade: number): Promise<Exemplar[] | null> {
  return executarTransacao(async (cliente) => {
    const livro = await cliente.query<{ isbn: string }>(
      `
        SELECT isbn
        FROM livros
        WHERE id = $1
        FOR UPDATE
      `,
      [idLivro],
    );
    if (!livro.rows[0]) return null;
    const existentes = await cliente.query<{ codigo: string | null }>(
      `
        SELECT codigo
        FROM exemplares
        WHERE id_livro = $1
      `,
      [idLivro],
    );
    let ultimoNumero = 0n;
    for (const exemplar of existentes.rows) {
      const sufixo = exemplar.codigo?.match(/-([0-9]+)$/);
      if (!sufixo) continue;
      const numero = BigInt(sufixo[1]!);
      if (numero > ultimoNumero) ultimoNumero = numero;
    }
    return inserirExemplares(cliente, idLivro, livro.rows[0].isbn, quantidade, ultimoNumero);
  });
}

export async function excluirExemplar(id: string): Promise<'nao_encontrado' | 'emprestimo_ativo' | 'excluido'> {
  return executarTransacao(async (client) => {
    const copy = await client.query(
      `
      SELECT id
      FROM exemplares
      WHERE id = $1
      FOR UPDATE
      `,
      [id],
    );
    if (!copy.rowCount) return 'nao_encontrado';
    const active = await client.query(
      `
      SELECT EXISTS (
        SELECT 1
        FROM emprestimos
        WHERE id_exemplar = $1
          AND data_devolucao IS NULL
      ) AS active
      `,
      [id],
    );
    if (active.rows[0]?.active) return 'emprestimo_ativo';
    await client.query(
      `
      DELETE FROM exemplares
      WHERE id = $1
      `,
      [id],
    );
    return 'excluido';
  });
}
