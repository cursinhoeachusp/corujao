// define exatamente o que a rota GET devolve
export interface IAlunoResponse {
  ra: string;
  nome: string;
  frequencia: number;
  status: string;
  faltasConsecutivas: number;
  faltasNaSemana: number;
}

// define o que eh aceito na URL da rota GET (tudo na query string vem como texto/opcional)
export interface IGetAlunosQuery {
  status?: string;
  evadidos?: string; // true ou false em string
  ordem?: string;
}

// define o que precisa vir no body do POST /api/alunos
export interface ICriarAlunoBody {
  ra: string;
  nome: string;
  userid: string;
  email: string;
  identidade: string;
  turno: "Vespertino" | "Noturno"; 
  dataIngresso: string;
}

// define o que vem no body do PATCH do turno
export interface IAtualizarTurnoBody {
  novoTurno: "Vespertino" | "Noturno";
}

// define o formato de cada dia dentro do array de historico
export interface IDiaHistorico {
  dia: number;
  status: "Presente" | "Justificado" | "Falta"; /
}

// Define o body do status-historico.
 export interface IAtualizarStatusHistoricoBody {
  status: string;
  mes?: number; 
  ano?: number;
  historico?: IDiaHistorico[]; 
}