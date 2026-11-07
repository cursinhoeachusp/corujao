import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import type { PoolClient } from 'pg';
import { app } from '../../../app.js';
import { pool } from '../../../config/db.js';
import { criarEmprestimoSchema } from './emprestimos.schemas.js';

const ALUNO = 'f2000000-0000-4000-8000-000000000101';
const EXEMPLAR = 'f2000000-0000-4000-8000-000000000301';
const LIVRO = 'f2000000-0000-4000-8000-000000000201';
const RESERVA = 'f2000000-0000-4000-8000-000000000501';
const OUTRO = 'f2000000-0000-4000-8000-000000000999';
const input = { id_aluno: ALUNO, id_exemplar: EXEMPLAR, data_inicio: '2024-02-29', data_limite: '2024-03-10' };
const criado = { id: 'f2000000-0000-4000-8000-000000000401', ...input, data_devolucao: null, renovacoes: 0 };
const reservaValida = { id_aluno: ALUNO as string | null, id_livro: LIVRO as string | null, concluido: false };

// Casos compartilhados entre schema e HTTP: nenhuma entrada inválida deve abrir conexão.
const invalidos: unknown[] = [undefined, null, [], 'texto', {},
  ...Object.keys(input).map((campo) => Object.fromEntries(Object.entries(input).filter(([k]) => k !== campo))),
  ...['id_aluno', 'id_exemplar', 'reserva_id'].flatMap((campo) =>
    [null, 123, true, [], {}, '1', 'uuid-invalido'].map((valor) => ({ ...input, [campo]: valor }))),
  ...['data_inicio', 'data_limite'].flatMap((campo) =>
    [null, 123, true, [], {}, '', '2024-2-29', '2023-02-29', '1900-02-29',
      '2024-04-31', '2024-00-01', '2024-13-01', '2024-01-00', '0000-01-01',
      '2024-02-29T00:00:00Z', '29/02/2024', 'infinity'].map((valor) => ({ ...input, [campo]: valor }))),
  { ...input, data_limite: '2024-02-28' },
  ...['extra', 'renovacoes', 'data_devolucao', 'id', 'id_livro'].map((campo) => ({ ...input, [campo]: 0 })),
];

test('schema de criação aceita UUIDs e datas reais, reserva omitida e prazo igual ao início', () => {
  assert.deepEqual(criarEmprestimoSchema.parse(input), input);
  assert.deepEqual(criarEmprestimoSchema.parse({ ...input, reserva_id: RESERVA }), { ...input, reserva_id: RESERVA });
  for (const data of ['0001-01-01', '0099-12-31', '2000-02-29', '2024-02-29', '9999-12-31']) {
    assert.equal(criarEmprestimoSchema.safeParse({ ...input, data_inicio: data, data_limite: data }).success, true, data);
  }
  assert.deepEqual(criarEmprestimoSchema.parse({ ...input, id_aluno: ALUNO.toUpperCase() }), input);
});

test('schema de criação rejeita corpo incompleto, tipos errados, datas impossíveis e campos gerenciados', () => {
  for (const dados of invalidos) assert.equal(criarEmprestimoSchema.safeParse(dados).success, false, JSON.stringify(dados));
});

interface Cenario {
  aluno?: boolean;
  exemplar?: boolean;
  exemplarRemovido?: boolean;
  livro?: boolean;
  semLivro?: boolean;
  vinculoAlterado?: string | null;
  status?: string | null;
  ativo?: boolean;
  reserva?: typeof reservaValida | null;
  falhar?: RegExp;
  semEfeito?: RegExp;
}

