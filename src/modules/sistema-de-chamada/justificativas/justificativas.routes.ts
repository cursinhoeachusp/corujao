import { Router } from "express";
import { criarJustificativa, listarJustificativas } from "./justificativas.handler";
import { atualizarStatusJustificativas } from "./justificativas.handler";

export const justificativasRoutes = Router();

justificativasRoutes.get("/", listarJustificativas);

justificativasRoutes.patch("/:id/status", atualizarStatusJustificativas);

justificativasRoutes.post("/", criarJustificativa);
