import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acaoEmprestimoBodySchema,
  criarEmprestimoSchema,
  emprestimoParamsSchema,
  listarEmprestimosQuerySchema,
} from './emprestimos.schemas.js';

const entrada = {
  id_aluno: 'f2000000-0000-4000-8000-000000000101',
  id_exemplar: 'f2000000-0000-4000-8000-000000000301',
  data_inicio: '2024-02-29',
  data_limite: '2024-03-10',
};

test('criação aceita UUIDs, reserva opcional e datas válidas de calendário', () => {
  assert.deepEqual(criarEmprestimoSchema.parse(entrada), entrada);
  assert.deepEqual(
    criarEmprestimoSchema.parse({ ...entrada, reserva_id: 'f2000000-0000-4000-8000-000000000501' }),
    { ...entrada, reserva_id: 'f2000000-0000-4000-8000-000000000501' },
  );
  assert.deepEqual(
    criarEmprestimoSchema.parse({ ...entrada, id_aluno: entrada.id_aluno.toUpperCase() }),
    entrada,
  );
  for (const data of ['0001-01-01', '0099-12-31', '2000-02-29', '2024-02-29', '9999-12-31']) {
    assert.equal(
      criarEmprestimoSchema.safeParse({ ...entrada, data_inicio: data, data_limite: data }).success,
      true,
      data,
    );
  }
});

test('criação rejeita entradas incompletas, tipos errados, datas impossíveis e campos extras', () => {
  for (const campo of Object.keys(entrada)) {
    const incompleta = Object.fromEntries(Object.entries(entrada).filter(([chave]) => chave !== campo));
    assert.equal(criarEmprestimoSchema.safeParse(incompleta).success, false, campo);
  }
  for (const valor of [null, 123, true, [], {}, '1', 'uuid-invalido']) {
    for (const campo of ['id_aluno', 'id_exemplar', 'reserva_id']) {
      assert.equal(criarEmprestimoSchema.safeParse({ ...entrada, [campo]: valor }).success, false,
        `${campo}: ${JSON.stringify(valor)}`);
    }
  }
  for (const data of [null, 123, true, [], {}, '', '2024-2-29', '2023-02-29', '1900-02-29',
    '2024-04-31', '2024-00-01', '2024-13-01', '2024-01-00', '0000-01-01',
    '2024-02-29T00:00:00Z', '29/02/2024', 'infinity']) {
    for (const campo of ['data_inicio', 'data_limite']) {
      assert.equal(criarEmprestimoSchema.safeParse({ ...entrada, [campo]: data }).success, false,
        `${campo}: ${JSON.stringify(data)}`);
    }
  }
  assert.equal(criarEmprestimoSchema.safeParse({ ...entrada, data_limite: '2024-02-28' }).success, false);
  assert.equal(criarEmprestimoSchema.safeParse({ ...entrada, reserva_id: null }).success, false);
  for (const campo of ['extra', 'renovacoes', 'data_devolucao', 'id', 'id_livro']) {
    assert.equal(criarEmprestimoSchema.safeParse({ ...entrada, [campo]: 0 }).success, false, campo);
  }
});

test('listagem aceita as ordenações permitidas e usa início como padrão', () => {
  assert.deepEqual(listarEmprestimosQuerySchema.parse({}), { ordenarPor: 'inicio' });
  for (const ordenarPor of ['inicio', 'devolucao']) {
    assert.deepEqual(listarEmprestimosQuerySchema.parse({ ordenarPor }), { ordenarPor });
  }
});

test('listagem rejeita parâmetros inválidos, repetidos ou desconhecidos', () => {
  for (const ordenarPor of [
    '', 'qualquer', 'INICIO', 'inicio DESC; DROP TABLE emprestimos',
    ['inicio', 'devolucao'], ['inicio', 'inicio'], ['inicio'],
    { valor: 'inicio' }, null, 1, true,
  ]) {
    assert.equal(listarEmprestimosQuerySchema.safeParse({ ordenarPor }).success, false,
      JSON.stringify(ordenarPor));
  }
  assert.equal(listarEmprestimosQuerySchema.safeParse({ extra: 'x' }).success, false);
});

test('ações aceitam UUID canônico e normalizam letras maiúsculas', () => {
  const id = 'f2000000-0000-4000-8000-000000000401';
  assert.deepEqual(emprestimoParamsSchema.parse({ id: id.toUpperCase() }), { id });
});

test('ações aceitam corpo ausente ou objeto vazio e rejeitam dados extras', () => {
  assert.equal(acaoEmprestimoBodySchema.safeParse(undefined).success, true);
  assert.deepEqual(acaoEmprestimoBodySchema.parse({}), {});
  for (const corpo of [null, [], 'texto', { data_devolucao: '2026-11-06' }, { extra: true }]) {
    assert.equal(acaoEmprestimoBodySchema.safeParse(corpo).success, false, JSON.stringify(corpo));
  }
});

test('ações rejeitam IDs inválidos', () => {
  for (const id of ['', 'uuid-invalido', 1, null, [], {}]) {
    assert.equal(emprestimoParamsSchema.safeParse({ id }).success, false, JSON.stringify(id));
  }
});
