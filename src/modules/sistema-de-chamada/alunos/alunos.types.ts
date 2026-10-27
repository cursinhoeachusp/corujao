// valores fixos que se repetem em varias rotas
export type Turno = "Vespertino" | "Noturno";
export type StatusAluno = "Regular" | "Atenção" | "Risco de evasão" | "Evadido";
export type StatusPresenca = "Presente" | "Justificado" | "Falta";

// define exatamente o que a rota GET devolve
export interface IAlunoResponse {
  ra: string;
  nome: string;
  frequencia: number;
  status: StatusAluno;
  faltasConsecutivas: number;
  faltasNaSemana: number;
}

// valores aceitos em ?status= (vocabulario da URL, diferente de StatusAluno)
export type StatusAlunoQuery = "regular" | "emAtencao" | "riscoEvasao";

// define o que eh aceito na URL da rota GET (tudo eh opcional).
// obs: em tempo de execucao a query string pode ter qualquer texto, entao a rota valida esses valores
export interface IGetAlunosQuery {
  status?: StatusAlunoQuery;
  evadidos?: "true" | "false";
  ordem?: "faltasSemanaDesc";
}

// define o parametro de URL das rotas /api/alunos/:ra/...
export interface IRaParams {
  ra: string;
}

// define o que precisa vir no body do POST /api/alunos
export interface ICriarAlunoBody {
  ra: string;
  nome: string;
  userid: string;
  email: string;
  identidade: string;
  turno: Turno;
  dataIngresso: string; // YYYY-MM-DD
}

// define o que vem no body do PATCH do turno
export interface IAtualizarTurnoBody {
  novoTurno: Turno;
}

// define o formato de cada dia dentro do array de historico
export interface IDiaHistorico {
  dia: number;
  status: StatusPresenca;
}

// define o body do PATCH /api/alunos/:ra/historico
export interface IAtualizarHistoricoBody {
  status: StatusAluno;
  mes: number;
  ano: number;
  historico: IDiaHistorico[];
}

// define o body do PATCH /api/alunos/:ra/matricula/reativar
export interface IReativarMatriculaBody {
  status: StatusAluno;
}

// codigos de erro que o modulo de alunos pode devolver
export type ErroAlunoCodigo =
  | "ERRO_INTERNO_SERVIDOR"
  | "PARAMETROS_INVALIDOS"
  | "DADOS_OBRIGATORIOS_AUSENTES"
  | "MATRICULA_REPETIDA"
  | "ALUNO_NAO_ENCONTRADO"
  | "TURNO_INVALIDO"
  | "DADOS_ATUALIZACAO_INVALIDOS";

// formatos padrao de resposta
export interface ISucessoResponse {
  sucesso: true;
}

export interface IErroResponse {
  sucesso: false;
  erro: ErroAlunoCodigo;
}

export type RespostaPadrao = ISucessoResponse | IErroResponse;