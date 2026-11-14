// Status estritos exigidos pelo contrato da API
export type StatusMatricula = 'Regular' | 'Atenção' | 'Risco de evasão' | 'Evadido';
export type StatusPresenca = 'Presente' | 'Justificado' | 'Falta';

// 1. Resposta Resumida
export interface RespostaResumidaFrequencia {
  ra: string;
  frequencia: number;
  totalFaltas: number;
  diasGarantidos: number;
  totalDiasEsperados: number;
  totalFaltasJustificadas: number;
  faltasConsecutivas: number;
  statusMatricula: StatusMatricula;
}

// Item do calendário para a visão detalhada
export interface ItemCalendarioFrequencia {
  data: string;
  statusPresenca: StatusPresenca;
}

// 2. Resposta Detalhada
export interface RespostaDetalhadaFrequencia {
  ra: string;
  calendario: ItemCalendarioFrequencia[];
}

// Tipos auxiliares para a rota
export interface FrequenciaQuery {
  view?: string;
  mes?: string;
  ano?: string;
}

export interface FrequenciaParams {
  ra: string;
}