import { z } from 'zod';

export const idSchema = z.guid();

export const buscaSchema = z.string().trim().min(1);

export const atrasadosSchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');
