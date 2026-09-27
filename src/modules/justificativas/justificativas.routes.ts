import type { Request, Response } from "express";

import type {
    IGetJustificativasResponse,
    IGetJustificativasQuery,
    IPatchJustificativaBody,
    IPatchJustificativaParams,
    IPostJustificativaBody
} from "./justificativas.type";

const { Router } = require("express");

const justificativasRoutes = Router();

justificativasRoutes.get(
    "/",
    async (req: Request<any, any, any, IGetJustificativasQuery>, res: Response) => {
        let data;
        const { ra } = req.query;

        try {
            if (ra) {

                // TODO: Implementar a query real

                // Dados mockados para destravar por enquanto
                data = [{
                    id: "550e8400-e29b-41d4-a716-446655440000",
                    ra: "202601013",
                    nome: "Beatriz Silva",
                    turno: "Vespertino",
                    datasFalta: ["2026-05-21", "2026-05-22"],
                    motivo: "Falta de energia elétrica no bairro...",
                    statusAnalise: "Pendente",
                    dataEnvio: "2026-05-23T14:30:00Z",
                }];
            } else {

                // TODO: Implementar a query real

                data = [
                    {
                        id: "550e8400-e29b-41d4-a716-446655440000",
                        ra: "202601013",
                        nome: "Beatriz Silva",
                        turno: "Vespertino",
                        datasFalta: ["2026-05-21", "2026-05-22"],
                        motivo: "Falta de energia elétrica no bairro...",
                        statusAnalise: "Pendente",
                        dataEnvio: "2026-05-23T14:30:00Z",
                    },
                    {
                        id: "a1b2c3d4-e29b-41d4-a716-112233445566",
                        ra: "202601013",
                        nome: "Beatriz Silva",
                        turno: "Vespertino",
                        datasFalta: ["2026-04-10"],
                        motivo: "Atestado médico (anexo entregue).",
                        statusAnalise: "Aprovado",
                        dataEnvio: "2026-04-11T09:15:00Z",
                    },
                ];
            }

            return res.status(200).json(data);

        } catch (error) {

            // TODO: Implementar o erro de "esse ra nao existe"
            console.error(error)
            return res.status(500).json({
                sucesso: false,
                erro: "ERRO_INTERNO_SERVIDOR"

            })

        }
    },
);


justificativasRoutes.patch("/:id/status", async (req: Request<IPatchJustificativaParams, any, IPatchJustificativaBody, any>, res: Response) => {
    const { id } = req.params;
    const { statusAnalise } = req.body;

    try {

        if (statusAnalise !== "Aprovado" && statusAnalise !== "Rejeitado") {
            return res.status(400).json({
                sucesso: false,
                erro: "STATUS_ANALISE_INVALIDO"
            })
        }
        // TODO: Implementar a query de atualizacao do status da justificativa referente ao id enviado no parametro de url
        // Lembrar que a query tem que mexer tambem na tabela presença
        // TODO: Implementar o erro de justificativa nao encontrada
        return res.status(200).json({
            sucesso: true
        })

    } catch (error) {

        console.error(error);
        return res.status(500).json({
            sucesso: false,
            erro: "ERRO_INTERNO_SERVIDOR"
        });




    }
})

justificativasRoutes.post('/', async (req: Request<any, any, IPostJustificativaBody, any>, res: Response) => {
    const {ra, datasFalta, motivo} = req.body;

    

    try {



        if(!ra || !datasFalta || !motivo) {
            return res.status(400).json({
                sucesso: false,
                erro: "DADOS_OBRIGATORIOS_AUSENTES"
            })
        }

        // TODO: Implementar query real

        

        // sucesso
        return res.status(200).json({
            sucesso: true
        })

    } catch (error) {
        // TODO: Implementar erro de aluno não encontrado
        // TODO: Implementar erro de justificativa ja existente
        // Os dois erros de cima vao ser enviados pelo bd

    }
})


module.exports = justificativasRoutes;
