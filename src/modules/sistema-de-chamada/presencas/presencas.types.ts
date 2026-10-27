// define o que vem no body do POST /api/presencas.
// RA e nome sao opcionais individualmente, mas pelo menos um dos dois precisa vir
// se os dois vierem, o RA tem prioridade e o nome eh ignorado.
export interface IRegistrarPresencaBody {
  ra?: string;
  nome?: string;
}

// codigos de erro que o modulo de presencas pode devolver
export type ErroPresencaCodigo =
  | "ERRO_INTERNO_SERVIDOR"
  | "DADOS_OBRIGATORIOS_AUSENTES"
  | "ALUNO_NAO_ENCONTRADO"
  | "NOME_AMBIGUO"
  | "PRESENCA_JA_REGISTRADA";

// formatos padrao de resposta
export interface ISucessoResponse {
  sucesso: true;
}

export interface IErroResponse {
  sucesso: false;
  erro: ErroPresencaCodigo;
}

export type RespostaPadrao = ISucessoResponse | IErroResponse;