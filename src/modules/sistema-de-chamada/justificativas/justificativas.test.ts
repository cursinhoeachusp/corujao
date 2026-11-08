import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { executarTransacao, pool } from "../../../config/db";
import { criarJustificativa } from "./justificativas.handler";

function simularResponse() {
  const res: any = { statusFinal: 200, jsonFinal: null };
  res.status = (code: number) => {
    res.statusFinal = code;
    return res;
  };
  res.json = (data: any) => {
    res.jsonFinal = data;
    return res;
  };
  return res;
}

test("POST / - Erro 400: Zod bloqueia requisição sem dados obrigatórios", async () => {
  const req = { body: {} } as Request;
  const res = simularResponse();
  await criarJustificativa(req, res as Response);

  assert.equal(res.statusFinal, 400);
  assert.equal(res.jsonFinal.sucesso, false);
  assert.equal(res.jsonFinal.erro, "DADOS_OBRIGATORIOS_AUSENTES");
});

test("POST / - Erro 404: Retorna erro se o RA do aluno não existir no banco", async () => {
  const req = {
    body: { ra: "RA_INEXISTENTE", datasFalta: ["2026-05-21"], motivo: "Teste" },
  } as Request;
  const res = simularResponse();
  await criarJustificativa(req, res as Response);

  assert.equal(res.statusFinal, 404);
  assert.equal(res.jsonFinal.erro, "ALUNO_NAO_ENCONTRADO");
});

test("POST / - Erro 404: Retorna erro se o dia letivo não existir", async () => {
  const req = {
    body: { ra: "202601001", datasFalta: ["2099-01-01"], motivo: "Teste" },
  } as Request;
  const res = simularResponse();
  await criarJustificativa(req, res as Response);

  assert.equal(res.statusFinal, 404);
  assert.equal(res.jsonFinal.erro, "DIA_LETIVO_NAO_ENCONTRADO");
});

test("POST / - Sucesso 200 e Erro 409 (Justificativa Duplicada)", async () => {
  const motivoTeste = "Falta por motivo de teste de integracao real";
  const dataTeste = "2026-05-23";
  const raTeste = "202601001";

  await pool.query(
    `
      INSERT INTO atenadados.dias_letivos (id, data, turno, status)
      VALUES (gen_random_uuid(), $1, 'Noturno', 'Normal')
      ON CONFLICT (data, turno) DO NOTHING
    `,
    [dataTeste],
  );

  const req = {
    body: { ra: raTeste, datasFalta: [dataTeste], motivo: motivoTeste },
  } as Request;

  try {
    const resSucesso = simularResponse();
    await criarJustificativa(req, resSucesso as Response);
    assert.equal(resSucesso.statusFinal, 200);
    assert.equal(resSucesso.jsonFinal.sucesso, true);

    const verificacaoBd = await pool.query(
      `SELECT status FROM atenadados.justificativas WHERE motivo = $1`,
      [motivoTeste],
    );
    assert.equal(verificacaoBd.rows.length, 1);
    assert.equal(verificacaoBd.rows[0].status, "pendente");

    const resDuplicado = simularResponse();
    await criarJustificativa(req, resDuplicado as Response);
    assert.equal(resDuplicado.statusFinal, 409);
    assert.equal(resDuplicado.jsonFinal.erro, "JUSTIFICATIVA_JA_EXISTENTE");
  } finally {
    await pool.query(
      `
        DELETE FROM atenadados.presencas
        WHERE id_matricula = (
          SELECT id
          FROM atenadados.matriculas
          WHERE id_aluno = (
            SELECT id
            FROM atenadados.alunos
            WHERE ra = $1
          )
          ORDER BY data_ingresso DESC
          LIMIT 1
        )
        AND id_dia_letivo = (
          SELECT id
          FROM atenadados.dias_letivos
          WHERE data = $2 AND turno = 'Noturno'
        )
      `,
      [raTeste, dataTeste],
    );
  }
});

test("POST / Sucesso: 200: Justificativa para mais de um dia letivo", async () => {
  const motivoTeste = "Teste motivo teste";
  const datasFaltaTeste = ["2026-09-10", "2026-09-11", "2026-09-12"];
  const raTeste = "202601001";

  await pool.query(
    `
        INSERT INTO atenadados.dias_letivos(id, data, turno, status)
        VALUES
        (gen_random_uuid(), $1, 'Noturno', 'Normal'),
        (gen_random_uuid(), $2, 'Noturno', 'Normal'),
        (gen_random_uuid(), $3, 'Noturno', 'Normal')
        ON CONFLICT (data, turno) DO NOTHING

        `,
    [datasFaltaTeste[0], datasFaltaTeste[1], datasFaltaTeste[2]],
  );

  try {
    const req = {
      body: { ra: raTeste, datasFalta: datasFaltaTeste, motivo: motivoTeste },
    } as Request;
    const res = simularResponse();
    await criarJustificativa(req, res as Response);
    assert.equal(res.statusFinal, 200);
  } finally {
    // Deletar os registros criados nesse teste
    await pool.query(
      `
          DELETE from atenadados.presencas
          WHERE id_matricula = ( 
            SELECT id FROM atenadados.matriculas
            WHERE id_aluno = (
              SELECT id FROM atenadados.alunos WHERE ra = $1
            )
            
            ORDER BY data_ingresso DESC
            LIMIT 1
          )
          
          AND id_dia_letivo IN (
          SELECT id FROM atenadados.dias_letivos WHERE data IN ($2, $3, $4))

            
          `,
      [raTeste, datasFaltaTeste[0], datasFaltaTeste[1], datasFaltaTeste[2]],
    );

    await pool.query(
      `
          DELETE FROM atenadados.dias_letivos WHERE data in ($1, $2, $3)`,
      [datasFaltaTeste[0], datasFaltaTeste[1], datasFaltaTeste[2]],
    );
  }
});

test("POST / Erro 500: Justificativa para mais de um dia letivo, sendo um deles inválido", async () => {
  const dataTeste = ["2026-01-01", "2026-01-02", "2004-07-25"];
  const raTeste = "202601001";
  const motivo = "Motivo teste ultimo teste";

  await pool.query(
    `INSERT INTO atenadados.dias_letivos(id, data, turno, status)
      VALUES
      (gen_random_uuid(), $1, 'Noturno', 'Normal'),
      (gen_random_uuid(), $2, 'Noturno', 'Normal')
      ON CONFLICT (data, turno) DO NOTHING`,
    [dataTeste[0], dataTeste[1]],
  );

  try {
    const req = {
      body: { ra: raTeste, datasFalta: dataTeste, motivo: motivo },
    } as Request;
    const res = simularResponse();
    await criarJustificativa(req, res as Response);
    assert.equal(res.statusFinal, 404);
  } finally {
    await pool.query(
      `DELETE FROM atenadados.dias_letivos
        WHERE data IN ($1, $2)`,
      [dataTeste[0], dataTeste[1]],
    );
  }
});
