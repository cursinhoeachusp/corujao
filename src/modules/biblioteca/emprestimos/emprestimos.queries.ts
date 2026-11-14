import type { PoolClient } from 'pg';
import { executarTransacao, pool } from '../../../config/db.js';
import type { CriarEmprestimoInput, OrdenacaoEmprestimos } from './emprestimos.schemas.js';

export interface EmprestimoListado {
  id: string;
  id_aluno: string | null;
  id_exemplar: string | null;
  data_inicio: string | null;
  data_limite: string | null;
  data_devolucao: string | null;
  renovacoes: number;
  usuario_nome: string | null;
  livro_titulo: string | null;
  exemplar_codigo: string | null;
}

// Somente fragmentos fixos podem compor o ORDER BY, nunca texto da requisição.
const ordenacoes: Record<OrdenacaoEmprestimos, string> = {
  inicio: 'em.data_inicio DESC NULLS LAST, em.id ASC',
  devolucao: 'em.data_devolucao DESC NULLS LAST, em.id ASC',
};

export async function listarEmprestimos(
  ordenarPor: OrdenacaoEmprestimos = 'inicio',
): Promise<EmprestimoListado[]> {
  const result = await pool.query<EmprestimoListado>(
    `
      SELECT
        em.id::text AS id,
        em.id_aluno::text AS id_aluno,
        em.id_exemplar::text AS id_exemplar,
        to_char(em.data_inicio, 'YYYY-MM-DD') AS data_inicio,
        to_char(em.data_limite, 'YYYY-MM-DD') AS data_limite,
        to_char(em.data_devolucao, 'YYYY-MM-DD') AS data_devolucao,
        em.renovacoes,
        u.nome AS usuario_nome,
        l.titulo AS livro_titulo,
        e.codigo AS exemplar_codigo
      FROM emprestimos em
      LEFT JOIN alunos a ON a.id = em.id_aluno
      LEFT JOIN usuarios u ON u.id = a.id_usuario
      LEFT JOIN exemplares e ON e.id = em.id_exemplar
      LEFT JOIN livros l ON l.id = e.id_livro
      ORDER BY ${ordenacoes[ordenarPor]}
    `,
  );
  return result.rows;
}

export interface EmprestimoCriado {
  id: string;
  id_aluno: string;
  id_exemplar: string;
  data_inicio: string;
  data_limite: string;
  data_devolucao: null;
  renovacoes: number;
}

export type ResultadoCriarEmprestimo =
  | { status: 'criado'; emprestimo: EmprestimoCriado }
  | { status: 'aluno_nao_encontrado' }
  | { status: 'exemplar_nao_encontrado' }
  | { status: 'livro_nao_encontrado' }
  | { status: 'exemplar_sem_livro' }
  | { status: 'exemplar_alterado' }
  | { status: 'exemplar_indisponivel' }
  | { status: 'emprestimo_ativo' }
  | { status: 'reserva_nao_encontrada' }
  | { status: 'reserva_outro_aluno' }
  | { status: 'reserva_outro_livro' }
  | { status: 'reserva_concluida' };

