import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import type { Request, Response } from "express";
import { pool } from "../../../config/db";
import { criarJustificativa } from "./justificativas.handler";
import { listarJustificativas } from "./justificativas.handler";
import { atualizarStatusJustificativas } from "./justificativas.handler";

// Isolamento: o teste NAO usa dados do seed nem apaga dados reais.
//   - os alunos tem RA "TJ-..." e e-mail "tj-...@teste.local"
//   - os dias letivos sao de um turno proprio (TURNO), entao nunca colidem com o calendario real
//     (dias_letivos tem UNIQUE (data, turno))
//   - a limpeza (antes e depois) apaga so isso

const TURNO = "TesteJustificativas";
const RA_A = "TJ-A"; // ingresso 2026-02-02, ativo
const RA_B = "TJ-B"; // 1a matricula 2026-02-02 a 2026-04-01 (evadido), nova matricula em 2026-05-04
const RA_C = "TJ-C"; // ingresso 2026-02-02, evadido em 2026-04-01 (sem nova matricula)
const RA_GET_1 = "TJ-GET-1"; // aluno com varias justificativas (pendente, aprovada, rejeitada)
const RA_GET_2 = "TJ-GET-2"; // segundo aluno para validar listagem geral da coordenacao
const RA_GET_VAZIO = "TJ-GET-VAZIO"; // aluno valido sem nenhuma justificativa
const RA_PATCH = "TJ-PATCH";
const ALUNOS: Array<{
  ra: string;
  matriculas: Array<{ ingresso: string; evasao?: string }>;
}> = [
  { ra: RA_A, matriculas: [{ ingresso: "2026-02-02" }] },
  {
    ra: RA_B,
    matriculas: [
      { ingresso: "2026-02-02", evasao: "2026-04-01" },
      { ingresso: "2026-05-04" },
    ],
  },
  { ra: RA_C, matriculas: [{ ingresso: "2026-02-02", evasao: "2026-04-01" }] },
  { ra: RA_GET_1, matriculas: [{ ingresso: "2026-02-02" }] },
  { ra: RA_GET_2, matriculas: [{ ingresso: "2026-02-02" }] },
  { ra: RA_GET_VAZIO, matriculas: [{ ingresso: "2026-02-02" }] },
  { ra: RA_PATCH, matriculas: [{ ingresso: "2026-02-02" }] },
];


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

async function justificar(ra: string, datasFalta: string[], motivo = "motivo de teste") {
  const req = { body: { ra, datasFalta, motivo } } as Request;
  const res = simularResponse();
  await criarJustificativa(req, res as Response);
  return res;
}

async function listar(ra?: string) {
const res = simularResponse();
const req = {query: ra !== undefined ? {ra} : {}} as Request
await listarJustificativas(req, res as Response);
return res
}

async function atualizarStatus(id: string, statusAnalise: unknown) {
  const req = { params: { id }, body: { statusAnalise } } as unknown as Request;
  const res = simularResponse();
  await atualizarStatusJustificativas(req, res as Response);
  return res;
}

async function statusNoBanco(ra: string, datas: string[]) {
  const { rows } = await pool.query(
    `SELECT d.data::text AS data, j.status AS justificativa, p.status AS presenca
     FROM atenadados.justificativas j
     JOIN atenadados.presencas p ON p.id = j.id_presenca
     JOIN atenadados.matriculas m ON m.id = p.id_matricula
     JOIN atenadados.alunos a ON a.id = m.id_aluno
     JOIN atenadados.dias_letivos d ON d.id = p.id_dia_letivo
     WHERE a.ra = $1 AND d.data = ANY($2::date[])
     ORDER BY d.data`,
    [ra, datas],
  );
  return rows as Array<{ data: string; justificativa: string; presenca: string }>;
}

