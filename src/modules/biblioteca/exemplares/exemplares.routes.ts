import { Router } from "express";
import { excluirExemplar } from "./exemplares.handler.js";

export const exemplaresRoutes = Router();

exemplaresRoutes.delete("/:id", excluirExemplar);
