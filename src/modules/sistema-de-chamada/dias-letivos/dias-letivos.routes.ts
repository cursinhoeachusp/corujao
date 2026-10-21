import type { Request, Response } from 'express';

const { Router } = require('express');
import type {
  IDiaLetivoResponse,
  IGetDiasLetivosQuery,
  IDiaLetivoParams,
  IAtualizarStatusDiaBody,
  IErroResponse,
  RespostaPadrao,
  StatusDiaLetivo
} from './dias-letivos.types';

const diasLetivosRoutes = Router();

// constantes e helpers

const STATUS_DIA: readonly string[] = ['Normal', 'Feriado', 'Cancelado', 'Nivelamento'];

const ehStatusDia = (valor: unknown): valor is StatusDiaLetivo =>
  typeof valor === 'string' && STATUS_DIA.includes(valor);

// transforma um parametro opcional da query em inteiro
// devolve undefined se nao foi enviado e NaN se foi enviado mas nao eh um inteiro valido
const lerInteiroOpcional = (valor: unknown): number | undefined => {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'string' || !/^\d+$/.test(valor)) return NaN;
  return Number(valor);
};

// dados mockados 

const diasLetivosMock: IDiaLetivoResponse[] = [
  { id: "11111111-1111-4111-8111-111111111111", data: "2026-08-03", turno: "Vespertino", status: "Nivelamento" },
  { id: "22222222-2222-4222-8222-222222222222", data: "2026-08-03", turno: "Noturno", status: "Nivelamento" },
  { id: "33333333-3333-4333-8333-333333333333", data: "2026-10-19", turno: "Vespertino", status: "Normal" },
  { id: "44444444-4444-4444-8444-444444444444", data: "2026-10-19", turno: "Noturno", status: "Normal" },
  { id: "55555555-5555-4555-8555-555555555555", data: "2026-10-20", turno: "Vespertino", status: "Normal" },
  { id: "66666666-6666-4666-8666-666666666666", data: "2026-10-20", turno: "Noturno", status: "Normal" },
  { id: "77777777-7777-4777-8777-777777777777", data: "2026-10-21", turno: "Vespertino", status: "Normal" },
  { id: "88888888-8888-4888-8888-888888888888", data: "2026-10-21", turno: "Noturno", status: "Normal" }
];

// ---------------------------------------------------------------------------
// GET /api/dias-letivos
// ---------------------------------------------------------------------------

diasLetivosRoutes.get(
  '/',
  (
    req: Request<{}, IDiaLetivoResponse[] | IErroResponse, any, IGetDiasLetivosQuery>,
    res: Response<IDiaLetivoResponse[] | IErroResponse>
  ) => {
    try {
      const mes = lerInteiroOpcional(req.query.mes);
      const ano = lerInteiroOpcional(req.query.ano);

      const mesInvalido = mes !== undefined && (Number.isNaN(mes) || mes < 1 || mes > 12);
      const anoInvalido = ano !== undefined && Number.isNaN(ano);
      if (mesInvalido || anoInvalido) {
        return res.status(400).json({ sucesso: false, erro: 'PARAMETROS_INVALIDOS' });
      }

      // a data vem como YYYY-MM-DD, entao ano e mes sao fatias fixas da string
      const dias = diasLetivosMock.filter((dia) => {
        if (ano !== undefined && Number(dia.data.slice(0, 4)) !== ano) return false;
        if (mes !== undefined && Number(dia.data.slice(5, 7)) !== mes) return false;
        return true;
      });

      return res.json(dias);
    } catch {
      return res.status(500).json({ sucesso: false, erro: 'ERRO_INTERNO_SERVIDOR' });
    }
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/dias-letivos/:id/status
// ---------------------------------------------------------------------------

diasLetivosRoutes.patch(
  '/:id/status',
  (
    req: Request<IDiaLetivoParams, RespostaPadrao, Partial<IAtualizarStatusDiaBody>>,
    res: Response<RespostaPadrao>
  ) => {
    // id eh uuid: qualquer valor que nao case com um dia existente vira 404
    const dia = diasLetivosMock.find((d) => d.id === req.params.id);

    if (!dia) {
      return res.status(404).json({ sucesso: false, erro: 'DIA_LETIVO_NAO_ENCONTRADO' });
    }

    const novoStatus = req.body?.status;
    if (!ehStatusDia(novoStatus)) {
      return res.status(400).json({ sucesso: false, erro: 'STATUS_DIA_INVALIDO' });
    }

    dia.status = novoStatus;
    return res.json({ sucesso: true });
  }
);

module.exports = diasLetivosRoutes;