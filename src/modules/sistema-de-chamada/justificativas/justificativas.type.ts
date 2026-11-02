import { z } from 'zod';


// response enviada na rota GET /api/justificativas

export const getJustificativasResponseSchema = z.object({
    id: z.string(),
    ra: z.string(),
    nome: z.string(),
    turno: z.string(),
    datasFalta: z.array(z.string()),
    motivo: z.string(),
    statusAnalise: z.enum(["aprovado", "reprovado", "pendente"]),
    dataEnvio: z.string(),
});

export type IGetJustificativasResponse = z.infer<typeof getJustificativasResponseSchema>;





// Define o que é aceito na URL (ex: ?ra=202401013)
export const getJustificativasSchema = z.object({
    ra: z.string().optional(),
});
export type IGetJustificativasQuery = z.infer<typeof getJustificativasSchema>;


export const patchJustificativaParamsSchema = z.object({
    id: z.string().optional(),
});
export type IPatchJustificativaParams = z.infer<typeof patchJustificativaParamsSchema>;


export const patchJustificativaSchema = z.object({
    statusAnalise: z.enum(["Aprovado", "Rejeitado"]),
});
export type IPatchJustificativaBody = z.infer<typeof patchJustificativaSchema>;



export const postJustificativaSchema = z.object({
    ra: z.string().min(1, "O RA é obrigatório"),
    datasFalta: z.array(z.string()).min(1, "Nenhuma data enviada para essa justificativa"),
    motivo: z.string().min(1, "O motivo é obrigatório"),
});
export type IPostJustificativaBody = z.infer<typeof postJustificativaSchema>;