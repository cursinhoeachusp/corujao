// valores fixos usados nas rotas de dias letivos
export type TurnoDiaLetivo = "Vespertino" | "Noturno";
export type StatusDiaLetivo = "Normal" | "Feriado" | "Cancelado" | "Nivelamento";

// define exatamente o que a rota GET devolve (um item por dia + turno)
export interface IDiaLetivoResponse {
  id: string; // uuid
  data: string; // YYYY-MM-DD
  turno: TurnoDiaLetivo;
  status: StatusDiaLetivo;
}

// define o que eh aceito na URL da rota GET 
export interface IGetDiasLetivosQuery {
  mes?: string;
  ano?: string; 
}

// define o parametro de URL do PATCH /api/dias-letivos/:id/status
export interface IDiaLetivoParams {
  id: string; // uuid
}

// define o que vem no body do PATCH do status
export interface IAtualizarStatusDiaBody {
  status: StatusDiaLetivo;
}

// codigos de erro que o modulo de dias letivos pode devolver
export type ErroDiaLetivoCodigo =
  | "ERRO_INTERNO_SERVIDOR"
  | "PARAMETROS_INVALIDOS"
  | "DIA_LETIVO_NAO_ENCONTRADO"
  | "STATUS_DIA_INVALIDO";

// formatos padrao de resposta
export interface ISucessoResponse {
  sucesso: true;
}

export interface IErroResponse {
  sucesso: false;
  erro: ErroDiaLetivoCodigo;
}

export type RespostaPadrao = ISucessoResponse | IErroResponse;