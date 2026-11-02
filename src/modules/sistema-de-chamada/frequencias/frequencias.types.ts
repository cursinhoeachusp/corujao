// Enums recomendados para garantir maior segurança de tipos nos status
export type StatusMatricula = 'Ativo' | 'Inativo' | 'Trancado' | 'Concluido' | string;
export type StatusPresenca = 'Presente' | 'Falta' | 'FaltaJustificada' | string;

// 1. Resposta Resumida
export interface RespostaResumidaFrequencia {
  ra: string;
  frequencia: number;
  totalFaltas: number;
  diasGarantidos: number;
  totalDiasEsperados: number;
  totalFaltasJustificadas: number; // Nota: corrigido erro de digitação para Justificadas
  faltasConsecutivas: number;
  statusMatricula: StatusMatricula;
}

// Sub-interface para o item do calendário na resposta detalhada
export interface ItemCalendarioFrequencia {
  data: string; // Formato ISO (ex: "2026-11-02") ou Date
  statusPresenca: StatusPresenca;
}

// 2. Resposta Detalhada
export interface RespostaDetalhadaFrequencia {
  ra: string;
  calendario: ItemCalendarioFrequencia[];
}