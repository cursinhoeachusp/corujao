import type { Request, Response } from 'express';
import * as queries from './reservas.queries.js';
import { createReservaSchema } from './reservas.schemas.js';

function responderErro(res: Response, status: number, message: string){ 
  return res.status(status).json(message); 
}

function responderErroBanco(res: Response, err: unknown, message: string) {
  console.error('Biblioteca database erro', err);
  return responderErro(res, 500, message);
}

export async function listarReservas(_req: Request, res: Response) {
  try {
    return res.json(await queries.listarReservas()); 
  }
  catch (err) { 
    return responderErroBanco(res, err, 'Erro ao buscar reservas.'); 
  }
}

export async function criarReserva(req: Request, res: Response) {
  const input = createReservaSchema.safeParse(req.body);
  if (!input.success) return responderErro(res, 400, 'Dados da reserva inválidos');
  try {
    const result = await queries.criarReserva(input.data.id_aluno, input.data.id_livro);
    if (result.status === 'aluno_nao_encontrado') return responderErro(res, 404, 'Aluno não encontrado');
    if (result.status === 'livro_nao_encontrado') return responderErro(res, 404, 'Livro não encontrado');
    if (result.status === 'reserva_duplicada')
      return responderErro(res, 409, 'Este aluno já possui uma reserva em aberto para este livro');
    if (result.status === 'exemplar_disponivel')
      return responderErro(res, 409, 'Este livro possui exemplares disponíveis. Realize o empréstimo.');
    return res.json({ ...result.reserva, message: 'Reserva efetuada com sucesso!' });
  } catch (err) {
    return responderErroBanco(res, err, 'Erro ao efetuar reserva. Verificar logs.');
  }
}