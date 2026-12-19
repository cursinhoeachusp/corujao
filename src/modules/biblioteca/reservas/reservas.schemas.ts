import { z } from 'zod';

export const origemSchema = z.enum(['painel', 'carteirinha']);

export const createReservaSchema = z.strictObject({
  id_aluno: z.guid(),
  id_livro: z.guid(),
  origem: origemSchema,
});

export type ReservaInput = z.infer<typeof createReservaSchema>;