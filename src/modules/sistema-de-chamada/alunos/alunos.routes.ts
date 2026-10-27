import type { Request, Response } from "express";
import { Router } from "express";
import type {
  IAlunoResponse,
  IAtualizarHistoricoBody,
  IAtualizarTurnoBody,
  ICriarAlunoBody,
  IErroResponse,
  IGetAlunosQuery,
  IRaParams,
  IReativarMatriculaBody,
  RespostaPadrao,
  StatusAluno,
  StatusAlunoQuery,
  Turno,
} from "./alunos.types";

export const alunosRoutes = Router();

// constantes e helpers

const TURNOS: readonly string[] = ["Vespertino", "Noturno"];
const STATUS_ALUNO: readonly string[] = [
  "Regular",
  "Atenção",
  "Risco de evasão",
  "Evadido",
];
const STATUS_PRESENCA: readonly string[] = ["Presente", "Justificado", "Falta"];

// traduz o valor da query string (?status=...) para o status que o aluno tem
const STATUS_QUERY_PARA_STATUS: Record<StatusAlunoQuery, StatusAluno> = {
  regular: "Regular",
  emAtencao: "Atenção",
  riscoEvasao: "Risco de evasão",
};

const ehStatusQuery = (valor: unknown): valor is StatusAlunoQuery =>
  typeof valor === "string" &&
  Object.prototype.hasOwnProperty.call(STATUS_QUERY_PARA_STATUS, valor);

const ehTurno = (valor: unknown): valor is Turno =>
  typeof valor === "string" && TURNOS.includes(valor);

const ehStatusAluno = (valor: unknown): valor is StatusAluno =>
  typeof valor === "string" && STATUS_ALUNO.includes(valor);

// texto ausente = undefined, null, nao-string ou string vazia/so espacos
const textoAusente = (valor: unknown): boolean =>
  typeof valor !== "string" || valor.trim() === "";

// dados mockados

const alunosMock: IAlunoResponse[] = [
  {
    ra: "202601001",
    nome: "Ana Santos",
    frequencia: 85,
    status: "Regular",
    faltasConsecutivas: 0,
    faltasNaSemana: 0,
  },
  {
    ra: "202601013",
    nome: "Beatriz Silva",
    frequencia: 73,
    status: "Atenção",
    faltasConsecutivas: 2,
    faltasNaSemana: 2,
  },
  {
    ra: "202601005",
    nome: "Marcos Pereira",
    frequencia: 90,
    status: "Regular",
    faltasConsecutivas: 1,
    faltasNaSemana: 3,
  },
  {
    ra: "202601020",
    nome: "Diego Souza",
    frequencia: 68,
    status: "Risco de evasão",
    faltasConsecutivas: 1,
    faltasNaSemana: 1,
  },
  {
    ra: "202501007",
    nome: "Fernanda Lima",
    frequencia: 28,
    status: "Evadido",
    faltasConsecutivas: 5,
    faltasNaSemana: 0,
  },
];

// matriculas ja existentes (ra + data de ingresso), usado para detectar MATRICULA_REPETIDA
const matriculasMock: { ra: string; dataIngresso: string }[] = [
  { ra: "202601001", dataIngresso: "2026-02-01" },
  { ra: "202601013", dataIngresso: "2026-02-01" },
];

const alunoExiste = (ra: string): boolean =>
  alunosMock.some((a) => a.ra === ra);

// ---------------------------------------------------------------------------
// GET /api/alunos
// ---------------------------------------------------------------------------

alunosRoutes.get(
  "/",
  (
    req: Request<{}, IAlunoResponse[] | IErroResponse, any, IGetAlunosQuery>,
    res: Response<IAlunoResponse[] | IErroResponse>,
  ) => {
    try {
      const { status, evadidos, ordem } = req.query as Record<string, unknown>;

      const statusInvalido = status !== undefined && !ehStatusQuery(status);
      const evadidosInvalido =
        evadidos !== undefined && evadidos !== "true" && evadidos !== "false";
      const ordemInvalida = ordem !== undefined && ordem !== "faltasSemanaDesc";
      if (statusInvalido || evadidosInvalido || ordemInvalida) {
        return res
          .status(400)
          .json({ sucesso: false, erro: "PARAMETROS_INVALIDOS" });
      }

      let alunos = alunosMock.filter((a) =>
        evadidos === "true" ? a.status === "Evadido" : a.status !== "Evadido",
      );

      if (ehStatusQuery(status)) {
        const statusAlvo = STATUS_QUERY_PARA_STATUS[status];
        alunos = alunos.filter((a) => a.status === statusAlvo);
      }

      // aba "Faltas na Semana": mais faltas no topo
      if (ordem === "faltasSemanaDesc") {
        alunos = [...alunos].sort(
          (a, b) => b.faltasNaSemana - a.faltasNaSemana,
        );
      }

      return res.json(alunos);
    } catch {
      return res
        .status(500)
        .json({ sucesso: false, erro: "ERRO_INTERNO_SERVIDOR" });
    }
  },
);

