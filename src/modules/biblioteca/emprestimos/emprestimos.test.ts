import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { app } from '../../../app.js';
import { pool } from '../../../config/db.js';
import { listarEmprestimos } from './emprestimos.queries.js';
import type { EmprestimoListado } from './emprestimos.queries.js';
import { listarEmprestimosQuerySchema } from './emprestimos.schemas.js';

const emprestimo: EmprestimoListado = {
  id: '00000000-0000-0000-0000-000000000001',
  id_aluno: '00000000-0000-0000-0000-000000000002',
  id_exemplar: '00000000-0000-0000-0000-000000000003',
  data_inicio: '2024-02-29',
  data_limite: '2024-03-10',
  data_devolucao: null,
  renovacoes: 0,
  usuario_nome: 'João Silva',
  livro_titulo: 'Dom Casmurro',
  exemplar_codigo: '9780000000001-1',
};

const historico: EmprestimoListado = {
  id: '00000000-0000-0000-0000-000000000004',
  id_aluno: null,
  id_exemplar: null,
  data_inicio: null,
  data_limite: null,
  data_devolucao: '2024-03-01',
  renovacoes: 2,
  usuario_nome: null,
  livro_titulo: null,
  exemplar_codigo: null,
};

test('schema de listagem aceita as duas ordenações e define início como padrão', () => {
  assert.deepEqual(listarEmprestimosQuerySchema.parse({}), { ordenarPor: 'inicio' });
  for (const ordenarPor of ['inicio', 'devolucao']) {
    assert.deepEqual(listarEmprestimosQuerySchema.parse({ ordenarPor }), { ordenarPor });
  }
});

test('schema rejeita valor inválido, repetido, tipos inesperados e campos desconhecidos', () => {
  for (const ordenarPor of [
    '', 'qualquer', 'INICIO', 'inicio DESC; DROP TABLE emprestimos',
    ['inicio', 'devolucao'], ['inicio', 'inicio'], ['inicio'],
    { valor: 'inicio' }, null, 1, true,
  ]) {
    assert.equal(listarEmprestimosQuerySchema.safeParse({ ordenarPor }).success, false);
  }
  assert.equal(listarEmprestimosQuerySchema.safeParse({ extra: 'x' }).success, false);
});

// Subtestes sequenciais: cada contexto restaura seus próprios mocks do pool.
// A ordenação efetiva e o SQL são verificados separadamente em PostgreSQL real.
test('listagem de empréstimos por HTTP no prefixo registrado em app.ts', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    const fechado = new Promise<void>((resolve, reject) => {
      server.close((err) => err ? reject(err) : resolve());
    });
    server.closeAllConnections();
    await fechado;
  });
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = `${baseUrl}/api/biblioteca/emprestimos`;

  await t.test('banco vazio retorna 200, JSON e lista vazia', async (t) => {
    const consulta = t.mock.method(pool, 'query', async () => ({ rows: [], rowCount: 0 }));
    const res = await fetch(url);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /^application\/json/);
    assert.deepEqual(await res.json(), []);
    assert.equal(consulta.mock.callCount(), 1);
  });

  await t.test('lista preenchida mantém o contrato, UUIDs, datas e campos nulos', async (t) => {
    t.mock.method(pool, 'query', async () => ({ rows: [emprestimo, historico], rowCount: 2 }));
    const res = await fetch(url);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), [emprestimo, historico]);
  });

  await t.test('cada ordenação seleciona apenas seu fragmento SQL fixo', async (t) => {
    const consultas: string[] = [];
    t.mock.method(pool, 'query', async (sql: string) => {
      consultas.push(sql);
      return { rows: [], rowCount: 0 };
    });
    for (const suffix of ['', '?ordenarPor=inicio', '?ordenarPor=devolucao']) {
      const res = await fetch(url + suffix);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), []);
    }
    assert.match(consultas[0]!, /ORDER BY em\.data_inicio DESC NULLS LAST, em\.id ASC/);
    assert.equal(consultas[0], consultas[1]);
    assert.match(consultas[2]!, /ORDER BY em\.data_devolucao DESC NULLS LAST, em\.id ASC/);
    // O padrão da query também serve a chamadas internas sem argumento.
    await listarEmprestimos();
    assert.equal(consultas[3], consultas[0]);
  });

  await t.test('consultas inválidas retornam 400 sem acessar o banco', async (t) => {
    const consulta = t.mock.method(pool, 'query', async () => {
      throw new Error('Não deve consultar o banco');
    });
    const casos = [
      '?ordenarPor=qualquer', '?ordenarPor=', '?ordenarPor',
      '?ordenarPor=inicio&ordenarPor=devolucao',
      '?ordenarPor=inicio&ordenarPor=inicio',
      '?ordenarPor[]=inicio', '?ordenarPor[chave]=inicio',
      '?ordenarPor=1', '?ordenarPor=null', '?extra=x',
      `?ordenarPor=${encodeURIComponent('inicio DESC; DROP TABLE emprestimos')}`,
    ];
    for (const suffix of casos) {
      const res = await fetch(url + suffix);
      assert.equal(res.status, 400, suffix);
      assert.equal(
        await res.json(),
        'Consulta de empréstimos inválida: use apenas ordenarPor=inicio ou ordenarPor=devolucao',
      );
    }
    assert.equal(consulta.mock.callCount(), 0);
  });

  await t.test('falha inesperada retorna 500 como string sem expor detalhes do banco', async (t) => {
    const erro = new Error('SQL e credenciais privados');
    t.mock.method(pool, 'query', async () => { throw erro; });
    const log = t.mock.method(console, 'error', () => {});
    const res = await fetch(url);
    assert.equal(res.status, 500);
    assert.equal(await res.json(), 'Erro ao buscar empréstimos. Verificar logs.');
    assert.equal(log.mock.callCount(), 1);
    assert.equal(log.mock.calls[0]!.arguments[1], erro);
  });

  await t.test('health check mantém a resposta esperada', async () => {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.equal(await health.text(), 'OK');
  });

  await t.test('ações rejeitam ID e corpo inválidos sem abrir conexão', async (t) => {
    const conectar = t.mock.method(pool, 'connect', async () => {
      throw new Error('Não deve conectar ao banco');
    });
    for (const [method, sufixo] of [['DELETE', ''], ['POST', '/renovar'], ['POST', '/devolver']] as const) {
      const invalido = await fetch(`${url}/id-invalido${sufixo}`, { method });
      assert.equal(invalido.status, 400);
      assert.equal(await invalido.json(), 'ID do empréstimo inválido');

      for (const [tipo, body] of [
        ['application/json', '{"data_devolucao":"2026-11-06"}'],
        ['application/json', '[]'],
        ['text/plain', 'dados'],
      ] as const) {
        const resposta = await fetch(`${url}/${emprestimo.id}${sufixo}`, {
          method, headers: { 'Content-Type': tipo }, body,
        });
        assert.equal(resposta.status, 400);
        assert.equal(await resposta.json(), 'A ação não aceita campos no corpo da requisição');
      }
    }
    assert.equal(conectar.mock.callCount(), 0);
  });
});
