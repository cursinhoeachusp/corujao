import { z } from 'zod';

const configuracaoAuth = z.object({
  JWT_SECRET: z.string().refine((valor) => Buffer.byteLength(valor, 'utf8') >= 32,
    'JWT_SECRET precisa ter pelo menos 32 bytes'),
  APP_ORIGIN: z.string().url().refine((valor) => {
    const origem = new URL(valor);
    return origem.pathname === '/' && !origem.search && !origem.hash;
  }, 'APP_ORIGIN precisa ser uma origem sem caminho'),
}).parse(process.env);

export const segredoJWT = configuracaoAuth.JWT_SECRET;
export const origemApp = new URL(configuracaoAuth.APP_ORIGIN).origin;
export const cookieSegura = process.env.NODE_ENV === 'production';
export const emissorJWT = 'corujao';
export const audienciaJWT = 'corujao-api';
export const duracaoSessaoSegundos = 8 * 60 * 60;
export const duracaoAcessoSegundos = 15 * 60;
