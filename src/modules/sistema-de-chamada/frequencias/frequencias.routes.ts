import { Router, Request, Response } from 'express';

// Tipagens (ajuste as importações/interfaces conforme o seu arquivo de tipos)
export type ViewType = 'resumida' | 'detalhada';

export interface FrequenciaResumida {
  ra: string;
  totalPresencas: number;
  totalFaltas: number;
  percentualPresenca: number;
}

export interface DetalheFrequencia {
  data: string;
  disciplina: string;
  presente: boolean;
}

export interface FrequenciaDetalhada {
  ra: string;
  historico: DetalheFrequencia[];
}

export type FrequenciaResponse = FrequenciaResumida | FrequenciaDetalhada;

// Roteador
const frequenciasRoutes = Router();

// Interface para a query string
interface FrequenciaQuery {
  view?: ViewType;
}

// Interface para os parâmetros da URL
interface FrequenciaParams {
  ra: string;
}

frequenciasRoutes.get(
  '/:ra',
  (
    req: Request<FrequenciaParams, any, any, FrequenciaQuery>,
    res: Response<FrequenciaResponse | { erro: string }>
  ) => {
    const { ra } = req.params;
    const { view } = req.query;

    if (view === 'detalhada') {
      const mockDetalhado: FrequenciaDetalhada = {
        ra,
        historico: [
          { data: '2026-03-01', disciplina: 'Algoritmos', presente: true },
          { data: '2026-03-02', disciplina: 'Estrutura de Dados', presente: false },
          { data: '2026-03-03', disciplina: 'Banco de Dados', presente: true },
        ],
      };

      return res.status(200).json(mockDetalhado);
    }

    // Default: view === 'resumida' (ou quando nenhuma view é informada)
    const mockResumido: FrequenciaResumida = {
      ra,
      totalPresencas: 18,
      totalFaltas: 2,
      percentualPresenca: 90.0,
    };

    return res.status(200).json(mockResumido);
  }
);

export { frequenciasRoutes };