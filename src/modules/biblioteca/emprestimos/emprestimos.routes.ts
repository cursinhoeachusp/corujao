import { Router } from 'express';
import {
  criarEmprestimo, devolverEmprestimo, excluirEmprestimo, listarEmprestimos, renovarEmprestimo,
} from './emprestimos.handler.js';

export const emprestimosRoutes = Router();

emprestimosRoutes.get('/', listarEmprestimos);
emprestimosRoutes.post('/', criarEmprestimo);
emprestimosRoutes.post('/:id/renovar', renovarEmprestimo);
emprestimosRoutes.post('/:id/devolver', devolverEmprestimo);
emprestimosRoutes.delete('/:id', excluirEmprestimo);
