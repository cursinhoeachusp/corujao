import type { Request, Response } from 'express';

const { Router } = require('express');
import type {
  IRegistrarPresencaBody,
  ResultadoRegistroPresenca,
  RespostaPadrao
} from './presencas.types';
import presencasRepository = require('./presencas.repository');

const { registrarPresenca } = presencasRepository;

const presencasRoutes = Router();

// ---------------------------------------------------------------------------
// Constantes e helpers
// ---------------------------------------------------------------------------

// texto ausente = undefined, null, nao-string ou string vazia/so espacos
const textoAusente = (valor: unknown): boolean =>
  typeof valor !== 'string' || valor.trim() === '';

// status HTTP de cada motivo de nao registrar a presenca
const STATUS_HTTP_DO_ERRO: Record<Exclude<ResultadoRegistroPresenca, 'REGISTRADA'>, number> = {
  ALUNO_NAO_ENCONTRADO: 404,
  NOME_AMBIGUO: 409,
  DIA_NAO_LETIVO: 409,
  PRESENCA_JA_REGISTRADA: 409
};

// ---------------------------------------------------------------------------
// POST /api/presencas
// ---------------------------------------------------------------------------

presencasRoutes.post(
  '/',
  async (
    req: Request<{}, RespostaPadrao, Partial<IRegistrarPresencaBody>>,
    res: Response<RespostaPadrao>
  ) => {
    const { ra, nome } = req.body ?? {};

    // precisa de RA ou nome (basta um dos dois)
    if (textoAusente(ra) && textoAusente(nome)) {
      res.status(400).json({ sucesso: false, erro: 'DADOS_OBRIGATORIOS_AUSENTES' });
      return;
    }

    // RA tem prioridade; sem RA, procura pelo nome. (o nome nao eh conferido contra o RA)
    const resultado = await registrarPresenca(
      !textoAusente(ra) ? { ra: (ra as string).trim() } : { nome: nome as string }
    );

    if (resultado === 'REGISTRADA') {
      res.status(201).json({ sucesso: true });
      return;
    }

    res.status(STATUS_HTTP_DO_ERRO[resultado]).json({ sucesso: false, erro: resultado });
  }
);

module.exports = presencasRoutes;