import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { pool } from '../../../config/db.js';
import { excluirExemplar } from './exemplares.handler.js';
import { addCopiesSchema, idSchema, statusSchema } from './exemplares.schemas.js';
import { adicionarExemplares } from './exemplares.queries.js';

function substituirConexao(codigosIniciais: Array<string | null>, falharNaInsercao?: number) {
  const conectarOriginal = pool.connect;
  let codigos = [...codigosIniciais];
  let estadoInicial: Array<string | null> = [];
  let numeroInsercoes = 0;
  let liberado = false;
  const consultas: string[] = [];
  const parametrosInsercoes: unknown[][] = [];
  const cliente = {
    async query(sql: string, valores: unknown[] = []) {
      const consulta = sql.trim().replace(/\s+/g, ' ');
      consultas.push(consulta);
      if (consulta === 'BEGIN') estadoInicial = [...codigos];
      if (consulta === 'ROLLBACK') codigos = [...estadoInicial];
      if (consulta === 'SELECT isbn FROM livros WHERE id = $1 FOR UPDATE')
        return { rows: [{ isbn: 'ISBN-55' }], rowCount: 1 };
      if (consulta === 'SELECT codigo FROM exemplares WHERE id_livro = $1')
        return { rows: codigos.map((codigo) => ({ codigo })), rowCount: codigos.length };
      if (consulta.startsWith('INSERT INTO exemplares')) {
        numeroInsercoes++;
        parametrosInsercoes.push(valores);
        if (numeroInsercoes === falharNaInsercao) throw new Error('insert failed');
        const codigo = String(valores[1]);
        codigos.push(codigo);
        return {
          rows: [{ id: `exemplar-${numeroInsercoes}`, codigo, status_disponibilidade: true }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
    release() { liberado = true; },
  };
  (pool as any).connect = async () => cliente as unknown as PoolClient;
  return {
    consultas,
    parametrosInsercoes,
    get codigos() { return codigos; },
    get liberado() { return liberado; },
    restaurar() { pool.connect = conectarOriginal; },
  };
}

test('copy quantity, ID, and availability status schemas preserve their contracts', () => {
  assert.equal(addCopiesSchema.safeParse({ quantidade: 1 }).success, true);
  for (const quantity of [0, -1, 1.2, '1'])
    assert.equal(addCopiesSchema.safeParse({ quantidade: quantity }).success, false);
  assert.equal(idSchema.safeParse('00000000-0000-0000-0000-000000000000').success, true);
  assert.equal(idSchema.safeParse('not-a-guid').success, false);
  assert.equal(statusSchema.safeParse('disponivel').success, true);
  assert.equal(statusSchema.safeParse('indisponivel').success, true);
  assert.equal(statusSchema.safeParse('emprestado').success, false);
});

test('invalid exemplar UUID returns a client error without querying the database', async () => {
  let status = 200;
  let body: unknown;
  const res = {
    status(code: number) { status = code; return this; },
    json(value: unknown) { body = value; return this; },
  } as unknown as Response;
  await excluirExemplar({ params: { id: 'bad-id' } } as unknown as Request, res);
  assert.equal(status, 400);
  assert.equal(body, 'id do exemplar inválido');
});

test('adding copies to an empty book starts at one and inserts each copy as available', async () => {
  const banco = substituirConexao([]);
  try {
    const exemplares = await adicionarExemplares('livro-1', 2);
    assert.deepEqual(exemplares?.map(({ codigo }) => codigo), ['ISBN-55-1', 'ISBN-55-2']);
    assert.ok(exemplares?.every(({ status_disponibilidade }) => status_disponibilidade));
    assert.deepEqual(banco.parametrosInsercoes, [['livro-1', 'ISBN-55-1'], ['livro-1', 'ISBN-55-2']]);
    assert.ok(banco.consultas.every((sql) => !sql.includes('generate_series')));
    assert.ok(banco.consultas.some((sql) => sql.includes("VALUES ($1, $2, 'disponivel')")));
    assert.equal(banco.consultas[1], 'SELECT isbn FROM livros WHERE id = $1 FOR UPDATE');
    assert.equal(banco.consultas.at(-1), 'COMMIT');
    assert.equal(banco.liberado, true);
  } finally { banco.restaurar(); }
});

test('copy numbering uses the highest numeric suffix across gaps and repeated additions', async () => {
  const banco = substituirConexao(['ISBN-55-1', 'ISBN-55-3', 'ISBN-55-abc', 'ISBN-55-4x', null]);
  try {
    const primeiraAdicao = await adicionarExemplares('livro-1', 2);
    const segundaAdicao = await adicionarExemplares('livro-1', 1);
    assert.deepEqual(primeiraAdicao?.map(({ codigo }) => codigo), ['ISBN-55-4', 'ISBN-55-5']);
    assert.deepEqual(segundaAdicao?.map(({ codigo }) => codigo), ['ISBN-55-6']);
  } finally { banco.restaurar(); }
});

test('failed copy insertion rolls back the transaction and releases the client', async () => {
  const banco = substituirConexao([], 2);
  try {
    await assert.rejects(adicionarExemplares('livro-1', 3), /insert failed/);
    assert.deepEqual(banco.codigos, []);
    assert.ok(banco.consultas.includes('ROLLBACK'));
    assert.equal(banco.consultas.at(-1), 'ROLLBACK');
    assert.equal(banco.liberado, true);
  } finally { banco.restaurar(); }
});
