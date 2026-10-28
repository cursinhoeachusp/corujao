import type { NextFunction, Request, Response } from 'express';

// Middleware central de erros -> deve ser registrado em app.ts dps de todas as rotas.

// No Express 5, um erro lancado (ou uma Promise rejeitada) dentro de uma rota async
// chega aqui automaticamente, sem precisar de wrapper em cada rota.

// Erros ESPERADOS (ex.: aluno nao encontrado, presenca repetida) continuam sendo respondidos
// dentro da propria rota/repository, com o codigo do contrato. Aqui so chega o que nao foi previsto.

function tratarErros(erro: any, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    return next(erro);
  }

  if (erro?.type === 'entity.parse.failed') {
    res.status(400).json({ sucesso: false, erro: 'JSON_INVALIDO' });
    return;
  }

  console.error('Erro nao tratado:', erro);
  res.status(500).json({ sucesso: false, erro: 'ERRO_INTERNO_SERVIDOR' });
}

export = { tratarErros };