// quantas presencas e justificativas o aluno tem nessas datas (todas as matriculas)
async function contar(ra: string, datas: string[]) {
  const { rows } = await pool.query(
    `SELECT count(DISTINCT p.id)::int AS presencas, count(j.id)::int AS justificativas
     FROM atenadados.presencas p
     JOIN atenadados.matriculas m ON m.id = p.id_matricula
     JOIN atenadados.alunos a ON a.id = m.id_aluno
     JOIN atenadados.dias_letivos d ON d.id = p.id_dia_letivo
     LEFT JOIN atenadados.justificativas j ON j.id_presenca = p.id
     WHERE a.ra = $1 AND d.data = ANY($2::date[])`,
    [ra, datas],
  );
  return rows[0] as { presencas: number; justificativas: number };
}

async function limpar() {
  const alunosDeTeste = `SELECT id FROM atenadados.alunos WHERE ra LIKE 'TJ-%'`;
  await pool.query(
    `DELETE FROM atenadados.presencas
     WHERE id_matricula IN (SELECT id FROM atenadados.matriculas WHERE id_aluno IN (${alunosDeTeste}))`,
  ); // justificativas saem junto (ON DELETE CASCADE)
  await pool.query(`DELETE FROM atenadados.dias_letivos WHERE turno = $1`, [TURNO]);
  await pool.query(`DELETE FROM atenadados.matriculas WHERE id_aluno IN (${alunosDeTeste})`);
  await pool.query(`DELETE FROM atenadados.alunos WHERE ra LIKE 'TJ-%'`);
  await pool.query(`DELETE FROM atenadados.usuarios WHERE email LIKE 'tj-%@teste.local'`);
}

async function criarAluno(ra: string, matriculas: Array<{ ingresso: string; evasao?: string }>) {
  const u = await pool.query(
    `INSERT INTO atenadados.usuarios (nome, email) VALUES ($1, $2) RETURNING id`,
    [`Aluno ${ra}`, `${ra.toLowerCase()}@teste.local`],
  );
  const a = await pool.query(
    `INSERT INTO atenadados.alunos (id_usuario, identidade, ra) VALUES ($1, $2, $3) RETURNING id`,
    [u.rows[0].id, `ID-${ra}`, ra],
  );
  for (const m of matriculas) {
    await pool.query(
      `INSERT INTO atenadados.matriculas (id_aluno, turno, data_ingresso, data_evasao)
       VALUES ($1, $2, $3, $4)`,
      [a.rows[0].id, TURNO, m.ingresso, m.evasao ?? null],
    );
  }
}

before(async () => {
  await limpar(); // sobras de uma execucao interrompida

  for (const {ra, matriculas} of ALUNOS) {
    await criarAluno(ra, matriculas);
  }

  const dias: Array<[string, string]> = [
    ["2026-01-26", "Normal"], // antes do ingresso
    ["2026-02-03", "Nivelamento"], // nivelamento do 1o semestre (vale para quem entrou no 1o)
    ["2026-03-02", "Normal"],
    ["2026-03-03", "Normal"],
    ["2026-03-04", "Normal"],
    ["2026-03-05", "Feriado"],
    ["2026-03-06", "Cancelado"],
    ["2026-03-09", "Normal"],
    ["2026-03-10", "Normal"],
    ["2026-03-12", "Normal"],
    ["2026-03-13", "Normal"], // corrida: mesma data
    ["2026-03-16", "Normal"], // corrida: datas em ordens opostas
    ["2026-03-17", "Normal"],
    ["2026-03-30", "Normal"], // antes da evasao da 1a matricula
    ["2026-04-15", "Normal"], // entre a 1a e a 2a matricula
    ["2026-05-05", "Normal"], // // na 2a matricula
    ["2026-07-13", "Nivelamento"], // nivelamento do 2o semestre (nao vale para quem entrou no 1o)
  ];
  for (const [data, status] of dias) {
    await pool.query(
      `INSERT INTO atenadados.dias_letivos (data, turno, status) VALUES ($1, $2, $3)`,
      [data, TURNO, status],
    );
  }
});

