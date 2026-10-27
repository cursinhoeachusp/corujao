import type { Request, Response } from "express";
import { Router } from "express";
import type { StatusAluno } from "../alunos/alunos.types";
import type {
  IDashboardDados,
  IDashboardResponse,
  IErroResponse,
} from "./estatisticas.types";

export const estatisticasRoutes = Router();

// dados mockados

// status de cada aluno
const statusAlunosMock: StatusAluno[] = [
  "Regular",
  "Atenção",
  "Regular",
  "Risco de evasão",
  "Evadido",
];

// helpers

// conta os alunos ativos por situacao. evadidos nao entram em nenhum campo,
// inclusive no total
const calcularDashboard = (statusAlunos: StatusAluno[]): IDashboardDados => {
  const ativos = statusAlunos.filter((s) => s !== "Evadido");

  const regulares = ativos.filter((s) => s === "Regular").length;
  const emAtencao = ativos.filter((s) => s === "Atenção").length;
  const riscoEvasao = ativos.filter((s) => s === "Risco de evasão").length;

  return { totalAlunos: ativos.length, regulares, emAtencao, riscoEvasao };
};

// ---------------------------------------------------------------------------
// GET /api/estatisticas/dashboard
// ---------------------------------------------------------------------------

estatisticasRoutes.get(
  "/dashboard",
  (
    _req: Request<{}, IDashboardResponse | IErroResponse>,
    res: Response<IDashboardResponse | IErroResponse>,
  ) => {
    try {
      return res.json({
        sucesso: true,
        dados: calcularDashboard(statusAlunosMock),
      });
    } catch {
      return res
        .status(500)
        .json({ sucesso: false, erro: "ERRO_INTERNO_SERVIDOR" });
    }
  },
);

module.exports = estatisticasRoutes;