function simularBanco(t: TestContext, cenario: Cenario = {}) {
  const consultas: Array<{ sql: string; valores: unknown[] }> = [];
  let estado = { emprestimos: [] as unknown[], status: cenario.status === undefined ? 'disponivel' : cenario.status,
    reserva: cenario.reserva === undefined ? { ...reservaValida } : cenario.reserva };
  let anterior = structuredClone(estado);
  let liberacoes = 0;
  const resultado = (rows: unknown[]) => ({ rows, rowCount: rows.length });
  const client = {
    async query(sql: string, valores: unknown[] = []) {
      sql = sql.trim().replace(/\s+/g, ' ');
      consultas.push({ sql, valores });
      if (cenario.falhar?.test(sql)) throw new Error('Falha SQL privada simulada');
      if (cenario.semEfeito?.test(sql)) return resultado([]);
      if (sql === 'BEGIN') { anterior = structuredClone(estado); return resultado([]); }
      if (sql === 'ROLLBACK') { estado = anterior; return resultado([]); }
      if (sql === 'COMMIT') return resultado([]);
      if (sql === 'SELECT id_livro FROM exemplares WHERE id = $1')
        return resultado(cenario.exemplar === false ? [] : [{ id_livro: cenario.semLivro ? null : LIVRO }]);
      if (sql.includes('FROM livros')) return resultado(cenario.livro === false ? [] : [{ id: LIVRO }]);
      if (sql.includes('FROM exemplares')) return resultado(cenario.exemplarRemovido ? [] : [{
        id_livro: 'vinculoAlterado' in cenario ? cenario.vinculoAlterado : LIVRO, status: estado.status,
      }]);
      if (sql.includes('FROM alunos')) return resultado(cenario.aluno === false ? [] : [{ id: ALUNO }]);
      if (sql.includes('FROM emprestimos')) return resultado(cenario.ativo ? [{}] : []);
      if (sql.includes('FROM reservas')) return resultado(estado.reserva ? [estado.reserva] : []);
      if (sql.startsWith('INSERT INTO emprestimos')) { estado.emprestimos.push(criado); return resultado([criado]); }
      if (sql.startsWith('UPDATE exemplares')) { estado.status = 'indisponivel'; return resultado([{}]); }
      if (sql.startsWith('UPDATE reservas')) { estado.reserva!.concluido = true; return resultado([{}]); }
      throw new Error(`Consulta inesperada no teste: ${sql}`);
    },
    release() { liberacoes++; },
  };
  const conexao = t.mock.method(pool, 'connect', async () => client as unknown as PoolClient);
  const foraTransacao = t.mock.method(pool, 'query', async () => { throw new Error('pool.query fora da transação'); });
  return { consultas, conexao, foraTransacao, get estado() { return estado; }, get liberacoes() { return liberacoes; } };
}