after(async () => {
  await limpar();
  await pool.end();
});


test("400: schema bloqueia requisicao sem dados obrigatorios", async () => {
  const res = simularResponse();
  await criarJustificativa({ body: {} } as Request, res as Response);
  assert.equal(res.statusFinal, 400);
  assert.equal(res.jsonFinal.erro, "DADOS_OBRIGATORIOS_AUSENTES");
});

test("404: RA inexistente", async () => {
  const res = await justificar("TJ-INEXISTENTE", ["2026-03-02"]);
  assert.equal(res.statusFinal, 404);
  assert.equal(res.jsonFinal.erro, "ALUNO_NAO_ENCONTRADO");
});

test("404: dia letivo inexistente", async () => {
  const res = await justificar(RA_A, ["2099-01-01"]);
  assert.equal(res.statusFinal, 404);
  assert.equal(res.jsonFinal.erro, "DIA_LETIVO_NAO_ENCONTRADO");
});

test("200 e depois 409: justificativa criada como pendente e duplicada recusada", async () => {
  const motivo = "falta por motivo de teste de integracao";
  const ok = await justificar(RA_A, ["2026-03-12"], motivo);
  assert.equal(ok.statusFinal, 200);
  assert.equal(ok.jsonFinal.sucesso, true);

  const { rows } = await pool.query(`SELECT status FROM atenadados.justificativas WHERE motivo = $1`, [motivo]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "pendente");

  const dup = await justificar(RA_A, ["2026-03-12"], motivo);
  assert.equal(dup.statusFinal, 409);
  assert.equal(dup.jsonFinal.erro, "JUSTIFICATIVA_JA_EXISTENTE");
});

test("200: justificativa para mais de um dia letivo", async () => {
  const datas = ["2026-03-02", "2026-03-03", "2026-03-04"];
  const res = await justificar(RA_A, datas);
  assert.equal(res.statusFinal, 200);
  assert.deepEqual(await contar(RA_A, datas), { presencas: 3, justificativas: 3 });
});


for (const [descricao, data] of [
  ["feriado", "2026-03-05"],
  ["dia cancelado", "2026-03-06"],
  ["nivelamento de outro semestre", "2026-07-13"],
  ["dia anterior ao ingresso", "2026-01-26"],
] as const) {
  test(`409 DIA_NAO_LETIVO: ${descricao}`, async () => {
    const res = await justificar(RA_A, [data]);
    assert.equal(res.statusFinal, 409);
    assert.equal(res.jsonFinal.erro, "DIA_NAO_LETIVO");
    assert.deepEqual(await contar(RA_A, [data]), { presencas: 0, justificativas: 0 });
  });
}

test("200: nivelamento do mesmo semestre do ingresso vale", async () => {
  const res = await justificar(RA_A, ["2026-02-03"]);
  assert.equal(res.statusFinal, 200);
});

test("rollback: uma data inexistente (404) desfaz as validas", async () => {
  const res = await justificar(RA_A, ["2026-03-09", "2004-07-25"]);
  assert.equal(res.statusFinal, 404);
  assert.equal(res.jsonFinal.erro, "DIA_LETIVO_NAO_ENCONTRADO");
  assert.deepEqual(await contar(RA_A, ["2026-03-09"]), { presencas: 0, justificativas: 0 });
});

test("rollback: uma data que nao eh letivo (409) desfaz as validas", async () => {
  const res = await justificar(RA_A, ["2026-03-10", "2026-03-05"]);
  assert.equal(res.statusFinal, 409);
  assert.equal(res.jsonFinal.erro, "DIA_NAO_LETIVO");
  assert.deepEqual(await contar(RA_A, ["2026-03-10"]), { presencas: 0, justificativas: 0 });
});


test("200: aluno evadido ainda justifica falta anterior a evasao", async () => {
  const res = await justificar(RA_C, ["2026-03-30"]);
  assert.equal(res.statusFinal, 200);
});