// ---------------------------------------------------------------------------
// POST /api/alunos
// ---------------------------------------------------------------------------

alunosRoutes.post(
  "/",
  (
    req: Request<{}, RespostaPadrao, Partial<ICriarAlunoBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    const { ra, nome, userid, email, identidade, turno, dataIngresso } =
      req.body ?? {};

    const camposObrigatorios = [
      ra,
      nome,
      userid,
      email,
      identidade,
      turno,
      dataIngresso,
    ];
    if (camposObrigatorios.some(textoAusente)) {
      return res
        .status(400)
        .json({ sucesso: false, erro: "DADOS_OBRIGATORIOS_AUSENTES" });
    }

    if (!ehTurno(turno)) {
      return res.status(400).json({ sucesso: false, erro: "TURNO_INVALIDO" });
    }

    // aluno reentrante mantem o RA, entao o que nao pode repetir eh a data da matricula
    const matriculaRepetida = matriculasMock.some(
      (m) => m.ra === ra && m.dataIngresso === dataIngresso,
    );
    if (matriculaRepetida) {
      return res
        .status(409)
        .json({ sucesso: false, erro: "MATRICULA_REPETIDA" });
    }

    matriculasMock.push({
      ra: ra as string,
      dataIngresso: dataIngresso as string,
    });
    if (!alunoExiste(ra as string)) {
      alunosMock.push({
        ra: ra as string,
        nome: nome as string,
        frequencia: 100,
        status: "Regular",
        faltasConsecutivas: 0,
        faltasNaSemana: 0,
      });
    }

    return res.status(201).json({ sucesso: true });
  },
);

// ---------------------------------------------------------------------------
// PATCH /api/alunos/:ra/turno
// ---------------------------------------------------------------------------

alunosRoutes.patch(
  "/:ra/turno",
  (
    req: Request<IRaParams, RespostaPadrao, Partial<IAtualizarTurnoBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    const { ra } = req.params;

    if (!alunoExiste(ra)) {
      return res
        .status(404)
        .json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
    }

    if (!ehTurno(req.body?.novoTurno)) {
      return res.status(400).json({ sucesso: false, erro: "TURNO_INVALIDO" });
    }

    return res.json({ sucesso: true });
  },
);

// ---------------------------------------------------------------------------
// PATCH /api/alunos/:ra/historico
// ---------------------------------------------------------------------------

alunosRoutes.patch(
  "/:ra/historico",
  (
    req: Request<IRaParams, RespostaPadrao, Partial<IAtualizarHistoricoBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    const { ra } = req.params;

    if (!alunoExiste(ra)) {
      return res
        .status(404)
        .json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
    }

    const { status, mes, ano, historico } = req.body ?? {};

    const mesValido =
      Number.isInteger(mes) && (mes as number) >= 1 && (mes as number) <= 12;
    const anoValido = Number.isInteger(ano) && (ano as number) > 0;

    let historicoValido = Array.isArray(historico) && historico.length > 0;
    if (historicoValido && mesValido && anoValido) {
      const diasNoMes = new Date(ano as number, mes as number, 0).getDate();
      historicoValido = (historico as unknown[]).every((item) => {
        const { dia, status: statusDia } = (item ?? {}) as {
          dia?: unknown;
          status?: unknown;
        };
        return (
          Number.isInteger(dia) &&
          (dia as number) >= 1 &&
          (dia as number) <= diasNoMes &&
          typeof statusDia === "string" &&
          STATUS_PRESENCA.includes(statusDia)
        );
      });
    }

    if (
      !ehStatusAluno(status) ||
      !mesValido ||
      !anoValido ||
      !historicoValido
    ) {
      return res
        .status(400)
        .json({ sucesso: false, erro: "DADOS_ATUALIZACAO_INVALIDOS" });
    }

    return res.json({ sucesso: true });
  },
);

// ---------------------------------------------------------------------------
// PATCH /api/alunos/:ra/matricula/reativar
// ---------------------------------------------------------------------------

alunosRoutes.patch(
  "/:ra/matricula/reativar",
  (
    req: Request<IRaParams, RespostaPadrao, Partial<IReativarMatriculaBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    const { ra } = req.params;

    if (!alunoExiste(ra)) {
      return res
        .status(404)
        .json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
    }

    if (!ehStatusAluno(req.body?.status)) {
      return res
        .status(400)
        .json({ sucesso: false, erro: "DADOS_ATUALIZACAO_INVALIDOS" });
    }

    return res.json({ sucesso: true });
  },
);

module.exports = alunosRoutes;
