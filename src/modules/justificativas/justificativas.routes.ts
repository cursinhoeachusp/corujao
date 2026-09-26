import type { Request, Response } from "express";

import type {
  IGetJustificativasResponse,
  IGetJustificativasQuery,
} from "./justificativas.type";

const { Router } = require("express");

const justificativasRoutes = Router();

justificativasRoutes.get(
  "/",
  async (req: Request<any, any, any, IGetJustificativasQuery>, res: Response) => {
    let data;
    const {ra} = req.query;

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

        return res.status(500).json({
            sucesso: false,
            erro: "ERRO_INTERNO_SERVIDOR"

        })

    }
  },
);

module.exports = justificativasRoutes;