test("409 DIA_NAO_LETIVO: aluno evadido nao justifica dia depois da evasao", async () => {
  const res = await justificar(RA_C, ["2026-04-15"]);
  assert.equal(res.statusFinal, 409);
  assert.equal(res.jsonFinal.erro, "DIA_NAO_LETIVO");
});

test("aluno com nova matricula: so aceita justificativa na matricula mais recente", async () => {
  const antiga = await justificar(RA_B, ["2026-03-30"]); // 1a matricula (nao vale mais)
  assert.equal(antiga.statusFinal, 409);
  assert.equal(antiga.jsonFinal.erro, "DIA_NAO_LETIVO");

  const entre = await justificar(RA_B, ["2026-04-15"]); // entre a 1a e a 2a matricula
  assert.equal(entre.statusFinal, 409);
  assert.equal(entre.jsonFinal.erro, "DIA_NAO_LETIVO");

  assert.equal((await justificar(RA_B, ["2026-05-05"])).statusFinal, 200); // 2a matricula (atual)

  const { rows } = await pool.query(
    `SELECT d.data::text AS data, m.data_ingresso::text AS ingresso
     FROM atenadados.presencas p
     JOIN atenadados.matriculas m ON m.id = p.id_matricula
     JOIN atenadados.alunos a ON a.id = m.id_aluno
     JOIN atenadados.dias_letivos d ON d.id = p.id_dia_letivo
     WHERE a.ra = $1 ORDER BY d.data`,
    [RA_B],
  );
  assert.deepEqual(rows, [
    { data: "2026-05-05", ingresso: "2026-05-04" },
  ]);
});


test("corrida: 10 requisicoes iguais ao mesmo tempo -> 1 sucesso, 9 conflitos, nenhum 500", async () => {
  const respostas = await Promise.all(
    Array.from({ length: 10 }, () => justificar(RA_A, ["2026-03-13"], "corrida")),
  );
  const status = respostas.map((r) => r.statusFinal).sort();
  assert.deepEqual(status, [200, 409, 409, 409, 409, 409, 409, 409, 409, 409]);
  assert.ok(respostas.filter((r) => r.statusFinal === 409).every((r) => r.jsonFinal.erro === "JUSTIFICATIVA_JA_EXISTENTE"));
  assert.deepEqual(await contar(RA_A, ["2026-03-13"]), { presencas: 1, justificativas: 1 });
});

test("corrida: mesmas datas em ordens opostas nao travam (sem deadlock) nem dao 500", async () => {
  const respostas = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      justificar(RA_A, i % 2 === 0 ? ["2026-03-16", "2026-03-17"] : ["2026-03-17", "2026-03-16"], "ordens opostas"),
    ),
  );
  assert.equal(respostas.filter((r) => r.statusFinal === 200).length, 1);
  assert.equal(respostas.filter((r) => r.statusFinal === 409).length, 9);
  assert.equal(respostas.filter((r) => r.statusFinal === 500).length, 0);
  assert.deepEqual(await contar(RA_A, ["2026-03-16", "2026-03-17"]), { presencas: 2, justificativas: 2 });
});


/////////////////////////
// GET JUSTIFICATIVAS ///
////////////////////////

test("400: schema bloqueia query string malformada", async () => {
  const res = simularResponse();
  await listarJustificativas({query:{ra: ["123", "456"]}} as unknown as Request, res as Response);
  assert.equal(res.jsonFinal.erro, "PARAMETROS_INVALIDOS")
  
});

test("404: RA enviado não corresponde a nenhum aluno da base de dados", async () =>{
 const res = await listar("TJ-INEXISTENTE");
 assert.equal(res.statusFinal, 404);
 assert.equal(res.jsonFinal.erro, "ALUNO_NAO_ENCONTRADO");

});

test("200: Aluno sem justificativa", async () => {
  const res = await listar(RA_GET_VAZIO);
  assert.equal(res.statusFinal, 200);
  assert.deepEqual(res.jsonFinal, []);
})

