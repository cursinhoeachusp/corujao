// considera apenas alunos ativos: evadidos ficam de fora de todos os campos.
export interface IDashboardDados {
  totalAlunos: number;
  regulares: number;
  emAtencao: number;
  riscoEvasao: number;
}
 
// define exatamente o que a rota GET /api/estatisticas/dashboard devolve
export interface IDashboardResponse {
  sucesso: true;
  dados: IDashboardDados;
}
 
// codigos de erro que o modulo de estatisticas pode devolver
export type ErroEstatisticaCodigo = "ERRO_INTERNO_SERVIDOR";
 
export interface IErroResponse {
  sucesso: false;
  erro: ErroEstatisticaCodigo;
}