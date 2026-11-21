import { z } from 'zod';

export const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(320).pipe(z.email()),
  senha: z.string().min(1).max(256),
});

export const corpoVazioSchema = z.strictObject({}).optional();
export const tokenAtualizacaoSchema = z.string().regex(/^[0-9a-f]{64}$/);

export const claimsAcessoSchema = z.object({
  sub: z.guid(),
  sid: z.guid(),
  nome: z.string().nullable(),
  imagem: z.string().nullable(),
  perfis: z.array(z.string()),
  iat: z.number().int(),
  exp: z.number().int(),
  iss: z.literal('corujao'),
  aud: z.literal('corujao-api'),
});
