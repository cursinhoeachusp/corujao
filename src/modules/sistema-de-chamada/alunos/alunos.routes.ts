import type { Request, Response } from "express";
import { Router } from "express";
import type {
  IAlunoResponse,
  IAtualizarHistoricoBody,
  IAtualizarTurnoBody,
  ICriarAlunoBody,
  ICriarAlunoResponse,
  IErroResponse,
  IGetAlunosQuery,
  IRaParams,
  IReativarMatriculaBody,
  RespostaPadrao,
  StatusAluno,
  StatusAlunoQuery,
  Turno,
} from "./alunos.types.js";
import {
  atualizarHistoricoAluno,
  atualizarTurnoAluno,
  criarAluno,
  listarAlunos,
  reativarMatricula,
} from "./alunos.repository.js";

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
const STATUS_QUERY: readonly string[] = ["regular", "emAtencao", "riscoEvasao"];

const ehStatusQuery = (valor: unknown): valor is StatusAlunoQuery =>
  typeof valor === "string" && STATUS_QUERY.includes(valor);

const ehTurno = (valor: unknown): valor is Turno =>
  typeof valor === "string" && TURNOS.includes(valor);

const ehStatusAluno = (valor: unknown): valor is StatusAluno =>
  typeof valor === "string" && STATUS_ALUNO.includes(valor);

const textoAusente = (valor: unknown): boolean =>
  typeof valor !== "string" || valor.trim() === "";

const ehDataValida = (valor: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split("-").map(Number) as [number, number, number];
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
};

// GET /api/alunos

alunosRoutes.get(
  "/",
  async (
    req: Request<{}, IAlunoResponse[] | IErroResponse, any, IGetAlunosQuery>,
    res: Response<IAlunoResponse[] | IErroResponse>,
  ) => {
    // erros do banco nao precisam de try/catch: o Express 5 os repassa ao middleware central
    const { status, evadidos, ordem } = req.query as Record<string, unknown>;

    const statusInvalido = status !== undefined && !ehStatusQuery(status);
    const evadidosInvalido =
      evadidos !== undefined && evadidos !== "true" && evadidos !== "false";
    const ordemInvalida = ordem !== undefined && ordem !== "faltasSemanaDesc";
    if (statusInvalido || evadidosInvalido || ordemInvalida) {
      res.status(400).json({ sucesso: false, erro: "PARAMETROS_INVALIDOS" });
      return;
    }

    const alunos = await listarAlunos({
      status: ehStatusQuery(status) ? status : undefined,
      evadidos: evadidos === "true",
      ordem: ordem === "faltasSemanaDesc" ? "faltasSemanaDesc" : undefined,
    });
    res.json(alunos);
  },
);

// POST /api/alunos

alunosRoutes.post(
  "/",
  async (
    req: Request<{}, RespostaPadrao | ICriarAlunoResponse, Partial<ICriarAlunoBody>>,
    res: Response<RespostaPadrao | ICriarAlunoResponse>,
  ) => {
    const { ra, nome, email, identidade, turno, dataIngresso } = req.body ?? {};

    const camposObrigatorios = [ra, nome, email, identidade, turno, dataIngresso];
    if (camposObrigatorios.some(textoAusente)) {
      res.status(400).json({ sucesso: false, erro: "DADOS_OBRIGATORIOS_AUSENTES" });
      return;
    }

    if (!ehTurno(turno)) {
      res.status(400).json({ sucesso: false, erro: "TURNO_INVALIDO" });
      return;
    }

    if (!ehDataValida((dataIngresso as string).trim())) {
      res.status(400).json({ sucesso: false, erro: "DATA_INVALIDA" });
      return;
    }

    const resultado = await criarAluno({
      ra: (ra as string).trim(),
      nome: (nome as string).trim(),
      email: (email as string).trim().toLowerCase(),
      identidade: (identidade as string).trim(),
      turno,
      dataIngresso: (dataIngresso as string).trim(),
    });

    if (!resultado.ok) {
      // data de ingresso anterior a da ultima matricula eh dado invalido (400); o resto eh conflito (409)
      res
        .status(resultado.erro === "DATA_INVALIDA" ? 400 : 409)
        .json({ sucesso: false, erro: resultado.erro });
      return;
    }

    res.status(201).json({ sucesso: true, nupe: resultado.nupe });
  },
);

// PATCH /api/alunos/:ra/turno

alunosRoutes.patch(
  "/:ra/turno",
  async (
    req: Request<IRaParams, RespostaPadrao, Partial<IAtualizarTurnoBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    const novoTurno = req.body?.novoTurno;
    if (!ehTurno(novoTurno)) {
      res.status(400).json({ sucesso: false, erro: "TURNO_INVALIDO" });
      return;
    }

    const resultado = await atualizarTurnoAluno(req.params.ra, novoTurno);
    if (resultado === "ALUNO_NAO_ENCONTRADO") {
      res.status(404).json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
      return;
    }

    res.json({ sucesso: true });
  },
);

// PATCH /api/alunos/:ra/historico

alunosRoutes.patch(
  "/:ra/historico",
  async (
    req: Request<IRaParams, RespostaPadrao, Partial<IAtualizarHistoricoBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    const { status, mes, ano, historico } = req.body ?? {};

    const mesValido =
      Number.isInteger(mes) && (mes as number) >= 1 && (mes as number) <= 12;
    const anoValido =
      Number.isInteger(ano) && (ano as number) > 0 && (ano as number) <= 9999;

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

    if (!ehStatusAluno(status) || !mesValido || !anoValido || !historicoValido) {
      res
        .status(400)
        .json({ sucesso: false, erro: "DADOS_ATUALIZACAO_INVALIDOS" });
      return;
    }

    const resultado = await atualizarHistoricoAluno(req.params.ra, {
      status,
      mes: mes as number,
      ano: ano as number,
      historico: historico as IAtualizarHistoricoBody["historico"],
    });

    if (resultado === "ALUNO_NAO_ENCONTRADO") {
      res.status(404).json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
      return;
    }
    if (resultado === "DIA_NAO_LETIVO") {
      res.status(409).json({ sucesso: false, erro: "DIA_NAO_LETIVO" });
      return;
    }

    res.json({ sucesso: true });
  },
);

// PATCH /api/alunos/:ra/matricula/reativar

alunosRoutes.patch(
  "/:ra/matricula/reativar",
  async (
    req: Request<IRaParams, RespostaPadrao, Partial<IReativarMatriculaBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    if (!ehStatusAluno(req.body?.status)) {
      res
        .status(400)
        .json({ sucesso: false, erro: "DADOS_ATUALIZACAO_INVALIDOS" });
      return;
    }

    const resultado = await reativarMatricula(req.params.ra);

    if (resultado === "ALUNO_NAO_ENCONTRADO") {
      res.status(404).json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
      return;
    }
    if (resultado !== "REATIVADA") {
      res.status(409).json({ sucesso: false, erro: resultado });
      return;
    }

    res.json({ sucesso: true });
  },
);