test("200: agrupa datas da mesma justificativa em ordem cronologica", async () => {
  await justificar(RA_GET_1, ["2026-03-04", "2026-03-02", "2026-03-03"], "Consulta medica");

  const res = await listar(RA_GET_1);
  assert.equal(res.statusFinal, 200);
  assert.equal(res.jsonFinal.length, 1);

  const [item] = res.jsonFinal;
  assert.ok(item.id);
  assert.ok(item.dataEnvio);
  assert.equal(item.ra, RA_GET_1);
  assert.equal(item.nome, `Aluno ${RA_GET_1}`);
  assert.equal(item.turno, TURNO);
  assert.deepEqual(item.datasFalta, ["2026-03-02", "2026-03-03", "2026-03-04"]);
  assert.equal(item.motivo, "Consulta medica");
  assert.equal(item.statusAnalise, "pendente");
});

test("200: envios separados com o mesmo motivo não se misturam", async () => {
  // Reaproveitando a justificativa criada para esse aluno ficticio
  await justificar(RA_GET_1, ["2026-03-09"], "Consulta medica");
  const res = await listar(RA_GET_1);
  assert.equal(res.statusFinal, 200);
  assert.equal(res.jsonFinal.length, 2); // TODO: arrumar, porque caso eu mude testes de lugar isso pode quebrar
  
  for (const item of res.jsonFinal){
  assert.ok(item.id);
  assert.ok(item.dataEnvio);
  assert.equal(item.ra, RA_GET_1);
  assert.equal(item.nome, `Aluno ${RA_GET_1}`);
  assert.equal(item.turno, TURNO);
  assert.equal(item.motivo, "Consulta medica");
  assert.equal(item.statusAnalise, "pendente");
  }
  // O envio mais recente vem primeiro por causa do ORDER BY j.criado_em DESC
  assert.deepEqual(res.jsonFinal[0].datasFalta, ["2026-03-09"]);
  assert.deepEqual(res.jsonFinal[1].datasFalta, ["2026-03-02", "2026-03-03", "2026-03-04"]);
});

test("200: filtro por ra traz historico completo e sem ra traz apenas pendentes", async () => {
  await justificar(RA_GET_2, ["2026-03-10"], "Motivo aprovado");
  await justificar(RA_GET_2, ["2026-03-12"], "Motivo rejeitado");
  await justificar(RA_GET_2, ["2026-03-13"], "Motivo pendente");

  // Simula analise da coordenacao direto no banco apenas para o RA_GET_2
  for (const [status, motivo] of [
    ["aprovado", "Motivo aprovado"],
    ["rejeitado", "Motivo rejeitado"],
  ]) {
    await pool.query(
      `UPDATE atenadados.justificativas j
       SET status = $1
       FROM atenadados.presencas p
       JOIN atenadados.matriculas m ON m.id = p.id_matricula
       JOIN atenadados.alunos a ON a.id = m.id_aluno
       WHERE j.id_presenca = p.id
         AND a.ra = $2
         AND j.motivo = $3`,
      [status, RA_GET_2, motivo],
    );
  }

  // 1. Com ?ra=... -> deve retornar os 3 status (historico do aluno)
  const porRa = await listar(RA_GET_2);
  assert.equal(porRa.statusFinal, 200);
  assert.equal(porRa.jsonFinal.length, 3);
  const statusRetornados = porRa.jsonFinal.map((j: any) => j.statusAnalise).sort();
  assert.deepEqual(statusRetornados, ["aprovado", "pendente", "rejeitado"]);

  // 2. Sem ?ra=... -> deve retornar apenas pendentes (visao da coordenacao)
  const geral = await listar();
  assert.equal(geral.statusFinal, 200);
  assert.ok(geral.jsonFinal.every((j: any) => j.statusAnalise === "pendente"));

  const pendentesDoAluno = geral.jsonFinal.filter((j: any) => j.ra === RA_GET_2);
  assert.equal(pendentesDoAluno.length, 1);
  assert.equal(pendentesDoAluno[0].motivo, "Motivo pendente");
});


