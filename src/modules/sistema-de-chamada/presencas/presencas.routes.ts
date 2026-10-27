import type { Request, Response } from "express";
import { Router } from "express";
import type { IRegistrarPresencaBody, RespostaPadrao } from "./presencas.types";

export const presencasRoutes = Router();

// constantes e helpers

// o "dia" da presenca eh o dia no fuso da escola, e nao o do servidor (que costuma rodar em UTC).
// sem isso, uma presenca as 22h poderia cair no dia seguinte.
const FUSO_HORARIO = "America/Sao_Paulo";

// devolve a data de hoje no formato YYYY-MM-DD, no fuso de SP
const dataHoje = (): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_HORARIO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

// texto ausente = undefined, null, nao-string ou string vazia/so espacos
const textoAusente = (valor: unknown): boolean =>
  typeof valor !== "string" || valor.trim() === "";

// normaliza nome para comparacao: ignora maiusculas, acentos e espacos repetidos
const normalizarNome = (nome: string): string =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

// dados mockados

const alunosMock: { ra: string; nome: string }[] = [
  { ra: "202601001", nome: "Ana Santos" },
  { ra: "202601013", nome: "Beatriz Silva" },
  { ra: "202601005", nome: "Marcos Pereira" },
  { ra: "202601020", nome: "Diego Souza" },
  { ra: "202601021", nome: "Diego Souza" }, // homonimo de proposito, para testar NOME_AMBIGUO
  { ra: "202501007", nome: "Fernanda Lima" },
];

const presencasMock: { ra: string; data: string; registradaEm: string }[] = [];

// ---------------------------------------------------------------------------
// POST /api/presencas
// ---------------------------------------------------------------------------

presencasRoutes.post(
  "/",
  (
    req: Request<{}, RespostaPadrao, Partial<IRegistrarPresencaBody>>,
    res: Response<RespostaPadrao>,
  ) => {
    try {
      const { ra, nome } = req.body ?? {};

      // precisa de RA ou nome (basta um dos dois)
      if (textoAusente(ra) && textoAusente(nome)) {
        return res
          .status(400)
          .json({ sucesso: false, erro: "DADOS_OBRIGATORIOS_AUSENTES" });
      }

      // localiza o aluno: RA tem prioridade; sem RA, procura pelo nome
      let aluno: { ra: string; nome: string } | undefined;

      if (!textoAusente(ra)) {
        aluno = alunosMock.find((a) => a.ra === (ra as string).trim());
      } else {
        const nomeBuscado = normalizarNome(nome as string);
        const encontrados = alunosMock.filter(
          (a) => normalizarNome(a.nome) === nomeBuscado,
        );

        // homonimos nao da para adivinhar quem eh, entao pede para usar o RA
        if (encontrados.length > 1) {
          return res.status(409).json({ sucesso: false, erro: "NOME_AMBIGUO" });
        }
        aluno = encontrados[0];
      }

      if (!aluno) {
        return res
          .status(404)
          .json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
      }

      // uma presenca por aluno por dia
      const hoje = dataHoje();
      const jaRegistrada = presencasMock.some(
        (p) => p.ra === aluno!.ra && p.data === hoje,
      );
      if (jaRegistrada) {
        return res
          .status(409)
          .json({ sucesso: false, erro: "PRESENCA_JA_REGISTRADA" });
      }

      presencasMock.push({
        ra: aluno.ra,
        data: hoje,
        registradaEm: new Date().toISOString(),
      });

      return res.status(201).json({ sucesso: true });
    } catch {
      return res
        .status(500)
        .json({ sucesso: false, erro: "ERRO_INTERNO_SERVIDOR" });
    }
  },
);

module.exports = presencasRoutes;
