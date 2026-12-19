import { z } from 'zod';

export const listarEmprestimosQuerySchema = z.strictObject({
  ordenarPor: z.enum(['inicio', 'devolucao']).default('inicio'),
});

export type OrdenacaoEmprestimos = z.infer<typeof listarEmprestimosQuerySchema>['ordenarPor'];

const uuid = z.guid().transform((id) => id.toLowerCase());
// O PostgreSQL não aceita o ano zero. ISO date valida calendário e anos bissextos.
const dataCalendario = z.iso.date().refine((data) => !data.startsWith('0000-'));

export const criarEmprestimoSchema = z.strictObject({
  id_aluno: uuid,
  id_exemplar: uuid,
  data_inicio: dataCalendario,
  data_limite: dataCalendario,
  reserva_id: uuid.optional(),
}).refine((dados) => dados.data_limite >= dados.data_inicio, {
  path: ['data_limite'],
  message: 'A data limite deve ser igual ou posterior à data de início',
});

export type CriarEmprestimoInput = z.infer<typeof criarEmprestimoSchema>;

export const emprestimoParamsSchema = z.object({ id: uuid });
export const acaoEmprestimoBodySchema = z.strictObject({}).optional();
