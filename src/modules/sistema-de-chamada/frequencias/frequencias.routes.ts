import { Router } from 'express';
import type { Request, Response } from 'express';
import type { FrequenciaQuery, FrequenciaParams } from './frequencias.types.js';
import { buscarFrequenciaResumidaRepo, buscarFrequenciaDetalhadaRepo } from './frequencias.repository.js';

export const frequenciasRoutes = Router();

const REGEX_MES = /^(0?[1-9]|1[0-2])$/; // 1 a 12
const REGEX_ANO = /^\d{4}$/;

interface FiltrosDetalhada {
  meses: number[];
  ano: number | undefined;
}

// balida mes e ano da visao detalhada. Retorna null se algum valor for invalido.
// regras: mes pode se repetir (?mes=4&mes=5). ano eh obrigatorio quando vier mes. so ano = o ano todo.
function lerFiltros(mes: unknown, ano: unknown): FiltrosDetalhada | null {
  const brutos = mes === undefined ? [] : Array.isArray(mes) ? mes : [mes];

  const meses: number[] = [];
  for (const m of brutos) {
    if (typeof m !== 'string' || !REGEX_MES.test(m)) return null;
    meses.push(Number(m));
  }

  if (ano !== undefined && (typeof ano !== 'string' || !REGEX_ANO.test(ano))) return null;
  if (meses.length > 0 && ano === undefined) return null;

  return { meses: [...new Set(meses)], ano: ano === undefined ? undefined : Number(ano) };
}

// GET /api/frequencias/:ra
frequenciasRoutes.get(
  '/:ra',
  async (
    req: Request<FrequenciaParams, any, any, FrequenciaQuery>,
    res: Response
  ) => {
    const { ra } = req.params;
    const { view, mes, ano } = req.query;

    try {
      if (view !== undefined && view !== 'resumida' && view !== 'detalhada') {
        return res.status(400).json({ sucesso: false, erro: 'PARAMETROS_INVALIDOS' });
      }

      if (view === 'detalhada') {
        const filtros = lerFiltros(mes, ano);
        if (!filtros) {
          return res.status(400).json({ sucesso: false, erro: 'PARAMETROS_INVALIDOS' });
        }

        const resultadoDetalhado = await buscarFrequenciaDetalhadaRepo(ra, filtros.meses, filtros.ano);

        if (!resultadoDetalhado) {
          return res.status(404).json({
            sucesso: false,
            erro: 'ALUNO_NAO_ENCONTRADO',
          });
        }

        return res.status(200).json(resultadoDetalhado);
      }

      const resultadoResumido = await buscarFrequenciaResumidaRepo(ra);

      if (!resultadoResumido) {
        return res.status(404).json({
          sucesso: false,
          erro: 'ALUNO_NAO_ENCONTRADO',
        });
      }

      return res.status(200).json(resultadoResumido);
    } catch (error) {
      console.error('Erro ao buscar frequências:', error);
      return res.status(500).json({
        sucesso: false,
        erro: 'ERRO_INTERNO_SERVIDOR',
      });
    }
  }
);