export async function criarEmprestimo(input: CriarEmprestimoInput): Promise<ResultadoCriarEmprestimo> {
  return executarTransacao(async (client) => {
    // Leitura apenas para descobrir o livro; nenhum estado desta leitura autoriza a escrita.
    const referencia = await client.query<{ id_livro: string | null }>(
      'SELECT id_livro FROM exemplares WHERE id = $1', [input.id_exemplar],
    );
    const inicial = referencia.rows[0];
    if (!inicial) return { status: 'exemplar_nao_encontrado' };
    if (!inicial.id_livro) return { status: 'exemplar_sem_livro' };

    // Mesmo ponto de serialização usado por criarReserva e excluirLivro.
    // Ordem: livro -> exemplar -> aluno (KEY SHARE) -> reserva, sem inversão.
    const livro = await client.query(
      'SELECT id FROM livros WHERE id = $1 FOR UPDATE', [inicial.id_livro],
    );
    if (!livro.rowCount) return { status: 'livro_nao_encontrado' };

    const exemplares = await client.query<{ id_livro: string | null; status: string | null }>(
      'SELECT id_livro, status FROM exemplares WHERE id = $1 FOR UPDATE', [input.id_exemplar],
    );
    const exemplar = exemplares.rows[0];
    if (!exemplar) return { status: 'exemplar_nao_encontrado' };
    if (exemplar.id_livro !== inicial.id_livro) return { status: 'exemplar_alterado' };

    // Impede remoção do aluno entre a verificação e a inserção (FK).
    const aluno = await client.query(
      'SELECT id FROM alunos WHERE id = $1 FOR KEY SHARE', [input.id_aluno],
    );
    if (!aluno.rowCount) return { status: 'aluno_nao_encontrado' };
    if (exemplar.status !== 'disponivel') return { status: 'exemplar_indisponivel' };

    const ativo = await client.query(
      `SELECT 1 FROM emprestimos
       WHERE id_exemplar = $1 AND data_devolucao IS NULL LIMIT 1`,
      [input.id_exemplar],
    );
    if (ativo.rowCount) return { status: 'emprestimo_ativo' };

    if (input.reserva_id !== undefined) {
      const reservas = await client.query<{
        id_aluno: string | null; id_livro: string | null; concluido: boolean;
      }>(
        'SELECT id_aluno, id_livro, concluido FROM reservas WHERE id = $1 FOR UPDATE',
        [input.reserva_id],
      );
      const reserva = reservas.rows[0];
      if (!reserva) return { status: 'reserva_nao_encontrada' };
      if (reserva.id_aluno !== input.id_aluno) return { status: 'reserva_outro_aluno' };
      if (reserva.id_livro !== exemplar.id_livro) return { status: 'reserva_outro_livro' };
      if (reserva.concluido) return { status: 'reserva_concluida' };
    }

    // Todas as rejeições de negócio ocorrem antes da primeira escrita.
    // Falhas daqui em diante devem lançar erro: retorno normal faria COMMIT.
    const inserido = await client.query<EmprestimoCriado>(
      `INSERT INTO emprestimos
         (id_aluno, id_exemplar, data_inicio, data_limite, data_devolucao, renovacoes)
       VALUES ($1, $2, $3::date, $4::date, NULL, 0)
       RETURNING id::text AS id, id_aluno::text AS id_aluno, id_exemplar::text AS id_exemplar,
         to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
         to_char(data_limite, 'YYYY-MM-DD') AS data_limite,
         data_devolucao, renovacoes`,
      [input.id_aluno, input.id_exemplar, input.data_inicio, input.data_limite],
    );
    const emprestimo = inserido.rows[0];
    if (!emprestimo) throw new Error('Inserção de empréstimo sem retorno');

    const atualizado = await client.query(
      "UPDATE exemplares SET status = 'indisponivel' WHERE id = $1", [input.id_exemplar],
    );
    if (atualizado.rowCount !== 1) throw new Error('Exemplar não atualizado');

    if (input.reserva_id !== undefined) {
      const concluida = await client.query(
        'UPDATE reservas SET concluido = true WHERE id = $1', [input.reserva_id],
      );
      if (concluida.rowCount !== 1) throw new Error('Reserva não concluída');
    }
    return { status: 'criado', emprestimo };
  });
}

interface EmprestimoBloqueado {
  id_exemplar: string | null;
  devolvido: boolean;
  renovacoes: number;
}

