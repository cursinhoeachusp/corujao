import { Router } from "express";
import * as penalidades from "./penalidade.handler.js";

export const penalidadeRoutes = Router();

penalidadeRoutes.get("/", penalidades.listarPenalidades);
penalidadeRoutes.delete("/:id", penalidades.excluirPenalidade);
penalidadeRoutes.patch("/:id/cumprida", penalidades.marcarCumprida);