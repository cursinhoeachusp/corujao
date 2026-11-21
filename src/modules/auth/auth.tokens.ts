import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  audienciaJWT, duracaoAcessoSegundos, emissorJWT, segredoJWT,
} from './auth.config.js';
import { claimsAcessoSchema } from './auth.schemas.js';

export interface UsuarioSessao {
  id: string;
  nome: string | null;
  imagem: string | null;
  perfis: string[];
}

export function criarTokenAcesso(usuario: UsuarioSessao, idSessao: string, ttl: number) {
  return jwt.sign({
    sid: idSessao,
    nome: usuario.nome,
    imagem: usuario.imagem,
    perfis: usuario.perfis,
  }, segredoJWT, {
    algorithm: 'HS256',
    subject: usuario.id,
    issuer: emissorJWT,
    audience: audienciaJWT,
    expiresIn: Math.min(duracaoAcessoSegundos, ttl),
  });
}

export function verificarTokenAcesso(token: string) {
  try {
    const payload = jwt.verify(token, segredoJWT, {
      algorithms: ['HS256'],
      issuer: emissorJWT,
      audience: audienciaJWT,
    });
    const resultado = claimsAcessoSchema.safeParse(payload);
    if (!resultado.success) return null;
    return {
      idUsuario: resultado.data.sub.toLowerCase(),
      idSessao: resultado.data.sid.toLowerCase(),
      nome: resultado.data.nome,
      imagem: resultado.data.imagem,
      perfis: resultado.data.perfis,
    };
  } catch {
    return null;
  }
}

export function criarTokenAtualizacao() {
  return randomBytes(32).toString('hex');
}

export function gerarHashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
