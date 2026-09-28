// response enviada na rota GET /api/justificativas

export interface IGetJustificativasResponse {
    id: string;
    ra: string;
    nome: string;
    turno: string;
    datasFalta: string[];
    motivo: string;
    statusAnalise: "aprovado" | "reprovado" | "pendente";
    dataEnvio: string;
} 

// Define o que é aceito na URL (ex: ?ra=202401013)

export interface IGetJustificativasQuery {
    ra?: string;
}

export interface IPatchJustificativaParams {
    id?: string;
}

export interface IPatchJustificativaBody {
    statusAnalise: "Aprovado" | "Rejeitado";
}

export interface IPostJustificativaBody {
    ra: string;
    datasFalta: string[];
    motivo: string;
}