// define o que vem no body do POST /api/presencas
// RA e nome sao opcionais individualmente, mas pelo menos um dos dois precisa vir
// Se os dois vierem, o RA tem prioridade e o nome eh ignorado.
export interface IRegistrarPresencaBody {
  ra?: string;
  nome?: string;
}

// como o aluno eh identificado na hora de registrar a presenca (RA ou nome)
export type IdentificadorAluno = { ra: string } | { nome: string };

// codigos de erro que o modulo de presencas pode devolver
export type ErroPresencaCodigo =
  | "ERRO_INTERNO_SERVIDOR"
  | "DADOS_OBRIGATORIOS_AUSENTES"
  | "ALUNO_NAO_ENCONTRADO"
  | "NOME_AMBIGUO"
  | "DIA_NAO_LETIVO"
  | "PRESENCA_JA_REGISTRADA";

// resultado do repository: ou a presenca foi registrada, ou o motivo de nao ter sido.
export type ResultadoRegistroPresenca = "REGISTRADA" | Exclude<ErroPresencaCodigo, "ERRO_INTERNO_SERVIDOR" | "DADOS_OBRIGATORIOS_AUSENTES">;

// formatos padrao de resposta
export interface ISucessoResponse {
  sucesso: true;
}

export interface IErroResponse {
  sucesso: false;
  erro: ErroPresencaCodigo;
}

export type RespostaPadrao = ISucessoResponse | IErroResponse;