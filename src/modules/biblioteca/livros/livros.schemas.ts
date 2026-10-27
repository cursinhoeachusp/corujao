import { z } from 'zod';

const fields = ['id', 'created_at', 'isbn', 'autor', 'titulo', 'editora', 'edicao', 'categoria'] as const;
export const bookSchema = z.strictObject({
  isbn: z.string().min(1),
  titulo: z.string().min(1),
  autor: z.string().min(1),
  editora: z.string().optional(),
  edicao: z.string().optional(),
  categoria: z.string().optional(),
});
const quantitySchema = z.number().int().nonnegative();
export const createBookSchema = bookSchema.extend({ quantidade_exemplares: quantitySchema.default(0) });
export const idSchema = z.guid();
export const fieldsSchema = z.string()
  .transform((value) => value.split(',').map((field) => field.trim()).filter(Boolean))
  .pipe(z.array(z.enum(fields)).min(1));
export const csvQuantitySchema = z.string().regex(/^\d+$/).transform(Number);

export type LivroInput = z.infer<typeof bookSchema>;
export type CSVLivro = z.infer<typeof createBookSchema>;
