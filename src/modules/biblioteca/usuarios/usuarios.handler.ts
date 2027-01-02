import type { Request, Response } from 'express';
import * as queries from './usuarios.queries.js';
import { atrasadosSchema, buscaSchema, idSchema } from './usuarios.schemas.js';

function responderErro(res: Response, status: number, message: string) {
  return res.status(status).json(message);
}

function responderErroBanco(res: Response, err: unknown, message: string) {
  console.error('Biblioteca database error', err);
  return responderErro(res, 500, message);
}

function validarId(req: Request, res: Response): string | null {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    responderErro(res, 400, 'id do usuário inválido');
    return null;
  }
  return id.data;
}

export async function listarUsuarios(req: Request, res: Response) {
  let termoBusca: string | undefined;
  if (req.query.q !== undefined) {
    const q = buscaSchema.safeParse(req.query.q);
    if (!q.success) {
      return responderErro(res, 400, 'o parâmetro q deve ser um texto não vazio');
    }
    termoBusca = q.data;
  }

  let apenasAtrasados = false;
  if (req.query.atrasados !== undefined) {
    const atrasados = atrasadosSchema.safeParse(req.query.atrasados);
    if (!atrasados.success) {
      return responderErro(res, 400, 'o parâmetro atrasados deve ser true ou false');
    }
    apenasAtrasados = atrasados.data;
  }

  try {
    if (apenasAtrasados) {
      return res.json(await queries.listarUsuariosAtrasados(termoBusca));
    }
    if (termoBusca !== undefined) {
      return res.json(await queries.buscarUsuarios(termoBusca));
    }
    return res.json(await queries.listarUsuarios());
  } catch (err) {
    return responderErroBanco(res, err, 'Erro ao buscar usuários. Verificar logs.');
  }
}

export async function buscarUsuarioPorId(req: Request, res: Response) {
  const id = validarId(req, res);
  if (!id) return;

  try {
    const usuario = await queries.buscarUsuarioPorId(id);
    return usuario ? res.json(usuario) : responderErro(res, 404, 'Usuário não encontrado');
  } catch (err) {
    return responderErroBanco(res, err, 'Erro ao buscar usuário. Verificar logs.');
  }
}

export async function buscarResumoUsuario(req: Request, res: Response) {
  const id = validarId(req, res);
  if (!id) return;

  try {
    const resumo = await queries.buscarResumoUsuario(id);
    return resumo ? res.json(resumo) : responderErro(res, 404, 'Usuário não encontrado');
  } catch (err) {
    return responderErroBanco(res, err, 'Erro ao buscar resumo do usuário. Verificar logs.');
  }
}
