import { Router } from "express";
import * as usuarios from "./usuarios.handler.js";

export const usuariosRoutes = Router();

usuariosRoutes.get("/", usuarios.listarUsuarios);
usuariosRoutes.get("/:id/resumo", usuarios.buscarResumoUsuario);
usuariosRoutes.get("/:id", usuarios.buscarUsuarioPorId);