async function bloquearEmprestimo(client: PoolClient, id: string) {
  const referencias = await client.query<{ id_exemplar: string | null; id_livro: string | null }>(
    'SELECT em.id_exemplar, e.id_livro FROM emprestimos em LEFT JOIN exemplares e ON e.id = em.id_exemplar WHERE em.id = $1',
    [id],
  );
  const referencia = referencias.rows[0];
  if (!referencia) return { status: 'nao_encontrado' } as const;

  // Mesma ordem da criação e da exclusão de livros: livro -> exemplar -> empréstimo.
  // A descoberta pode ficar desatualizada enquanto aguardamos os bloqueios.
  if (referencia.id_livro !== null) {
    await client.query('SELECT id FROM livros WHERE id = $1 FOR UPDATE', [referencia.id_livro]);
  }
  const exemplar = referencia.id_exemplar === null ? undefined : (await client.query<{ id_livro: string | null }>(
    'SELECT id_livro FROM exemplares WHERE id = $1 FOR UPDATE', [referencia.id_exemplar],
  )).rows[0];

  const emprestimo = (await client.query<EmprestimoBloqueado>(
    'SELECT id_exemplar, data_devolucao IS NOT NULL AS devolvido, renovacoes FROM emprestimos WHERE id = $1 FOR UPDATE',
    [id],
  )).rows[0];
  if (!emprestimo) return { status: 'nao_encontrado' } as const;
  // Um exemplar removido pode ter deixado o empréstimo órfão via ON DELETE SET NULL.
  if (emprestimo.id_exemplar !== null &&
      (emprestimo.id_exemplar !== referencia.id_exemplar || !exemplar || exemplar.id_livro !== referencia.id_livro)) {
    return { status: 'vinculo_alterado' } as const;
  }
  return { status: 'bloqueado', emprestimo } as const;
}

async function recalcularDisponibilidade(client: PoolClient, idExemplar: string | null) {
  if (idExemplar === null) return;
  const resultado = await client.query(
    `UPDATE exemplares SET status = CASE WHEN EXISTS (
       SELECT 1 FROM emprestimos WHERE id_exemplar = $1 AND data_devolucao IS NULL
     ) THEN 'indisponivel' ELSE 'disponivel' END WHERE id = $1`,
    [idExemplar],
  );
  if (resultado.rowCount !== 1) throw new Error('Disponibilidade do exemplar não atualizada');
}

export async function renovarEmprestimo(id: string) {
  return executarTransacao(async (client) => {
    const bloqueio = await bloquearEmprestimo(client, id);
    if (bloqueio.status !== 'bloqueado') return bloqueio;
    if (bloqueio.emprestimo.devolvido) return { status: 'ja_devolvido' } as const;
    if (bloqueio.emprestimo.renovacoes >= 32767) return { status: 'contador_esgotado' } as const;

    // O intervalo permite acrescentar 10 dias mantendo o formato YYYY-MM-DD.
    const resultado = await client.query<{ id: string; renovacoes: number; data_limite: string }>(
      `UPDATE emprestimos
       SET renovacoes = renovacoes + 1, data_limite = data_limite + 10
       WHERE id = $1 AND data_limite BETWEEN DATE '0001-01-01' AND DATE '9999-12-21'
       RETURNING id, renovacoes, to_char(data_limite, 'YYYY-MM-DD') AS data_limite`,
      [id],
    );
    const dados = resultado.rows[0];
    if (!dados) return { status: 'prazo_invalido' } as const;
    return { status: 'sucesso', dados } as const;
  });
}

export async function devolverEmprestimo(id: string) {
  return executarTransacao(async (client) => {
    const bloqueio = await bloquearEmprestimo(client, id);
    if (bloqueio.status !== 'bloqueado') return bloqueio;
    if (bloqueio.emprestimo.devolvido) return { status: 'ja_devolvido' } as const;

    const resultado = await client.query<{ id: string; data_devolucao: string }>(
      `UPDATE emprestimos
       SET data_devolucao = ($2::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date
       WHERE id = $1
       RETURNING id, to_char(data_devolucao, 'YYYY-MM-DD') AS data_devolucao`,
      [id, new Date().toISOString()],
    );
    const dados = resultado.rows[0];
    if (!dados) throw new Error('Devolução não registrada');

    await recalcularDisponibilidade(client, bloqueio.emprestimo.id_exemplar);
    return { status: 'sucesso', dados } as const;
  });
}

export async function excluirEmprestimo(id: string) {
  return executarTransacao(async (client) => {
    const bloqueio = await bloquearEmprestimo(client, id);
    if (bloqueio.status !== 'bloqueado') return bloqueio;

    const resultado = await client.query('DELETE FROM emprestimos WHERE id = $1', [id]);
    if (resultado.rowCount !== 1) throw new Error('Empréstimo não excluído');

    await recalcularDisponibilidade(client, bloqueio.emprestimo.id_exemplar);
    return { status: 'sucesso', dados: {
      message: 'Emprestimo deletado e exemplar disponibilizado com sucesso',
    } } as const;
  });
}
