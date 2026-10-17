import { z } from 'zod';

export const addCopiesSchema = z.strictObject({ quantidade: z.number().int().positive() });
export const statusSchema = z.enum(['disponivel', 'indisponivel']);
export const idSchema = z.guid();
