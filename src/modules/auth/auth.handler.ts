import argon2 from 'argon2';
import type { Request, Response } from 'express';
import * as queries from './auth.queries.js';
import { cookieSegura, duracaoAcessoSegundos } from './auth.config.js';
import { corpoVazioSchema, loginSchema, tokenAtualizacaoSchema } from './auth.schemas.js';
import {
  criarTokenAcesso, criarTokenAtualizacao, gerarHashToken, verificarTokenAcesso,
  type UsuarioSessao,
} from './auth.tokens.js';

const cookieAcesso = 'corujao_acesso';
const cookieAtualizacao = 'corujao_atualizacao';
const hashSenhaInexistente = '$argon2id$v=19$m=65536,t=3,p=4$KQYmxLoY3ndV2RYtD+EeHA$jhUqJR5OD4s9dWdsq2EXMUG39xlzCYLi8crT8fmnLVE';

function opcoesCookie(caminho: string, maxAge: number) {
  return { httpOnly: true, secure: cookieSegura, sameSite: 'lax' as const, path: caminho, maxAge };
}

function emitirCookies(res: Response, sessao: {
  id: string; expiraEm: Date; usuario: UsuarioSessao;
}, tokenAtualizacao: string) {
  const ttl = Math.floor((sessao.expiraEm.getTime() - Date.now()) / 1000);
  const tokenAcesso = criarTokenAcesso(sessao.usuario, sessao.id, ttl);
  res.cookie(cookieAcesso, tokenAcesso, opcoesCookie('/api', Math.min(ttl, duracaoAcessoSegundos) * 1000));
  res.cookie(cookieAtualizacao, tokenAtualizacao, opcoesCookie('/api/auth', ttl * 1000));
}

function limparCookies(res: Response) {
  res.clearCookie(cookieAcesso, { httpOnly: true, secure: cookieSegura, sameSite: 'lax', path: '/api' });
  res.clearCookie(cookieAtualizacao, { httpOnly: true, secure: cookieSegura, sameSite: 'lax', path: '/api/auth' });
}

async function verificarSenha(senha: string, hash: string | null) {
  try {
    return await argon2.verify(hash ?? hashSenhaInexistente, senha) && hash !== null;
  } catch {
    await argon2.verify(hashSenhaInexistente, senha);
    return false;
  }
}

export async function entrar(req: Request, res: Response) {
  const input = loginSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ erro: 'Email ou senha inválidos' });

  const encontrados = await queries.buscarCredenciais(input.data.email);
  const usuario = encontrados.length === 1 ? encontrados[0]! : null;
  const senhaValida = await verificarSenha(input.data.senha, usuario?.hashSenha ?? null);
  if (!usuario || !usuario.ativo || !senhaValida) {
    return res.status(401).json({ erro: 'Email ou senha inválidos' });
  }

  const tokenAtualizacao = criarTokenAtualizacao();
  const sessao = await queries.criarSessao(usuario.id, gerarHashToken(tokenAtualizacao));
  if (!sessao) return res.status(401).json({ erro: 'Email ou senha inválidos' });
  emitirCookies(res, sessao, tokenAtualizacao);
  return res.status(200).json({ usuario: sessao.usuario });
}

export async function renovarSessao(req: Request, res: Response) {
  if (!corpoVazioSchema.safeParse(req.body).success) {
    return res.status(400).json({ erro: 'A renovação não aceita corpo' });
  }
  const tokenAntigo = tokenAtualizacaoSchema.safeParse(req.cookies?.[cookieAtualizacao]);
  if (!tokenAntigo.success) return res.status(401).json({ erro: 'Sessão inválida' });

  const tokenAtualizacao = criarTokenAtualizacao();
  const sessao = await queries.rotacionarSessao(gerarHashToken(tokenAntigo.data), gerarHashToken(tokenAtualizacao));
  if (!sessao) return res.status(401).json({ erro: 'Sessão inválida' });
  emitirCookies(res, sessao, tokenAtualizacao);
  return res.status(200).json({ usuario: sessao.usuario });
}

export async function obterUsuarioAtual(_req: Request, res: Response) {
  const sessao = res.locals.sessaoAutenticada;
  if (!sessao) return res.status(401).json({ erro: 'Sessão inválida' });
  const usuario = await queries.buscarUsuarioDaSessao(sessao.idSessao, sessao.idUsuario);
  if (!usuario) return res.status(401).json({ erro: 'Sessão inválida' });
  return res.status(200).json({ usuario });
}

export async function sair(req: Request, res: Response) {
  const resultadoTokenAtualizacao = tokenAtualizacaoSchema.safeParse(req.cookies?.[cookieAtualizacao]);
  const tokenAtualizacao = resultadoTokenAtualizacao.success ? resultadoTokenAtualizacao.data : undefined;
  const tokenAcesso = req.cookies?.[cookieAcesso] as string | undefined;
  const claims = tokenAcesso ? verificarTokenAcesso(tokenAcesso) : null;
  limparCookies(res);
  await queries.revogarSessao(
    claims?.idSessao ?? null,
    claims ? null : tokenAtualizacao ? gerarHashToken(tokenAtualizacao) : null,
  );
  return res.status(200).json({ message: 'Logout realizado com sucesso' });
}
