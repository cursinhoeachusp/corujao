import type { Request, Response } from 'express';

const { Router } = require('express');
import type {
  IAlunoResponse, 
  IGetAlunosQuery, 
  ICriarAlunoBody, 
  IAtualizarTurnoBody,
  IAtualizarStatusHistoricoBody
} from './alunos.types';

const alunosRoutes = Router();

// GET /api/alunos
 
alunosRoutes.get('/', (req: Request<any, any, any, IGetAlunosQuery>, res: Response) => {
  const { status, evadidos, ordem } = req.query;

  const mockAlunos: IAlunoResponse[] = [
    {
      ra: "202601001",
      nome: "Ana Santos",
      frequencia: 85,
      status: "Regular",
      faltasConsecutivas: 0,
      faltasNaSemana: 0
    }
  ];

  return res.json(mockAlunos);
});

module.exports = alunosRoutes;