// valores fixos que se repetem em varias rotas
export type Turno = "Vespertino" | "Noturno";
export type StatusAluno = "Regular" | "Atenção" | "Risco de evasão" | "Evadido";
export type StatusPresenca = "Presente" | "Justificado" | "Falta";

// define o que a rota GET devolve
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
// (o usuario eh criado a partir de nome/email; nao se envia mais o userid)
export interface ICriarAlunoBody {
  ra: string;
  nome: string;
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
  | "DADOS_ATUALIZACAO_INVALIDOS"
  | "DATA_INVALIDA"
  | "DIA_NAO_LETIVO"
  | "EMAIL_JA_CADASTRADO"
  | "IDENTIDADE_JA_CADASTRADA"
  | "MATRICULA_ATIVA_EXISTENTE"
  | "MATRICULA_NAO_EVADIDA";

// formatos padrao de resposta
export interface ISucessoResponse {
  sucesso: true;
}

export interface IErroResponse {
  sucesso: false;
  erro: ErroAlunoCodigo;
}

// resposta do POST /api/alunos: alem do sucesso, devolve o nupe do aluno
export interface ICriarAlunoResponse {
  sucesso: true;
  nupe: number;
}

export type RespostaPadrao = ISucessoResponse | IErroResponse;

// resultados dos repositories
type ErroDeRepository = Exclude<
  ErroAlunoCodigo,
  "ERRO_INTERNO_SERVIDOR" | "PARAMETROS_INVALIDOS" | "DADOS_OBRIGATORIOS_AUSENTES" | "TURNO_INVALIDO" | "DADOS_ATUALIZACAO_INVALIDOS" | "DATA_INVALIDA"
>;

export type ResultadoCriacaoAluno =
  | { ok: true; nupe: number }
  | { ok: false; erro: Extract<ErroDeRepository, "MATRICULA_REPETIDA" | "MATRICULA_ATIVA_EXISTENTE" | "EMAIL_JA_CADASTRADO" | "IDENTIDADE_JA_CADASTRADA"> | "DATA_INVALIDA" };

export type ResultadoAtualizacaoAluno = "ATUALIZADO" | "ALUNO_NAO_ENCONTRADO";

export type ResultadoHistoricoAluno = "ATUALIZADO" | "ALUNO_NAO_ENCONTRADO" | "DIA_NAO_LETIVO";

export type ResultadoReativacao =
  | "REATIVADA"
  | "ALUNO_NAO_ENCONTRADO"
  | "MATRICULA_NAO_EVADIDA"
  | "MATRICULA_REPETIDA";