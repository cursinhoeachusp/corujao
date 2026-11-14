import type { Request, Response } from 'express';
import * as queries from './penalidade.queries.js';
import { idSchema } from './penalidade.schemas.js';

function responderErro(res: Response, status: number, message: string) {
  return res.status(status).json(message);
}

function responderErroBanco(res: Response, err: unknown, message: string) {
  console.error('Biblioteca database erro', err);
  return responderErro(res, 500, message);
}

function validarId(req: Request, res: Response) {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    responderErro(res, 400, 'ID da penalidade inválido');
    return null;
  }
  return id.data;
}

export async function listarPenalidades(_req: Request, res: Response) {
  try {
    const result = await queries.listarPenalidades();
    return res.json(result);
  } catch (err) {
    return responderErroBanco(res, err, 'Erro ao buscar penalidades.');
  }
}

export async function excluirPenalidade(req: Request, res: Response) {
  const id = validarId(req, res);
  if (!id) return;

  try {
    const removido = await queries.excluirPenalidade(id);
    if (!removido) return responderErro(res, 404, 'Penalidade não encontrada');
    
    return res.json({ message: 'Penalidade removida com sucesso' });
  } catch (err) {
    return responderErroBanco(res, err, 'Erro ao remover penalidade. Verificar logs.');
  }
}

export async function marcarCumprida(req: Request, res: Response) {
  const id = validarId(req, res);
  if (!id) return;

  try {
    const result = await queries.marcarComoCumprida(id);
    if (!result) return responderErro(res, 404, 'Penalidade não encontrada');
    
    return res.json(result);
  } catch (err) {
    return responderErroBanco(res, err, 'Erro ao atualizar penalidade. Verificar logs.');
  }
}