import type { Request, Response } from "express";
import { Router } from "express";
import type { IDashboardResponse, IErroResponse } from "./estatisticas.types.js";
import { obterDashboard } from "./estatisticas.repository.js";

export const estatisticasRoutes = Router();

// GET /api/estatisticas/dashboard

estatisticasRoutes.get(
  "/dashboard",
  async (
    _req: Request<{}, IDashboardResponse | IErroResponse>,
    res: Response<IDashboardResponse | IErroResponse>,
  ) => {
    const dados = await obterDashboard();
    res.json({ sucesso: true, dados });
  },
);