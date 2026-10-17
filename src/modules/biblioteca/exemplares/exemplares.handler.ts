import type { Request, Response } from 'express';
import { z } from 'zod';
import * as queries from './exemplares.queries.js';

export const addCopiesSchema = z.strictObject({ quantidade: z.number().int().positive() });
export const statusSchema = z.enum(['disponivel', 'indisponivel']);
export const idSchema = z.guid();

function responderErro(res: Response, status: number, message: string) { return res.status(status).json(message); }
function responderErroBanco(res: Response, err: unknown, message: string) {
  console.error('Biblioteca database error', err);
  return responderErro(res, 500, message);
}
function validarId(req: Request, res: Response, entity: 'livro' | 'exemplar') {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    responderErro(res, 400, `id do ${entity} inválido`);
    return null;
  }
  return id.data;
}

export async function listarExemplares(req: Request, res: Response) {
  const id = validarId(req, res, 'livro'); if (!id) return;
  const status = statusSchema.safeParse(req.query.status);
  if (!status.success) return responderErro(res, 400, 'o parâmetro status deve ser disponivel ou indisponivel');
  try {
    const result = await queries.listarExemplares(id, status.data);
    return result ? res.json(result) : responderErro(res, 404, 'Livro não encontrado');
  } catch (err) { return responderErroBanco(res, err, 'Erro ao buscar exemplares. Verificar logs.'); }
}

export async function adicionarExemplares(req: Request, res: Response) {
  const id = validarId(req, res, 'livro'); if (!id) return;
  const input = addCopiesSchema.safeParse(req.body);
  if (!input.success) return responderErro(res, 400, 'quantidade deve ser um inteiro positivo');
  try {
    const result = await queries.adicionarExemplares(id, input.data.quantidade);
    if (!result) return responderErro(res, 404, 'Livro não encontrado');
    return res.json({ message: 'Exemplar adicionado com sucesso', exemplares: result });
  } catch (err) { return responderErroBanco(res, err, 'Erro ao adicionar exemplar. Verificar logs.'); }
}

export async function excluirExemplar(req: Request, res: Response) {
  const id = validarId(req, res, 'exemplar'); if (!id) return;
  try {
    const result = await queries.excluirExemplar(id);
    if (result === 'nao_encontrado') return responderErro(res, 404, 'Exemplar não encontrado');
    if (result === 'emprestimo_ativo') return responderErro(res, 409, 'Este exemplar possui um empréstimo ativo.');
    return res.json({ message: 'Exemplar removido com sucesso' });
  } catch (err) { return responderErroBanco(res, err, 'Erro ao remover exemplar. Verificar logs.'); }
}
