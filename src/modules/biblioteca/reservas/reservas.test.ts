import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { app } from '../../../app.js';
import { pool } from '../../../config/db.js';
import { criarReserva, listarReservas } from './reservas.handler.js';
import { criarReserva as criarReservaQuery } from './reservas.queries.js';
import { createReservaSchema } from './reservas.schemas.js';

const ALUNO = '00000000-0000-0000-0000-000000000001';
const LIVRO = '00000000-0000-0000-0000-000000000002';

// estado simulado para os testes de criação de reserva
interface Cenario {
  aluno?: boolean;
  livro?: boolean;
  duplicada?: boolean;
  disponiveis?: number;
  pendentes?: number;
}

function substituirConexao({
  aluno = true,
  livro = true,
  duplicada = false,
  disponiveis = 0,
  pendentes = 0,
}: Cenario) {
  const conectarOriginal = pool.connect;
  const consultas: string[] = [];
  let liberado = false;

  const cliente = {
    async query(sql: string) {
      // normaliza espaços e quebras de linha
      const consulta = sql.trim().replace(/\s+/g, ' ');
      consultas.push(consulta);

      // simula a inserção da reserva e o retorno dos dados
      if (consulta.startsWith('INSERT INTO reservas'))
        return { rows: [{ id: 'r-1', id_aluno: ALUNO, id_livro: LIVRO, concluida: false }], rowCount: 1 };

      // simula a contagem de exemplares e reservas pendentes na fila
      if (consulta.includes('AS disponiveis'))
        return { rows: [{ disponiveis, pendentes }], rowCount: 1 };

      // simula a averificação de reserva ativa duplicada do mesmo aluno para o mesmo livro
      if (consulta.includes('WHERE id_aluno = $1'))
        return { rows: duplicada ? [{}] : [], rowCount: duplicada ? 1 : 0 };

      // simula a verificação de existência do aluno
      if (consulta.includes('FROM alunos'))
        return { rows: aluno ? [{ id: ALUNO }] : [], rowCount: aluno ? 1 : 0 };

      // simula a verificação de existência e bloqueio do livro
      if (consulta.includes('FROM livros'))
        return { rows: livro ? [{ id: LIVRO }] : [], rowCount: livro ? 1 : 0 };

      return { rows: [], rowCount: 0 };
    },
    release() {
      liberado = true;
    },
  };

  (pool as any).connect = async () => cliente as unknown as PoolClient;

  return {
    consultas,
    get liberado() {
      return liberado;
    },
    restaurar() {
      pool.connect = conectarOriginal;
    },
  };
}

test('roteador de reservas expõe as rotas GET / e POST /', () => {
  const stack = (app as unknown as { router: { stack: any[] } }).router.stack;
  const mount = stack.find((layer) => layer.name === 'router' && layer.match('/api/biblioteca/reservas'));
  assert.ok(mount);

  // puxa os métodos HTTP e caminhos registrados
  const rotas = mount.handle.stack
    .filter((layer: any) => layer.route)
    .map((layer: any) => `${Object.keys(layer.route.methods)[0]} ${layer.route.path}`);
  assert.deepEqual(rotas, ['get /', 'post /']);
});

test('schema de criação de reserva exige UUIDs, origem válida e rejeita campos desconhecidos', () => {
  const valido = { id_aluno: ALUNO, id_livro: LIVRO, origem: 'painel' };

  // casos válidos
  assert.equal(createReservaSchema.safeParse(valido).success, true);
  assert.equal(createReservaSchema.safeParse({ ...valido, origem: 'carteirinha' }).success, true);

  // casos inválidos
  assert.equal(createReservaSchema.safeParse({ ...valido, origem: 'app' }).success, false);
  assert.equal(createReservaSchema.safeParse({ ...valido, id_aluno: '1' }).success, false);
  assert.equal(createReservaSchema.safeParse({ ...valido, extra: true }).success, false);
  assert.equal(createReservaSchema.safeParse({ id_aluno: ALUNO, id_livro: LIVRO }).success, false);
});

test('requisição inválida', async () => {
  let status = 200;
  let body: unknown;

  // mock do response do express 
  const res = {
    status(code: number) {
      status = code;
      return this;
    },
    json(value: unknown) {
      body = value;
      return this;
    },
  } as unknown as Response;

  await criarReserva({ body: { id_aluno: 'x' } } as unknown as Request, res);
  assert.equal(status, 400);
  assert.equal(body, 'Dados da reserva inválidos');
});

test('cria uma reserva quando não há exemplares disponíveis', async () => {
  const banco = substituirConexao({ disponiveis: 0, pendentes: 0 });
  try {
    const resultado = await criarReservaQuery(ALUNO, LIVRO);
    // confirma que a reserva foi criada
    assert.equal(resultado.status, 'criada');
    assert.equal(banco.consultas.at(-1), 'COMMIT');
    assert.equal(banco.liberado, true);
  } finally {
    banco.restaurar();
  }
});

test('cria uma reserva quando os exemplares disponíveis já estão comprometidos com a fila de espera', async () => {
  // tem 1 exemplar disponível, mas já existe 1 reserva pendente na fila aguardando retirada
  const banco = substituirConexao({ disponiveis: 1, pendentes: 1 });
  try {
    assert.equal((await criarReservaQuery(ALUNO, LIVRO)).status, 'criada');
  } finally {
    banco.restaurar();
  }
});

test('rejeita aluno inexistente, livro inexistente, reserva duplicada e livro com exemplar disponível', async () => {
  const casos: Array<[Cenario, string]> = [
    [{ aluno: false }, 'aluno_nao_encontrado'],
    [{ livro: false }, 'livro_nao_encontrado'],
    [{ duplicada: true }, 'reserva_duplicada'],
    [{ disponiveis: 2, pendentes: 1 }, 'exemplar_disponivel'], // 2 disponíveis para apenas 1 na fila
  ];

  for (const [cenario, esperado] of casos) {
    const banco = substituirConexao(cenario);
    try {
      const resultado = await criarReservaQuery(ALUNO, LIVRO);
      assert.equal(resultado.status, esperado);
      // tem ctz que nenhum INSERT foi executado quando uma regra de negócio bloqueia a operação
      assert.ok(!banco.consultas.some((sql) => sql.startsWith('INSERT INTO reservas')));
    } finally {
      banco.restaurar();
    }
  }
});

test('listarReservas retorna a lista de reservas formatada do banco de dados', async () => {
  const queryOriginal = pool.query;
  const reservasMock = [
    {
      id: 'r-1',
      id_aluno: ALUNO,
      id_livro: LIVRO,
      concluida: false,
      usuario_nome: 'Joao Silva',
      livro_titulo: 'Dom Casmurro',
    },
  ];

  let consultaExecutada = '';
  (pool as any).query = async (sql: string) => {
    consultaExecutada = sql.trim().replace(/\s+/g, ' ');
    return { rows: reservasMock, rowCount: 1 };
  };

  let body: unknown;
  const res = {
    json(value: unknown) {
      body = value;
      return this;
    },
  } as unknown as Response;

  try {
    await listarReservas({} as unknown as Request, res);
    // averigua se o JSON retornado bate com os dados da query e se a ordenação esperada está presente no SQL
    assert.deepEqual(body, reservasMock);
    assert.ok(consultaExecutada.includes('FROM reservas r'));
    assert.ok(consultaExecutada.includes('ORDER BY r.concluido, r.criado_em'));
  } finally {
    pool.query = queryOriginal;
  }
});