//////////////////////////
// PATCH JUSTIFICATIVAS //
//////////////////////////

const UUID_INEXISTENTE = "550e8400-e29b-41d4-a716-446655440000";

test("400: id fora do formato UUID é bloqueado", async () => {
  const res = await atualizarStatus("123", "aprovado");
  assert.equal(res.statusFinal, 400);
  assert.equal(res.jsonFinal.erro, "PARAMETROS_INVALIDOS");
});

test("400: statusAnalise invalido ou ausente é bloqueado", async () => {
  for (const valor of ["pendente", "Aprovado", undefined]) {
    const res = await atualizarStatus(UUID_INEXISTENTE, valor);
    assert.equal(res.statusFinal, 400);
    assert.equal(res.jsonFinal.erro, "STATUS_ANALISE_INVALIDO");
  }
});

test("404: justificativa inexistente", async () => {
  const res = await atualizarStatus(UUID_INEXISTENTE, "aprovado");
  assert.equal(res.statusFinal, 404);
  assert.equal(res.jsonFinal.erro, "JUSTIFICATIVA_NAO_ENCONTRADA");
});

test("200: aprova todas as datas do lote sem misturar outro envio com mesmo motivo", async () => {
  const lote = ["2026-03-02", "2026-03-03", "2026-03-04"];
  const outroEnvio = ["2026-03-09"];
  await justificar(RA_PATCH, lote, "Consulta patch");
  await justificar(RA_PATCH, outroEnvio, "Consulta patch");

  const lista = await listar(RA_PATCH);
  const itemLote = lista.jsonFinal.find((j: any) => j.datasFalta.length === 3);
  assert.ok(itemLote);

  const res = await atualizarStatus(itemLote.id, "aprovado");
  assert.equal(res.statusFinal, 200);
  assert.deepEqual(res.jsonFinal, { sucesso: true });

  assert.deepEqual(
    await statusNoBanco(RA_PATCH, lote),
    lote.map((data) => ({ data, justificativa: "aprovado", presenca: "justificado" })),
  );
  assert.deepEqual(await statusNoBanco(RA_PATCH, outroEnvio), [
    { data: "2026-03-09", justificativa: "pendente", presenca: "falta" },
  ]);
});

test("200: rejeita justificativa pendente mantendo presenca como falta", async () => {
  await justificar(RA_PATCH, ["2026-03-10"], "Rejeicao patch");
  const lista = await listar(RA_PATCH);
  const item = lista.jsonFinal.find((j: any) => j.datasFalta.includes("2026-03-10"));
  assert.ok(item);

  const res = await atualizarStatus(item.id, "rejeitado");
  assert.equal(res.statusFinal, 200);
  assert.deepEqual(await statusNoBanco(RA_PATCH, ["2026-03-10"]), [
    { data: "2026-03-10", justificativa: "rejeitado", presenca: "falta" },
  ]);
});

test("200: permite reverter aprovado -> rejeitado -> aprovado", async () => {
  await justificar(RA_PATCH, ["2026-03-12"], "Reversao patch");
  const lista = await listar(RA_PATCH);
  const item = lista.jsonFinal.find((j: any) => j.datasFalta.includes("2026-03-12"));
  assert.ok(item);

  assert.equal((await atualizarStatus(item.id, "aprovado")).statusFinal, 200);
  assert.deepEqual(await statusNoBanco(RA_PATCH, ["2026-03-12"]), [
    { data: "2026-03-12", justificativa: "aprovado", presenca: "justificado" },
  ]);

  assert.equal((await atualizarStatus(item.id, "rejeitado")).statusFinal, 200);
  assert.deepEqual(await statusNoBanco(RA_PATCH, ["2026-03-12"]), [
    { data: "2026-03-12", justificativa: "rejeitado", presenca: "falta" },
  ]);

  assert.equal((await atualizarStatus(item.id, "aprovado")).statusFinal, 200);
  assert.deepEqual(await statusNoBanco(RA_PATCH, ["2026-03-12"]), [
    { data: "2026-03-12", justificativa: "aprovado", presenca: "justificado" },
  ]);
});

