import type { Request, Response } from "express";
import { Router } from "express";
import type {
  IAtualizarStatusDiaBody,
  IDiaLetivoParams,
  IDiaLetivoResponse,
  IErroResponse,
  IGetDiasLetivosQuery,
  RespostaPadrao,
  StatusDiaLetivo,
} from "./dias-letivos.types";
import diasLetivosRepository = require("./dias-letivos.repository");

const { listarDiasLetivos, atualizarStatusDiaLetivo } = diasLetivosRepository;

export const diasLetivosRoutes = Router();

// constantes e helpers

const STATUS_DIA: readonly string[] = [
  "Normal",
  "Feriado",
  "Cancelado",
  "Nivelamento",
];

const ehStatusDia = (valor: unknown): valor is StatusDiaLetivo =>
  typeof valor === "string" && STATUS_DIA.includes(valor);

// o id do dia letivo eh uuid; um valor fora desse formato nao pode ir para a query
// (o Postgres daria erro), e por definicao nao existe nenhum dia com ele
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// transforma um parametro opcional da query em inteiro.
// devolve undefined se nao foi enviado e NaN se foi enviado mas nao eh um inteiro valido
const lerInteiroOpcional = (valor: unknown): number | undefined => {
  if (valor === undefined) return undefined;
  if (typeof valor !== "string" || !/^\d+$/.test(valor)) return NaN;
  return Number(valor);
};

// GET /api/dias-letivos

diasLetivosRoutes.get(
  "/",
  async (
    req: Request<
      {},
      IDiaLetivoResponse[] | IErroResponse,
      any,
      IGetDiasLetivosQuery
    >,
    res: Response<IDiaLetivoResponse[] | IErroResponse>,
  ) => {
    const mes = lerInteiroOpcional(req.query.mes);
    const ano = lerInteiroOpcional(req.query.ano);

    const mesInvalido =
      mes !== undefined && (Number.isNaN(mes) || mes < 1 || mes > 12);
    const anoInvalido = ano !== undefined && Number.isNaN(ano);
    if (mesInvalido || anoInvalido) {
      res.status(400).json({ sucesso: false, erro: "PARAMETROS_INVALIDOS" });
      return;
    }

    const dias = await listarDiasLetivos(mes, ano);
    res.json(dias);
  },
);

// PATCH /api/dias-letivos/:id/status

diasLetivosRoutes.patch(
  "/:id/status",
  async (
    req: Request<
      IDiaLetivoParams,
      RespostaPadrao,
      Partial<IAtualizarStatusDiaBody>
    >,
    res: Response<RespostaPadrao>,
  ) => {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      res
        .status(404)
        .json({ sucesso: false, erro: "DIA_LETIVO_NAO_ENCONTRADO" });
      return;
    }

    const novoStatus = req.body?.status;
    if (!ehStatusDia(novoStatus)) {
      res.status(400).json({ sucesso: false, erro: "STATUS_DIA_INVALIDO" });
      return;
    }

    const atualizado = await atualizarStatusDiaLetivo(id, novoStatus);
    if (!atualizado) {
      res
        .status(404)
        .json({ sucesso: false, erro: "DIA_LETIVO_NAO_ENCONTRADO" });
      return;
    }

    res.json({ sucesso: true });
  },
);

module.exports = diasLetivosRoutes;
