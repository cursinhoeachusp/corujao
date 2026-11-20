import type { StatusAluno, StatusPresenca } from '../alunos/alunos.types.js';

// status estritos exigidos pelo contrato da API (mesmos valores de alunos.types.ts)
export type StatusMatricula = StatusAluno;
export type { StatusPresenca };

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

export interface ItemCalendarioFrequencia {
  data: string;
  statusPresenca: StatusPresenca;
}

export interface RespostaDetalhadaFrequencia {
  ra: string;
  calendario: ItemCalendarioFrequencia[];
}

export interface FrequenciaQuery {
  view?: string;
  mes?: string | string[];
  ano?: string;
}

export interface FrequenciaParams {
  ra: string;
}