import type { Request, Response } from "express";
import { Router } from "express";
import {
  postJustificativaSchema,
  type IGetJustificativasQuery,
  type IPatchJustificativaBody,
  type IPatchJustificativaParams,
  type IPostJustificativaBody,
} from "./justificativas.type";
import { criarJustificativa, listarJustificativas } from "./justificativas.handler";

export const justificativasRoutes = Router();

justificativasRoutes.get("/", listarJustificativas);



justificativasRoutes.patch(
  "/:id/status",
  async (
    req: Request<IPatchJustificativaParams, any, IPatchJustificativaBody, any>,
    res: Response,
  ) => {
    const { id } = req.params;
    const { statusAnalise } = req.body;

    try {
      if (statusAnalise !== "Aprovado" && statusAnalise !== "Rejeitado") {
        return res.status(400).json({
          sucesso: false,
          erro: "STATUS_ANALISE_INVALIDO",
        });
      }
      // TODO: Implementar a query de atualizacao do status da justificativa referente ao id enviado no parametro de url
      // Lembrar que a query tem que mexer tambem na tabela presença
      // TODO: Implementar o erro de justificativa nao encontrada
      return res.status(200).json({
        sucesso: true,
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({
        sucesso: false,
        erro: "ERRO_INTERNO_SERVIDOR",
      });
    }
  },
);

justificativasRoutes.post("/", criarJustificativa);
