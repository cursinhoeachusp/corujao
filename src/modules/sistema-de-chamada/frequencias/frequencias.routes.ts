import { Router } from 'express';
import type { Request, Response } from 'express';
import type { FrequenciaQuery, FrequenciaParams } from './frequencias.types.js';
import { buscarFrequenciaResumidaRepo, buscarFrequenciaDetalhadaRepo } from './frequencias.repository.js';

export const frequenciasRoutes = Router();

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
      if (view === 'detalhada') {
        // Suporta tanto um único mês quanto múltiplos meses (ex: ?mes=4&mes=5)
        let mesesArray: number[] | undefined;
        if (mes !== undefined) {
          const rawMeses = Array.isArray(mes) ? mes : [mes];
          mesesArray = rawMeses.map(m => Number(m)).filter(m => !isNaN(m));
        }

        const anoNum = ano !== undefined ? Number(ano) : undefined;

        const resultadoDetalhado = await buscarFrequenciaDetalhadaRepo(
          ra,
          mesesArray,
          isNaN(anoNum!) ? undefined : anoNum
        );

        if (!resultadoDetalhado) {
          return res.status(404).json({
            sucesso: false,
            erro: 'ALUNO_NAO_ENCONTRADO',
          });
        }

        return res.status(200).json(resultadoDetalhado);
      }

      // Visão padrão: Resumida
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