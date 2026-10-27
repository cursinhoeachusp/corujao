import { Router } from "express";
import multer from "multer";
import {
  adicionarExemplares,
  listarExemplares,
} from "../exemplares/exemplares.handler.js";
import * as livros from "./livros.handler.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

export const livrosRoutes = Router();

livrosRoutes.get("/", livros.listarLivros);
livrosRoutes.get("/isbn/:isbn", livros.buscarLivroPorISBN);
livrosRoutes.post("/", livros.criarLivro);
livrosRoutes.post(
  "/import",
  upload.single("arquivo"),
  livros.tratarErroUpload,
  livros.importarLivros,
);
livrosRoutes.put("/:id", livros.atualizarLivro);
livrosRoutes.delete("/:id", livros.excluirLivro);
livrosRoutes.get("/:id/exemplares", listarExemplares);
livrosRoutes.post("/:id/exemplares", adicionarExemplares);
