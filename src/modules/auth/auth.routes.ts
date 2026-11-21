import { Router } from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { entrar, obterUsuarioAtual, renovarSessao, sair } from './auth.handler.js';
import { exigirAutenticacao, protegerOrigem } from './auth.middleware.js';
import { origemApp } from './auth.config.js';

export const authRoutes = Router();

authRoutes.use(cors({ origin: origemApp, credentials: true }));
authRoutes.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const limitarLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ erro: 'Muitas tentativas. Tente novamente mais tarde.' }),
});

authRoutes.post('/login', protegerOrigem, limitarLogin, entrar);
authRoutes.post('/refresh', protegerOrigem, renovarSessao);
authRoutes.get('/me', exigirAutenticacao, obterUsuarioAtual);
authRoutes.post('/logout', protegerOrigem, sair);
