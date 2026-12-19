import type { Request, Response } from "express";
import { postJustificativa } from "./justificativas.repository";
import { getJustificativasSchema, postJustificativaSchema } from "./justificativas.type";
import { getJustificativas } from "./justificativas.repository";
import { patchJustificativaParamsSchema } from "./justificativas.type";
import { patchJustificativaSchema } from "./justificativas.type";
import { patchJustificativas } from "./justificativas.repository";

export async function criarJustificativa(req: Request, res: Response) {
  const resultado = postJustificativaSchema.safeParse(req.body);
  if (!resultado.success) {
    return res.status(400).json({
      sucesso: false,
      erro: "DADOS_OBRIGATORIOS_AUSENTES",
    });
  }

  try {
    await postJustificativa(resultado.data);
    return res.status(200).json({ sucesso: true });
  } catch (error: any) {
    if (error.message === "ALUNO_NAO_ENCONTRADO") {
      return res.status(404).json({ sucesso: false, erro: "ALUNO_NAO_ENCONTRADO" });
    }

    if (error.message === "DIA_LETIVO_NAO_ENCONTRADO") {
      return res.status(404).json({ sucesso: false, erro: "DIA_LETIVO_NAO_ENCONTRADO" });
    }

    // dia que existe no calendario mas nao conta para o aluno (feriado, cancelado, nivelamento de
    // outro semestre, antes do ingresso ou depois da evasao). Nada eh gravado.
    if (error.message === "DIA_NAO_LETIVO") {
      return res.status(409).json({ sucesso: false, erro: "DIA_NAO_LETIVO" });
    }

    if (error.message === "JUSTIFICATIVA_JA_EXISTENTE") {
      return res.status(409).json({ sucesso: false, erro: "JUSTIFICATIVA_JA_EXISTENTE" });
    }

    console.error("Erro interno ao criar justificativa:", error);
    return res.status(500).json({ sucesso: false, erro: "ERRO_INTERNO_SERVIDOR" });
  }
} 


////////////////////////
// GET JUSTIFICATIVAS //
////////////////////////

export async function listarJustificativas(req: Request, res: Response) {
  const requestParam = getJustificativasSchema.safeParse(req.query);
  if(!requestParam.success) {
    return res.status(400).json({
      sucesso: false,
      erro: "PARAMETROS_INVALIDOS"
    })
  }

  try {
    const ra = requestParam.data.ra?.trim() || undefined;
    const justificativas = await getJustificativas(ra);
    return res.status(200).json(justificativas);
  } catch (error: any) {
    if (error.message === "ALUNO_NAO_ENCONTRADO") {
      return res.status(404).json({
        sucesso: false,
        erro: "ALUNO_NAO_ENCONTRADO"
      });
    }

    console.error("Erro interno ao listar justificativas", error);
    return res.status(500).json({
      sucesso: false,
      erro: "ERRO_INTERNO_SERVIDOR"
    })
  }

}


////////////////////////
//PATCH JUSTIFICATIVAS//
////////////////////////

export async function atualizarStatusJustificativas(req: Request, res: Response) {
  const resultadoIdParam = patchJustificativaParamsSchema.safeParse(req.params);
  if (!resultadoIdParam.success) {
    return res.status(400).json({
      sucesso: false,
      erro: "PARAMETROS_INVALIDOS",
    });
  }

  const resultadoStatusAnalise = patchJustificativaSchema.safeParse(req.body);
  if (!resultadoStatusAnalise.success) {
    return res.status(400).json({
      sucesso: false,
      erro: "STATUS_ANALISE_INVALIDO",
    });
  }

  try {
    await patchJustificativas(
      resultadoIdParam.data.id,
      resultadoStatusAnalise.data.statusAnalise,
    );
    return res.status(200).json({ sucesso: true });
  } catch (error: any) {
    if (error.message === "JUSTIFICATIVA_NAO_ENCONTRADA") {
      return res.status(404).json({
        sucesso: false,
        erro: "JUSTIFICATIVA_NAO_ENCONTRADA",
      });
    }

    console.error("Erro interno ao atualizar status da justificativa:", error);
    return res.status(500).json({
      sucesso: false,
      erro: "ERRO_INTERNO_SERVIDOR",
    });
  }
}