test("200: nao sobrescreve presenca ja marcada como 'presente'", async () => {
  await pool.query(
    `INSERT INTO atenadados.presencas (id_matricula, id_dia_letivo, status)
     SELECT m.id, d.id, 'presente'
     FROM atenadados.matriculas m
     JOIN atenadados.alunos a ON a.id = m.id_aluno
     JOIN atenadados.dias_letivos d ON d.data = $2::date AND d.turno = $3
     WHERE a.ra = $1`,
    [RA_PATCH, "2026-03-13", TURNO],
  );
  await justificar(RA_PATCH, ["2026-03-13"], "Presenca existente");

  const lista = await listar(RA_PATCH);
  const item = lista.jsonFinal.find((j: any) => j.datasFalta.includes("2026-03-13"));
  assert.ok(item);

  assert.equal((await atualizarStatus(item.id, "aprovado")).statusFinal, 200);
  assert.deepEqual(await statusNoBanco(RA_PATCH, ["2026-03-13"]), [
    { data: "2026-03-13", justificativa: "aprovado", presenca: "presente" },
  ]);

  assert.equal((await atualizarStatus(item.id, "rejeitado")).statusFinal, 200);
  assert.deepEqual(await statusNoBanco(RA_PATCH, ["2026-03-13"]), [
    { data: "2026-03-13", justificativa: "rejeitado", presenca: "presente" },
  ]);
});

test("200: atualiza justificativa com motivo NULL", async () => {
  const { rows: presenca } = await pool.query(
    `INSERT INTO atenadados.presencas (id_matricula, id_dia_letivo, status)
     SELECT m.id, d.id, 'falta'
     FROM atenadados.matriculas m
     JOIN atenadados.alunos a ON a.id = m.id_aluno
     JOIN atenadados.dias_letivos d ON d.data = $2::date AND d.turno = $3
     WHERE a.ra = $1
     RETURNING id`,
    [RA_PATCH, "2026-03-30", TURNO],
  );
  const { rows: just } = await pool.query(
    `INSERT INTO atenadados.justificativas (id_presenca, motivo) VALUES ($1, NULL) RETURNING id`,
    [presenca[0].id],
  );

  assert.equal((await atualizarStatus(just[0].id, "aprovado")).statusFinal, 200);
  assert.deepEqual(await statusNoBanco(RA_PATCH, ["2026-03-30"]), [
    { data: "2026-03-30", justificativa: "aprovado", presenca: "justificado" },
  ]);
});

test("corrida: dois PATCH simultaneos no mesmo ID nao travam nem deixam estado misturado", async () => {
  const datas = ["2026-03-16", "2026-03-17"];
  await justificar(RA_PATCH, datas, "Corrida patch");

  const lista = await listar(RA_PATCH);
  const item = lista.jsonFinal.find((j: any) => j.datasFalta.includes("2026-03-16"));
  assert.ok(item);

  const [res1, res2] = await Promise.all([
    atualizarStatus(item.id, "aprovado"),
    atualizarStatus(item.id, "rejeitado"),
  ]);
  assert.equal(res1.statusFinal, 200);
  assert.equal(res2.statusFinal, 200);

 const final = await statusNoBanco(RA_PATCH, datas);
  assert.equal(final.length, 2);

  const [primeiro, segundo] = final;
  assert.ok(primeiro && segundo);

  assert.equal(primeiro.justificativa, segundo.justificativa);
  const presencaEsperada = primeiro.justificativa === "aprovado" ? "justificado" : "falta";
  assert.equal(primeiro.presenca, presencaEsperada);
  assert.equal(segundo.presenca, presencaEsperada);
});
