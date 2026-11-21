import type { NextFunction, Request, Response } from 'express';
import * as queries from './auth.queries.js';
import { origemApp } from './auth.config.js';
import { verificarTokenAcesso, type UsuarioSessao } from './auth.tokens.js';

declare global {
  namespace Express {
    interface Locals {
      usuarioAutenticado?: UsuarioSessao;
      sessaoAutenticada?: { idUsuario: string; idSessao: string };
    }
  }
}

function responderErro(res: Response, status: number, mensagem: string) {
  return res.status(status).json({ erro: mensagem });
}

export function protegerOrigem(req: Request, res: Response, next: NextFunction) {
  const origem = req.get('origin');
  if (!origem || origem === origemApp) return next();
  return responderErro(res, 403, 'Origem não permitida');
}

export async function exigirAutenticacao(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  const token = _req.cookies?.corujao_acesso as string | undefined;
  const claims = token ? verificarTokenAcesso(token) : null;
  if (!claims) return responderErro(res, 401, 'Sessão inválida');
  if (!await queries.sessaoAtiva(claims.idSessao, claims.idUsuario)) {
    return responderErro(res, 401, 'Sessão inválida');
  }
  res.locals.sessaoAutenticada = { idUsuario: claims.idUsuario, idSessao: claims.idSessao };
  res.locals.usuarioAutenticado = {
    id: claims.idUsuario, nome: claims.nome, imagem: claims.imagem, perfis: claims.perfis,
  };
  return next();
}

export function exigirPerfil(...perfisPermitidos: string[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!res.locals.usuarioAutenticado) return responderErro(res, 401, 'Sessão inválida');
    if (!res.locals.usuarioAutenticado.perfis.some((perfil) => perfisPermitidos.includes(perfil))) {
      return responderErro(res, 403, 'Perfil insuficiente');
    }
    return next();
  };
}