test('criação de empréstimos por HTTP com transação isolada e conexão liberada', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    const fechado = new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    server.closeAllConnections();
    await fechado;
  });
  await once(server, 'listening');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/biblioteca/emprestimos`;
  const post = (body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

  await t.test('dados inválidos retornam 400 sem consultar ou conectar ao banco', async (t) => {
    const banco = simularBanco(t);
    t.mock.method(console, 'error', () => {});
    for (const dados of invalidos) {
      const res = await post(dados);
      assert.equal(res.status, 400, JSON.stringify(dados));
      assert.equal(typeof await res.json(), 'string');
    }
    assert.equal(banco.conexao.mock.callCount(), 0);
    assert.equal(banco.foraTransacao.mock.callCount(), 0);
  });

  for (const comReserva of [false, true]) {
    await t.test(`cria ${comReserva ? 'com' : 'sem'} reserva, confirma commit e contrato de saída`, async (t) => {
      const banco = simularBanco(t);
      const body = { ...input, id_aluno: ALUNO.toUpperCase(), id_exemplar: EXEMPLAR.toUpperCase(),
        ...(comReserva ? { reserva_id: RESERVA.toUpperCase() } : {}) };
      const res = await post(body);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') ?? '', /^application\/json/);
      assert.deepEqual(await res.json(), criado);
      assert.deepEqual(banco.estado.emprestimos, [criado]);
      assert.equal(banco.estado.status, 'indisponivel');
      assert.equal(banco.estado.reserva?.concluido, comReserva);
      assert.equal(banco.consultas[0]?.sql, 'BEGIN');
      assert.equal(banco.consultas.at(-1)?.sql, 'COMMIT');
      assert.equal(banco.liberacoes, 1);
      assert.equal(banco.foraTransacao.mock.callCount(), 0);
      const bloqueios = banco.consultas.filter(({ sql }) => /FOR (UPDATE|KEY SHARE)/.test(sql));
      assert.ok(bloqueios[0]?.sql.includes('FROM livros'));
      assert.ok(bloqueios[1]?.sql.includes('FROM exemplares'));
      assert.ok(bloqueios[2]?.sql.includes('FROM alunos'));
      assert.equal(bloqueios.length, comReserva ? 4 : 3);
      assert.deepEqual(banco.consultas.find(({ sql }) => sql.startsWith('INSERT'))?.valores,
        [ALUNO, EXEMPLAR, input.data_inicio, input.data_limite]);
      assert.equal(banco.consultas.some(({ sql }) => sql.includes('reservas')), comReserva);
    });
  }

  const conflitos: Array<[string, Cenario, number, string]> = [
    ['aluno ausente', { aluno: false }, 404, 'Aluno não encontrado'],
    ['exemplar ausente', { exemplar: false }, 404, 'Exemplar não encontrado'],
    ['exemplar removido antes do bloqueio', { exemplarRemovido: true }, 404, 'Exemplar não encontrado'],
    ['livro removido antes do bloqueio', { livro: false }, 404, 'Livro não encontrado'],
    ['exemplar órfão', { semLivro: true }, 409, 'Exemplar sem livro vinculado'],
    ['vínculo alterado', { vinculoAlterado: OUTRO }, 409, 'O livro do exemplar foi alterado. Tente novamente.'],
    ['vínculo removido', { vinculoAlterado: null }, 409, 'O livro do exemplar foi alterado. Tente novamente.'],
    ['exemplar indisponível', { status: 'indisponivel' }, 409, 'Exemplar indisponível'],
    ['status ausente', { status: null }, 409, 'Exemplar indisponível'],
    ['status desconhecido', { status: 'emprestado' }, 409, 'Exemplar indisponível'],
    ['empréstimo ativo apesar do status disponível', { ativo: true }, 409, 'Exemplar já possui um empréstimo ativo'],
    ['reserva ausente', { reserva: null }, 404, 'Reserva não encontrada'],
    ['reserva de outra pessoa', { reserva: { ...reservaValida, id_aluno: OUTRO } }, 409, 'Reserva não pertence ao aluno informado'],
    ['reserva sem aluno', { reserva: { ...reservaValida, id_aluno: null } }, 409, 'Reserva não pertence ao aluno informado'],
    ['reserva de outro livro', { reserva: { ...reservaValida, id_livro: OUTRO } }, 409, 'Reserva não pertence ao livro do exemplar'],
    ['reserva sem livro', { reserva: { ...reservaValida, id_livro: null } }, 409, 'Reserva não pertence ao livro do exemplar'],
    ['reserva concluída', { reserva: { ...reservaValida, concluido: true } }, 409, 'Reserva já concluída'],
  ];
  for (const [nome, cenario, status, mensagem] of conflitos) {
    await t.test(`${nome}: rejeita sem escrita`, async (t) => {
      const banco = simularBanco(t, cenario);
      const antes = structuredClone(banco.estado);
      const res = await post({ ...input, reserva_id: RESERVA });
      assert.equal(res.status, status);
      assert.equal(await res.json(), mensagem);
      assert.deepEqual(banco.estado, antes);
      assert.ok(banco.consultas.every(({ sql }) => !/^(INSERT|UPDATE|DELETE)/.test(sql)));
      assert.equal(banco.consultas.at(-1)?.sql, 'COMMIT');
      assert.equal(banco.liberacoes, 1);
      assert.equal(banco.foraTransacao.mock.callCount(), 0);
    });
  }

  for (const falhar of [/^INSERT INTO emprestimos/, /^UPDATE exemplares/, /^UPDATE reservas/, /^COMMIT$/]) {
    await t.test(`falha em ${falhar}: rollback, conexão liberada e erro sem detalhes internos`, async (t) => {
      const banco = simularBanco(t, { falhar });
      const antes = structuredClone(banco.estado);
      const log = t.mock.method(console, 'error', () => {});
      const res = await post({ ...input, reserva_id: RESERVA });
      assert.equal(res.status, 500);
      assert.equal(await res.json(), 'Erro ao criar empréstimo. Verificar logs.');
      assert.deepEqual(banco.estado, antes);
      assert.equal(banco.consultas.at(-1)?.sql, 'ROLLBACK');
      assert.equal(banco.liberacoes, 1);
      assert.equal(log.mock.callCount(), 1);
    });
  }

  for (const semEfeito of [/^INSERT INTO emprestimos/, /^UPDATE exemplares/, /^UPDATE reservas/]) {
    await t.test(`escrita sem efeito em ${semEfeito} também exige rollback`, async (t) => {
      const banco = simularBanco(t, { semEfeito });
      const antes = structuredClone(banco.estado);
      t.mock.method(console, 'error', () => {});
      const res = await post({ ...input, reserva_id: RESERVA });
      assert.equal(res.status, 500);
      await res.json();
      assert.deepEqual(banco.estado, antes);
      assert.equal(banco.consultas.at(-1)?.sql, 'ROLLBACK');
      assert.equal(banco.liberacoes, 1);
    });
  }

  await t.test('falha ao abrir conexão retorna 500', async (t) => {
    t.mock.method(pool, 'connect', async () => { throw new Error('Conexão privada'); });
    t.mock.method(console, 'error', () => {});
    const res = await post(input);
    assert.equal(res.status, 500);
    assert.equal(await res.json(), 'Erro ao criar empréstimo. Verificar logs.');
  });
});
