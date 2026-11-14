import { 
  RespostaResumidaFrequencia, 
  RespostaDetalhadaFrequencia 
} from './frequencias.types.js';

export async function buscarFrequenciaResumidaRepo(ra: string): Promise<RespostaResumidaFrequencia | null> {
  if (ra === '000000000') {
    return null;
  }

  return {
    ra,
    frequencia: 90.0,
    totalFaltas: 2,
    diasGarantidos: 18,
    totalDiasEsperados: 20,
    totalFaltasJustificadas: 1,
    faltasConsecutivas: 0,
    statusMatricula: 'Regular',
  };
}

export async function buscarFrequenciaDetalhadaRepo(
  ra: string, 
  mes?: number, 
  ano?: number
): Promise<RespostaDetalhadaFrequencia | null> {
  if (ra === '000000000') {
    return null;
  }

  let calendarioMock = [
    { data: '2026-03-01', statusPresenca: 'Presente' as const },
    { data: '2026-03-02', statusPresenca: 'Falta' as const },
    { data: '2026-03-03', statusPresenca: 'Justificado' as const },
  ];

  if (mes || ano) {
    calendarioMock = calendarioMock.filter(item => {
      const dataObj = new Date(item.data);
      const bateuMes = mes ? dataObj.getUTCMonth() + 1 === mes : true;
      const bateuAno = ano ? dataObj.getUTCFullYear() === ano : true;
      return bateuMes && bateuAno;
    });
  }

  return {
    ra,
    calendario: calendarioMock,
  };
}