import type { NextFunction, Request, Response } from 'express';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import * as queries from './livros.queries.js';

const fields = ['id', 'created_at', 'isbn', 'autor', 'titulo', 'editora', 'edicao', 'categoria'] as const;
export const bookSchema = z.strictObject({
  isbn: z.string().min(1),
  titulo: z.string().min(1),
  autor: z.string().min(1),
  editora: z.string().optional(),
  edicao: z.string().optional(),
  categoria: z.string().optional(),
});
const quantitySchema = z.number().int().nonnegative();
export const createBookSchema = bookSchema.extend({ quantidade_exemplares: quantitySchema.default(0) });
export const idSchema = z.guid();
export const fieldsSchema = z.string()
  .transform((value) => value.split(',').map((field) => field.trim()).filter(Boolean))
  .pipe(z.array(z.enum(fields)).min(1));
const csvHeader = ['isbn', 'titulo', 'editora', 'edicao', 'categoria', 'autores', 'quantidade_exemplares'];
const csvQuantitySchema = z.string().regex(/^\d+$/).transform(Number);

export type LivroInput = z.infer<typeof bookSchema>;
export type CSVLivro = z.infer<typeof createBookSchema>;

export function lerCSVImportacao(buffer: Buffer): { rows: CSVLivro[] } | { error: string } {
  let records: string[][];
  try { records = parse(buffer, { bom: true, skip_empty_lines: true }) as string[][]; }
  catch { return { error: 'arquivo CSV inválido' }; }
  if (records.length === 0) return { error: 'o arquivo CSV está vazio' };
  if (records[0]!.length !== 7 || records[0]!.some((value, i) => value.trim() !== csvHeader[i]))
    return { error: 'cabeçalho CSV inválido: esperado isbn,titulo,editora,edicao,categoria,autores,quantidade_exemplares' };

  const rows: CSVLivro[] = [];
  for (let i = 1; i < records.length; i++) {
    const line = i + 1;
    const row = records[i]!;
    if (row.length !== 7) return { error: `linha ${line} do CSV incompleta: esperadas 7 colunas` };
    const [isbn = '', titulo = '', editora = '', edicao = '', categoria = '', autor = '', rawQuantity = ''] =
      row.map((value) => value.trim());
    const quantity = csvQuantitySchema.safeParse(rawQuantity);
    const book = createBookSchema.safeParse({
      isbn, titulo, autor, editora, edicao, categoria,
      quantidade_exemplares: quantity.success ? quantity.data : rawQuantity,
    });
    if (!book.success)
      return { error: `linha ${line} do CSV inválida: verifique isbn, titulo, autores e quantidade_exemplares` };
    rows.push(book.data);
  }
  return { rows };
}

function responderErro(res: Response, status: number, message: string) { return res.status(status).json(message); }
function responderErroBanco(res: Response, err: unknown, message: string) {
  console.error('Biblioteca database error', err);
  return responderErro(res, 500, message);
}
function validarId(req: Request, res: Response) {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    responderErro(res, 400, 'id do livro inválido');
    return null;
  }
  return id.data;
}
function isbnDuplicado(err: unknown) {
  return !!err && typeof err === 'object' && 'code' in err && err.code === '23505';
}

export async function listarLivros(req: Request, res: Response) {
  let projection: string[] | undefined;
  const value = req.query.fields;
  if (value !== undefined && value !== '') {
    const result = fieldsSchema.safeParse(value);
    if (!result.success) return responderErro(res, 400, 'campo inválido em fields');
    projection = result.data;
  }
  try { return res.json(await queries.listarLivros(projection)); }
  catch (err) { return responderErroBanco(res, err, 'Erro ao buscar livros. Verificar logs.'); }
}

export async function buscarLivroPorISBN(req: Request<{ isbn: string }>, res: Response) {
  try {
    const result = await queries.buscarLivroPorISBN(req.params.isbn);
    return result ? res.json(result) : responderErro(res, 404, 'Livro não encontrado');
  } catch (err) { return responderErroBanco(res, err, 'Erro ao buscar livro. Verificar logs.'); }
}

export async function criarLivro(req: Request, res: Response) {
  const input = createBookSchema.safeParse(req.body);
  if (!input.success) return responderErro(res, 400, 'Dados do livro inválidos');
  try { return res.json(await queries.criarLivro(input.data, input.data.quantidade_exemplares)); }
  catch (err) {
    if (isbnDuplicado(err)) return responderErro(res, 409, 'Já existe um livro cadastrado com esse ISBN');
    return responderErroBanco(res, err, 'Erro ao adicionar livro. Verificar logs.');
  }
}

export async function importarLivros(req: Request, res: Response) {
  if (!req.file) return responderErro(res, 400, 'o campo arquivo é obrigatório');
  const parsed = lerCSVImportacao(req.file.buffer);
  if ('error' in parsed) return responderErro(res, 400, parsed.error);
  try {
    await queries.importarLivros(parsed.rows);
    return res.json({ message: 'Importacao concluida com sucesso' });
  } catch (err) { return responderErroBanco(res, err, 'Erro durante importação. Verificar logs.'); }
}

export async function atualizarLivro(req: Request, res: Response) {
  const id = validarId(req, res); if (!id) return;
  const input = bookSchema.safeParse(req.body);
  if (!input.success) return responderErro(res, 400, 'Dados do livro inválidos');
  try {
    const result = await queries.atualizarLivro(id, input.data);
    return result ? res.json(result) : responderErro(res, 404, 'Livro não encontrado');
  } catch (err) {
    if (isbnDuplicado(err)) return responderErro(res, 409, 'Já existe um livro cadastrado com esse ISBN');
    return responderErroBanco(res, err, 'Erro ao atualizar livro. Verificar logs.');
  }
}

export async function excluirLivro(req: Request, res: Response) {
  const id = validarId(req, res); if (!id) return;
  try {
    const result = await queries.excluirLivro(id);
    if (result === 'nao_encontrado') return responderErro(res, 404, 'Livro não encontrado');
    if (result === 'emprestimo_ativo') return responderErro(res, 409, 'Este livro possui exemplares com empréstimos ativos.');
    return res.json({ message: 'Livro removido com sucesso' });
  } catch (err) { return responderErroBanco(res, err, 'Erro ao remover livro. Verificar logs.'); }
}

export function tratarErroUpload(err: unknown, _req: Request, res: Response, next: NextFunction) {
  if (!err) return next();
  if (err instanceof Error && 'code' in err && err.code === 'LIMIT_FILE_SIZE')
    return responderErro(res, 413, 'arquivo CSV excede o limite de 5 MB');
  if (err instanceof Error && 'code' in err && err.code === 'LIMIT_UNEXPECTED_FILE')
    return responderErro(res, 400, 'o campo arquivo é obrigatório');
  return next(err);
}
