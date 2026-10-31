import { listarAlunos } from "../alunos/alunos.repository.js";
import type { StatusAluno } from "../alunos/alunos.types.js";
import type { IDashboardDados } from "./estatisticas.types.js";

// Regras que o repository aplica
//
// - Os cards do painel precisam bater sempre com a lista de alunos. Por isso a contagem
//   parte de listarAlunos(), a mesma funcao do GET /api/alunos.
//   o status (Regular / Atencao / Risco de evasao) eh calculado em um unico lugar, e uma
//   mudanca nos limites vale para a lista e para o dashboard ao mesmo tempo.
// - Considera so alunos ativos: evadidos (e matriculas concluidas) ficam de fora de todos
//   os campos, inclusive de totalAlunos ("metricas atuais de todos os alunos ativos").
// - totalAlunos = regulares + emAtencao + riscoEvasao.

// conta os alunos por situacao. evadidos nao entram em nenhum campo, inclusive no total
export function calcularDashboard(statusAlunos: StatusAluno[]): IDashboardDados {
  const ativos = statusAlunos.filter((s) => s !== "Evadido");

  const regulares = ativos.filter((s) => s === "Regular").length;
  const emAtencao = ativos.filter((s) => s === "Atenção").length;
  const riscoEvasao = ativos.filter((s) => s === "Risco de evasão").length;

  return { totalAlunos: ativos.length, regulares, emAtencao, riscoEvasao };
}

export async function obterDashboard(): Promise<IDashboardDados> {
  const alunosAtivos = await listarAlunos({ evadidos: false });
  return calcularDashboard(alunosAtivos.map((aluno) => aluno.status));
}