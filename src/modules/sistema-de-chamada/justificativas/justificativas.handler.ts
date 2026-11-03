import type {Request, Response} from "express";
import { postJustificativa } from "./justificativas.repository";
import { postJustificativaSchema } from "./justificativas.type";

export async function criarJustificativa(req: Request, res: Response) {
        const resultado = postJustificativaSchema.safeParse(req.body);
    if (!resultado.success) {
      return res.status(400).json({
        sucesso: false,
        erro: "DADOS_OBRIGATORIOS_AUSENTES"
      });
    }

    try {
        await postJustificativa(resultado.data);
        return res.status(200).json({sucesso: true});
    }

    catch(error: any) {
        if(error.message === "ALUNO_NAO_ENCONTRADO") {
            return res.status(404).json({sucesso: false, erro: "ALUNO_NAO_ENCONTRADO"});

        }

        if (error.message === "DIA_LETIVO_NAO_ENCONTRADO") {
            return res.status(404).json({sucesso: false, erro: "DIA_LETIVO_NAO_ENCONTRADO"});

        }

        // 23505 é o código de erro nativo do Postgres para violação de chave única (UNIQUE)
        if (error.code === '23505') {
            return res.status(409).json({sucesso: false, erro: "JUSTIFICATIVA_JA_EXISTENTE"})
        }

        console.error("Erro interno ao criar justificativa:", error);
        return res.status(500).json({sucesso: false, erro: "ERRO_INTERNO_SERVIDOR"});
    }
}