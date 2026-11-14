import { executarTransacao, pool } from "../../../config/db.js";

export interface Reserva {
  id: string;
  id_aluno: string;
  id_livro: string;
  concluida: boolean;
}
export interface ReservaListada extends Reserva {
  usuario_nome: string | null;
  livro_titulo: string | null;
}
export type ResultadoReserva =
  | { status: "criada"; reserva: Reserva }
  | { status: "aluno_nao_encontrado" }
  | { status: "livro_nao_encontrado" }
  | { status: "reserva_duplicada" }
  | { status: "exemplar_disponivel" };

export async function listarReservas(): Promise<ReservaListada[]> {
  const result = await pool.query<ReservaListada>(
    `
      SELECT
        r.id::text AS id,
        r.id_aluno::text AS id_aluno,
        r.id_livro::text AS id_livro,
        r.concluido AS concluida,
        u.nome AS usuario_nome,
        l.titulo AS livro_titulo
      FROM reservas r
      LEFT JOIN alunos a
        ON a.id = r.id_aluno
      LEFT JOIN usuarios u
        ON u.id = a.id_usuario
      LEFT JOIN livros l
        ON l.id = r.id_livro
      ORDER BY r.concluido, r.criado_em
    `,
  );
  return result.rows;
}

export async function criarReserva(
  idAluno: string,
  idLivro: string,
): Promise<ResultadoReserva> {
  return executarTransacao(async (client) => {
    const aluno = await client.query(
      `
      SELECT id
      FROM alunos
      WHERE id = $1
      `,
      [idAluno],
    );
    if (!aluno.rowCount) return { status: "aluno_nao_encontrado" };

    // trava o livro para serializar reservas concorrentes do mesmo livro
    const livro = await client.query(
      `
      SELECT id
      FROM livros
      WHERE id = $1
      FOR UPDATE
      `,
      [idLivro],
    );
    if (!livro.rowCount) return { status: "livro_nao_encontrado" };

    const duplicada = await client.query(
      `
      SELECT 1
      FROM reservas
      WHERE id_aluno = $1
        AND id_livro = $2
        AND concluido = false
      `,
      [idAluno, idLivro],
    );
    if (duplicada.rowCount) return { status: "reserva_duplicada" };

    // regra de disponibilidade/fila para que só reserva quando não sobra exemplar livre
    // depois de atender as reservas que já estão na fila
    const fila = await client.query<{ disponiveis: number; pendentes: number }>(
      `
      SELECT
        (
          SELECT COUNT(*)
          FROM exemplares
          WHERE id_livro = $1
            AND status = 'disponivel'
        )::int AS disponiveis,
        (
          SELECT COUNT(*)
          FROM reservas
          WHERE id_livro = $1
            AND concluido = false
        )::int AS pendentes
      `,
      [idLivro],
    );
    const { disponiveis = 0, pendentes = 0 } = fila.rows[0] ?? {};
    if (disponiveis > pendentes) return { status: "exemplar_disponivel" };

    const inserida = await client.query<Reserva>(
      `
      INSERT INTO reservas (id_aluno, id_livro)
      VALUES ($1, $2)
      RETURNING id::text AS id,
        id_aluno::text AS id_aluno,
        id_livro::text AS id_livro,
        concluido AS concluida
      `,
      [idAluno, idLivro],
    );
    return { status: "criada", reserva: inserida.rows[0]! };
  });
}
