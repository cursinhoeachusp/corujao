import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import { app } from '../../../app.js';
import { excluirLivro, listarLivros, lerCSVImportacao } from './livros.handler.js';
import { bookSchema, createBookSchema, fieldsSchema, idSchema } from './livros.schemas.js';

const header = 'isbn,titulo,editora,edicao,categoria,autores,quantidade_exemplares';

test('livros and exemplares routers preserve all nine biblioteca routes', () => {
  const stack = (app as unknown as { router: { stack: any[] } }).router.stack;
  const livrosMount = stack.find((layer) => layer.name === 'router' && layer.match('/api/biblioteca/livros'));
  const exemplaresMount = stack.find((layer) => layer.name === 'router' && layer.match('/api/biblioteca/exemplares'));
  assert.ok(livrosMount);
  assert.ok(exemplaresMount);
  const livrosRoutes = livrosMount.handle.stack.filter((layer: any) => layer.route)
    .map((layer: any) => `${Object.keys(layer.route.methods)[0]} ${layer.route.path}`);
  const exemplaresRoutes = exemplaresMount.handle.stack.filter((layer: any) => layer.route)
    .map((layer: any) => `${Object.keys(layer.route.methods)[0]} ${layer.route.path}`);
  assert.deepEqual(livrosRoutes, [
    'get /', 'get /isbn/:isbn', 'post /', 'post /import', 'put /:id', 'delete /:id',
    'get /:id/exemplares', 'post /:id/exemplares',
  ]);
  assert.deepEqual(exemplaresRoutes, ['delete /:id']);
});

test('request validation returns JSON string errors without a database connection', async () => {
  let status = 200;
  let body: unknown;
  const res = {
    status(code: number) { status = code; return this; },
    json(value: unknown) { body = value; return this; },
  } as unknown as Response;
  await listarLivros({ query: { fields: 'id; DROP TABLE livros' } } as unknown as Request, res);
  assert.equal(status, 400);
  assert.equal(typeof body, 'string');
  await excluirLivro({ params: { id: 'not-a-uuid' } } as unknown as Request, res);
  assert.equal(status, 400);
});

test('book schemas require text fields and reject unknown properties', () => {
  const valid = { isbn: '1', titulo: 'Book', autor: 'Author' };
  assert.equal(bookSchema.safeParse(valid).success, true);
  assert.equal(bookSchema.safeParse({ ...valid, titulo: 2 }).success, false);
  assert.equal(bookSchema.safeParse({ ...valid, extra: true }).success, false);
  assert.equal(bookSchema.safeParse({ ...valid, quantidade_exemplares: 2 }).success, false);
});

test('creation defaults quantity to zero and accepts only nonnegative safe integers', () => {
  const book = { isbn: '1', titulo: 'Book', autor: 'Author' };
  assert.equal(createBookSchema.parse(book).quantidade_exemplares, 0);
  for (const quantity of [-1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(createBookSchema.safeParse({ ...book, quantidade_exemplares: quantity }).success, false);
  }
  assert.equal(createBookSchema.safeParse({ ...book, quantidade_exemplares: 2 }).success, true);
});

test('book ID and fields schemas enforce the route and projection contracts', () => {
  assert.equal(idSchema.safeParse('00000000-0000-0000-0000-000000000000').success, true);
  assert.equal(idSchema.safeParse('not-a-guid').success, false);
  assert.deepEqual(fieldsSchema.parse('id, titulo'), ['id', 'titulo']);
  assert.equal(fieldsSchema.safeParse('id; DROP TABLE livros').success, false);
});

test('CSV import keeps quoted commas and maps autores to autor', () => {
  const parsed = lerCSVImportacao(Buffer.from(`${header}\n1,"Título, volume 2",Editora,2,Ficção,"Pessoa A, Pessoa B",3`));
  assert.ok('rows' in parsed);
  assert.deepEqual(parsed.rows[0], {
    isbn: '1', titulo: 'Título, volume 2', editora: 'Editora', edicao: '2', categoria: 'Ficção',
    autor: 'Pessoa A, Pessoa B', quantidade_exemplares: 3,
  });
});

test('CSV import distinguishes an empty file from a header-only file', () => {
  assert.deepEqual(lerCSVImportacao(Buffer.alloc(0)), { error: 'o arquivo CSV está vazio' });
  assert.deepEqual(lerCSVImportacao(Buffer.from(header)), { rows: [] });
});

test('CSV import reports invalid rows by file line number', () => {
  const parsed = lerCSVImportacao(Buffer.from(`${header}\n1,Book,,,Fiction,Author,2\n2,Other,,,Fiction,,-1`));
  assert.deepEqual(parsed, { error: 'linha 3 do CSV inválida: verifique isbn, titulo, autores e quantidade_exemplares' });
});

test('CSV import validates the established header', () => {
  assert.deepEqual(lerCSVImportacao(Buffer.from('isbn,title,editora,edicao,categoria,autores,quantidade_exemplares')),
    { error: 'cabeçalho CSV inválido: esperado isbn,titulo,editora,edicao,categoria,autores,quantidade_exemplares' });
});
