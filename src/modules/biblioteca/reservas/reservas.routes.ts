import { Router } from "express";
import * as reservas from "./reservas.handler.js";

export const reservasRoutes = Router();

reservasRoutes.get("/", reservas.listarReservas);
reservasRoutes.post("/", reservas.criarReserva);