import type { Request, Response } from 'express';
import * as queries from './emprestimos.queries.js';
import {
  acaoEmprestimoBodySchema, criarEmprestimoSchema, emprestimoParamsSchema, listarEmprestimosQuerySchema,
} from './emprestimos.schemas.js';

export async function listarEmprestimos(req: Request, res: Response) {
  const consulta = listarEmprestimosQuerySchema.safeParse(req.query);
  if (!consulta.success) {
    return res.status(400).json(
      'Consulta de empréstimos inválida: use apenas ordenarPor=inicio ou ordenarPor=devolucao',
    );
  }

  try {
    return res.json(await queries.listarEmprestimos(consulta.data.ordenarPor));
  } catch (err) {
    console.error('Biblioteca database error', err);
    return res.status(500).json('Erro ao buscar empréstimos. Verificar logs.');
  }
}

const errosCriacao: Record<Exclude<queries.ResultadoCriarEmprestimo['status'], 'criado'>,
  { status: number; mensagem: string }> = {
  aluno_nao_encontrado: { status: 404, mensagem: 'Aluno não encontrado' },
  exemplar_nao_encontrado: { status: 404, mensagem: 'Exemplar não encontrado' },
  livro_nao_encontrado: { status: 404, mensagem: 'Livro não encontrado' },
  exemplar_sem_livro: { status: 409, mensagem: 'Exemplar sem livro vinculado' },
  exemplar_alterado: { status: 409, mensagem: 'O livro do exemplar foi alterado. Tente novamente.' },
  exemplar_indisponivel: { status: 409, mensagem: 'Exemplar indisponível' },
  emprestimo_ativo: { status: 409, mensagem: 'Exemplar já possui um empréstimo ativo' },
  reserva_nao_encontrada: { status: 404, mensagem: 'Reserva não encontrada' },
  reserva_outro_aluno: { status: 409, mensagem: 'Reserva não pertence ao aluno informado' },
  reserva_outro_livro: { status: 409, mensagem: 'Reserva não pertence ao livro do exemplar' },
  reserva_concluida: { status: 409, mensagem: 'Reserva já concluída' },
};

export async function criarEmprestimo(req: Request, res: Response) {
  const input = criarEmprestimoSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json('Dados do empréstimo inválidos');

  try {
    const resultado = await queries.criarEmprestimo(input.data);
    if (resultado.status === 'criado') return res.json(resultado.emprestimo);
    const erro = errosCriacao[resultado.status];
    return res.status(erro.status).json(erro.mensagem);
  } catch (err) {
    console.error('Biblioteca database error', err);
    return res.status(500).json('Erro ao criar empréstimo. Verificar logs.');
  }
}

const errosAcao = {
  nao_encontrado: { status: 404, mensagem: 'Empréstimo não encontrado' },
  vinculo_alterado: { status: 409, mensagem: 'O vínculo do exemplar foi alterado. Tente novamente.' },
  ja_devolvido: { status: 409, mensagem: 'Empréstimo já devolvido' },
  contador_esgotado: { status: 409, mensagem: 'Contador de renovações esgotado' },
  prazo_invalido: { status: 409, mensagem: 'Empréstimo sem prazo válido para renovação' },
};

const acoes = {
  renovar: queries.renovarEmprestimo,
  devolver: queries.devolverEmprestimo,
  excluir: queries.excluirEmprestimo,
};

function executarAcao(acao: keyof typeof acoes) {
  return async (req: Request, res: Response) => {
    const params = emprestimoParamsSchema.safeParse(req.params);
    if (!params.success) return res.status(400).json('ID do empréstimo inválido');
    const corpoNaoInterpretado = req.body === undefined &&
      (Number(req.get('content-length')) > 0 || req.get('transfer-encoding') !== undefined);
    if (corpoNaoInterpretado || !acaoEmprestimoBodySchema.safeParse(req.body).success) {
      return res.status(400).json('A ação não aceita campos no corpo da requisição');
    }

    try {
      const resultado = await acoes[acao](params.data.id);
      if (resultado.status === 'sucesso') return res.json(resultado.dados);
      const erro = errosAcao[resultado.status];
      return res.status(erro.status).json(erro.mensagem);
    } catch (err) {
      console.error('Biblioteca database error', err);
      return res.status(500).json(`Erro ao ${acao} empréstimo. Verificar logs.`);
    }
  };
}

export const renovarEmprestimo = executarAcao('renovar');
export const devolverEmprestimo = executarAcao('devolver');
export const excluirEmprestimo = executarAcao('excluir');
