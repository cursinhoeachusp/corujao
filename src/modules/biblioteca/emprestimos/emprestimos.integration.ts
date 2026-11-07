// Suíte opcional de empréstimos: não é descoberta por npm test nem usa banco compartilhado.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { Pool, type PoolClient } from 'pg';
import { app } from '../../../app.js';
import { pool } from '../../../config/db.js';

const bancoTeste = 'corujao_fase2_test';
if (process.env.EMPRESTIMOS_FASE2_TEST !== '1' || process.env.DB_NAME !== bancoTeste ||
    !['127.0.0.1', 'localhost', '::1'].includes(process.env.DB_HOST ?? '') ||
    !process.env.DB_TEST_ADMIN_USER || !process.env.DB_TEST_ADMIN_PASSWORD) {
  throw new Error('Integração exige EMPRESTIMOS_FASE2_TEST=1, banco local corujao_fase2_test e DB_TEST_ADMIN_USER/PASSWORD. Use uma instância descartável própria.');
}

const admin = new Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT ?? 5432),
  database: bancoTeste, user: process.env.DB_TEST_ADMIN_USER, password: process.env.DB_TEST_ADMIN_PASSWORD,
  options: '-c statement_timeout=10000 -c lock_timeout=8000' });
const registros = { usuarios: [] as string[], alunos: [] as string[], livros: [] as string[], exemplares: [] as string[], reservas: [] as string[] };

async function fixture() {
  const f = { usuario: randomUUID(), outroUsuario: randomUUID(), aluno: randomUUID(), outroAluno: randomUUID(),
    livro: randomUUID(), outroLivro: randomUUID(), exemplar: randomUUID(), outroExemplar: randomUUID(), reserva: randomUUID() };
  registros.usuarios.push(f.usuario, f.outroUsuario);
  registros.alunos.push(f.aluno, f.outroAluno);
  registros.livros.push(f.livro, f.outroLivro);
  registros.exemplares.push(f.exemplar, f.outroExemplar);
  registros.reservas.push(f.reserva);
  await admin.query("INSERT INTO usuarios (id, nome) VALUES ($1, 'Teste fase 2 A'), ($2, 'Teste fase 2 B')", [f.usuario, f.outroUsuario]);
  await admin.query('INSERT INTO alunos (id, id_usuario) VALUES ($1, $2), ($3, $4)', [f.aluno, f.usuario, f.outroAluno, f.outroUsuario]);
  await admin.query("INSERT INTO livros (id, titulo, isbn) VALUES ($1::uuid, 'Teste fase 2 A', ($1::uuid)::text), ($2::uuid, 'Teste fase 2 B', ($2::uuid)::text)", [f.livro, f.outroLivro]);
  await admin.query(`INSERT INTO exemplares (id, id_livro, codigo, status)
    VALUES ($1::uuid, $3, ($1::uuid)::text, 'disponivel'), ($2::uuid, $3, ($2::uuid)::text, 'disponivel')`, [f.exemplar, f.outroExemplar, f.livro]);
  await admin.query('INSERT INTO reservas (id, id_aluno, id_livro) VALUES ($1, $2, $3)', [f.reserva, f.aluno, f.livro]);
  return f;
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
const entrada = (f: Fixture) => ({ id_aluno: f.aluno, id_exemplar: f.exemplar,
  data_inicio: '2024-02-29', data_limite: '2024-03-10' });

async function estado(f: Fixture) {
  return (await admin.query(`SELECT
    (SELECT count(*)::int FROM emprestimos WHERE id_exemplar = $1) AS emprestimos,
    (SELECT status FROM exemplares WHERE id = $1) AS status,
    (SELECT concluido FROM reservas WHERE id = $2) AS concluido`, [f.exemplar, f.reserva])).rows[0];
}

// Sincroniza pelo bloqueio efetivo no servidor, em conexões distintas, sem sleeps arbitrários.
async function aguardarBloqueados(client: PoolClient, quantidade: number) {
  const limite = Date.now() + 8000;
  while (Date.now() < limite) {
    const { rows } = await admin.query(`SELECT count(*)::int AS n FROM pg_stat_activity
      WHERE datname = $1 AND usename = $2 AND wait_event_type = 'Lock'
        AND $3::int = ANY(pg_blocking_pids(pid))`, [bancoTeste, process.env.DB_APP_USER,
      (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid]);
    // O segundo cliente pode estar atrás do primeiro na fila do mesmo livro.
    const total = await admin.query(`SELECT count(*)::int AS n FROM pg_stat_activity
      WHERE datname = $1 AND usename = $2 AND wait_event_type = 'Lock'`, [bancoTeste, process.env.DB_APP_USER]);
    if (rows[0].n >= 1 && total.rows[0].n >= quantidade) return;
  }
  throw new Error(`Não chegaram ${quantidade} conexões ao bloqueio dentro do prazo`);
}

test('empréstimos — HTTP, PostgreSQL real, rollback e concorrência', { timeout: 90000 }, async (t) => {
  let server: ReturnType<typeof app.listen> | undefined;
  t.after(async () => {
    if (server) {
      const fechado = new Promise<void>((resolve, reject) => server!.close((err) => err ? reject(err) : resolve()));
      server.closeAllConnections();
      await fechado;
    }
    await pool.end();
    try {
      // Somente IDs registrados pela própria execução; sem TRUNCATE ou remoção de volume.
      await admin.query('DELETE FROM emprestimos WHERE id_exemplar = ANY($1::uuid[])', [registros.exemplares]);
      await admin.query('DELETE FROM reservas WHERE id = ANY($1::uuid[]) OR id_livro = ANY($2::uuid[])',
        [registros.reservas, registros.livros]);
      await admin.query('DELETE FROM exemplares WHERE id = ANY($1::uuid[])', [registros.exemplares]);
      await admin.query('DELETE FROM livros WHERE id = ANY($1::uuid[])', [registros.livros]);
      await admin.query('DELETE FROM alunos WHERE id = ANY($1::uuid[])', [registros.alunos]);
      await admin.query('DELETE FROM usuarios WHERE id = ANY($1::uuid[])', [registros.usuarios]);
    } finally { await admin.end(); }
  });
  assert.equal((await admin.query('SELECT current_database() AS db')).rows[0].db, bancoTeste);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/biblioteca`;
  async function post(body: unknown, caminho = '/emprestimos') {
    const res = await fetch(baseUrl + caminho, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    return { status: res.status, body: await res.json() as any };
  }

  await t.test('listagem preserva datas, vínculos nulos e ordenação com desempate por UUID', async (t) => {
    const f = await fixture();
    const ids: string[] = Array.from({ length: 5 }, () => randomUUID()).sort();
    const [ativo, empatado, bissexto, semVinculos, semDatas] = ids;
    t.after(() => admin.query('DELETE FROM emprestimos WHERE id = ANY($1::uuid[])', [ids]));

    await admin.query(
      `INSERT INTO emprestimos (id, id_aluno, id_exemplar, data_inicio, data_limite, data_devolucao)
       VALUES ($1, $6, $7, '2024-03-01', '2024-03-10', NULL),
              ($2, $6, $8, '2024-03-01', '2024-03-10', '2024-03-04'),
              ($3, $6, $7, '2024-02-29', '2024-03-10', '2024-03-05'),
              ($4, NULL, NULL, '2024-02-28', '2024-03-10', '2024-03-05'),
              ($5, NULL, NULL, NULL, NULL, NULL)`,
      [...ids, f.aluno, f.exemplar, f.outroExemplar],
    );

    for (const [query, ordem] of [
      ['', ids],
      ['?ordenarPor=inicio', ids],
      ['?ordenarPor=devolucao', [bissexto, semVinculos, empatado, ativo, semDatas]],
    ] as const) {
      const resposta = await fetch(baseUrl + '/emprestimos' + query, { signal: AbortSignal.timeout(12000) });
      assert.equal(resposta.status, 200);
      assert.match(resposta.headers.get('content-type') ?? '', /^application\/json/i);
      const linhas = (await resposta.json() as { id: string }[]).filter(({ id }) => ids.includes(id));
      assert.deepEqual(linhas.map(({ id }) => id), ordem);
      assert.deepEqual(linhas.find(({ id }) => id === bissexto), {
        id: bissexto, id_aluno: f.aluno, id_exemplar: f.exemplar,
        data_inicio: '2024-02-29', data_limite: '2024-03-10', data_devolucao: '2024-03-05',
        renovacoes: 0, usuario_nome: 'Teste fase 2 A', livro_titulo: 'Teste fase 2 A',
        exemplar_codigo: f.exemplar,
      });
      assert.deepEqual(linhas.find(({ id }) => id === semDatas), {
        id: semDatas, id_aluno: null, id_exemplar: null, data_inicio: null, data_limite: null,
        data_devolucao: null, renovacoes: 0, usuario_nome: null, livro_titulo: null, exemplar_codigo: null,
      });
    }
  });

  await t.test('sem reserva: contrato, persistência, disponibilidade, listagem e proteção de exclusão', async () => {
    const f = await fixture();
    const res = await post(entrada(f));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { id: res.body.id, ...entrada(f), data_devolucao: null, renovacoes: 0 });
    assert.match(res.body.id, /^[a-f0-9-]{36}$/);
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: false });
    const persistido = await admin.query(`SELECT id_aluno, id_exemplar, to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
      to_char(data_limite, 'YYYY-MM-DD') AS data_limite, data_devolucao, renovacoes FROM emprestimos WHERE id = $1`, [res.body.id]);
    assert.deepEqual(persistido.rows[0], { ...entrada(f), data_devolucao: null, renovacoes: 0 });
    const disponiveis = await fetch(`${baseUrl}/livros/${f.livro}/exemplares?status=disponivel`);
    assert.equal(disponiveis.status, 200);
    assert.deepEqual(await disponiveis.json(), [{ id: f.outroExemplar, codigo: f.outroExemplar }]);
    const lista = await fetch(`${baseUrl}/emprestimos`);
    assert.ok((await lista.json() as any[]).some((em) => em.id === res.body.id && em.data_inicio === '2024-02-29'));
    assert.equal((await post(entrada(f))).status, 409);
    for (const caminho of [`/exemplares/${f.exemplar}`, `/livros/${f.livro}`]) {
      const exclusao = await fetch(baseUrl + caminho, { method: 'DELETE' });
      assert.equal(exclusao.status, 409);
      await exclusao.json();
    }
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: false });
  });

  await t.test('com reserva: conclui histórico na mesma transação', async () => {
    const f = await fixture();
    assert.equal((await post({ ...entrada(f), reserva_id: f.reserva })).status, 200);
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: true });
  });

  const rejeicoes: Array<[string, (f: Fixture) => Promise<unknown>, (f: Fixture) => object, number]> = [
    ['aluno ausente', async () => {}, (f) => ({ ...entrada(f), id_aluno: randomUUID() }), 404],
    ['exemplar ausente', async () => {}, (f) => ({ ...entrada(f), id_exemplar: randomUUID() }), 404],
    ['reserva ausente', async () => {}, (f) => ({ ...entrada(f), reserva_id: randomUUID() }), 404],
    ['indisponível', (f) => admin.query("UPDATE exemplares SET status = 'indisponivel' WHERE id = $1", [f.exemplar]), entrada, 409],
    ['ativo com status incorreto', (f) => admin.query('INSERT INTO emprestimos (id_aluno, id_exemplar) VALUES ($1, $2)', [f.aluno, f.exemplar]), entrada, 409],
    ['reserva de outro aluno', async () => {}, (f) => ({ ...entrada(f), id_aluno: f.outroAluno, reserva_id: f.reserva }), 409],
    ['reserva de outro livro', (f) => admin.query('UPDATE reservas SET id_livro = $1 WHERE id = $2', [f.outroLivro, f.reserva]), (f) => ({ ...entrada(f), reserva_id: f.reserva }), 409],
    ['reserva concluída', (f) => admin.query('UPDATE reservas SET concluido = true WHERE id = $1', [f.reserva]), (f) => ({ ...entrada(f), reserva_id: f.reserva }), 409],
    ['reserva null', async () => {}, (f) => ({ ...entrada(f), reserva_id: null }), 400],
    ['data impossível', async () => {}, (f) => ({ ...entrada(f), data_inicio: '2023-02-29' }), 400],
    ['campo gerenciado', async () => {}, (f) => ({ ...entrada(f), renovacoes: 3 }), 400],
  ];
  for (const [nome, preparar, dados, status] of rejeicoes) {
    await t.test(`${nome}: nenhuma alteração persistida`, async (t) => {
      const f = await fixture();
      // Os cenários de dados inconsistentes são locais a este teste.
      if (nome === 'indisponível' || nome === 'ativo com status incorreto') {
        t.after(async () => {
          await admin.query('DELETE FROM emprestimos WHERE id_exemplar = $1', [f.exemplar]);
          await admin.query("UPDATE exemplares SET status = 'disponivel' WHERE id = $1", [f.exemplar]);
        });
      }
      await preparar(f);
      const antes = await estado(f);
      const res = await post(dados(f));
      assert.equal(res.status, status);
      assert.equal(typeof res.body, 'string');
      assert.deepEqual(await estado(f), antes);
    });
  }

  for (const tabela of ['exemplares', 'reservas'] as const) {
    await t.test(`erro SQL real em ${tabela} após INSERT: rollback das três tabelas`, async (t) => {
      const f = await fixture();
      const nome = `fase2_falha_${randomUUID().replaceAll('-', '')}`;
      const id = tabela === 'exemplares' ? f.exemplar : f.reserva;
      try {
        await admin.query(`CREATE FUNCTION atenadados.${nome}() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN IF NEW.id = '${id}'::uuid THEN RAISE EXCEPTION 'falha controlada fase 2'; END IF; RETURN NEW; END $$`);
        await admin.query(`CREATE TRIGGER ${nome} BEFORE UPDATE ON atenadados.${tabela}
          FOR EACH ROW EXECUTE FUNCTION atenadados.${nome}()`);
        t.mock.method(console, 'error', () => {});
        const res = await post({ ...entrada(f), reserva_id: f.reserva });
        assert.equal(res.status, 500);
        assert.equal(res.body, 'Erro ao criar empréstimo. Verificar logs.');
        assert.deepEqual(await estado(f), { emprestimos: 0, status: 'disponivel', concluido: false });
      } finally {
        await admin.query(`DROP TRIGGER IF EXISTS ${nome} ON atenadados.${tabela}`);
        await admin.query(`DROP FUNCTION IF EXISTS atenadados.${nome}()`);
      }
      assert.equal((await post({ ...entrada(f), reserva_id: f.reserva })).status, 200);
    });
  }

  for (const mesmaReserva of [false, true]) {
    await t.test(`criações concorrentes: ${mesmaReserva ? 'mesma reserva e exemplares diferentes' : 'mesmo exemplar'}`, async () => {
      const f = await fixture();
      const bloqueador = await admin.connect();
      let chamadas: Array<ReturnType<typeof post>> = [];
      try {
        await bloqueador.query('BEGIN');
        await bloqueador.query('SELECT id FROM livros WHERE id = $1 FOR UPDATE', [f.livro]);
        const primeiro = { ...entrada(f), ...(mesmaReserva ? { reserva_id: f.reserva } : {}) };
        const segundo = { ...primeiro, ...(mesmaReserva ? { id_exemplar: f.outroExemplar } : { id_aluno: f.outroAluno }) };
        chamadas = [post(primeiro), post(segundo)];
        await aguardarBloqueados(bloqueador, 2);
        await bloqueador.query('COMMIT');
        const resultados = await Promise.all(chamadas);
        assert.deepEqual(resultados.map((res) => res.status).sort(), [200, 409]);
        const contagem = await admin.query('SELECT count(*)::int AS n FROM emprestimos WHERE id_exemplar = ANY($1::uuid[])', [[f.exemplar, f.outroExemplar]]);
        assert.equal(contagem.rows[0].n, 1);
        assert.equal((await estado(f)).concluido, mesmaReserva);
      } finally {
        await bloqueador.query('ROLLBACK');
        bloqueador.release();
        await Promise.allSettled(chamadas);
      }
    });
  }

  await t.test('reserva e empréstimo concorrentes compartilham bloqueio e mantêm fila coerente', async () => {
    const f = await fixture();
    assert.equal((await post({ ...entrada(f), id_exemplar: f.outroExemplar })).status, 200);
    const bloqueador = await admin.connect();
    let chamadas: Array<ReturnType<typeof post>> = [];
    try {
      await bloqueador.query('BEGIN');
      await bloqueador.query('SELECT id FROM livros WHERE id = $1 FOR UPDATE', [f.livro]);
      chamadas = [post({ ...entrada(f), reserva_id: f.reserva }), post({ id_aluno: f.outroAluno, id_livro: f.livro, origem: 'painel' }, '/reservas')];
      await aguardarBloqueados(bloqueador, 2);
      await bloqueador.query('COMMIT');
      const [emprestimo, reserva] = await Promise.all(chamadas);
      if (reserva?.status === 200) registros.reservas.push(reserva.body.id);
      assert.equal(emprestimo?.status, 200);
      assert.equal(reserva?.status, 200);
      assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: true });
      const pendentes = await admin.query('SELECT id_aluno FROM reservas WHERE id_livro = $1 AND concluido = false', [f.livro]);
      assert.deepEqual(pendentes.rows, [{ id_aluno: f.outroAluno }]);
    } finally { await bloqueador.query('ROLLBACK'); bloqueador.release(); await Promise.allSettled(chamadas); }
  });

  for (const mudanca of ['vinculo', 'exemplar', 'livro'] as const) {
    await t.test(`revalida ${mudanca} alterado enquanto aguarda bloqueio`, async () => {
      const f = await fixture();
      const bloqueador = await admin.connect();
      let chamada: ReturnType<typeof post> | undefined;
      try {
        await bloqueador.query('BEGIN');
        await bloqueador.query('SELECT id FROM livros WHERE id = $1 FOR UPDATE', [f.livro]);
        chamada = post(entrada(f));
        await aguardarBloqueados(bloqueador, 1);
        if (mudanca === 'vinculo') await bloqueador.query('UPDATE exemplares SET id_livro = $1 WHERE id = $2', [f.outroLivro, f.exemplar]);
        if (mudanca === 'exemplar') await bloqueador.query('DELETE FROM exemplares WHERE id = $1', [f.exemplar]);
        if (mudanca === 'livro') await bloqueador.query('DELETE FROM livros WHERE id = $1', [f.livro]);
        await bloqueador.query('COMMIT');
        assert.equal((await chamada).status, mudanca === 'vinculo' ? 409 : 404);
        assert.equal((await estado(f)).emprestimos, 0);
      } finally { await bloqueador.query('ROLLBACK'); bloqueador.release(); if (chamada) await Promise.allSettled([chamada]); }
    });
  }

  type Acao = 'renovar' | 'devolver' | 'excluir';
  async function acao(id: string, nome: Acao, corpoVazio = false) {
    const caminho = nome === 'excluir' ? '' : '/' + nome;
    const res = await fetch(`${baseUrl}/emprestimos/${id}${caminho}`, {
      method: nome === 'excluir' ? 'DELETE' : 'POST',
      ...(corpoVazio ? { headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}),
      signal: AbortSignal.timeout(12000),
    });
    return { status: res.status, body: await res.json() };
  }

  async function criarParaAcao(f: Fixture, dataLimite = '2024-03-10') {
    const criado = await post({ ...entrada(f), data_inicio: '2024-02-01', data_limite: dataLimite,
      reserva_id: f.reserva });
    assert.equal(criado.status, 200);
    assert.equal(typeof criado.body.id, 'string');
    return criado.body.id as string;
  }

  const consultarEmprestimo = (id: string) => admin.query(
    `SELECT id, renovacoes, to_char(data_limite, 'YYYY-MM-DD') AS data_limite,
       to_char(data_devolucao, 'YYYY-MM-DD') AS data_devolucao
     FROM emprestimos WHERE id = $1`, [id],
  );
  const mensagemExclusao = { message: 'Emprestimo deletado e exemplar disponibilizado com sucesso' };

  for (const reservaPrimeiro of [true, false]) {
    const ordem = reservaPrimeiro ? 'reserva antes da devolução' : 'devolução antes da reserva';
    await t.test(`reserva e devolução concorrentes: ${ordem}`, async () => {
      const f = await fixture();
      const id = await criarParaAcao(f);
      assert.equal((await post({ ...entrada(f), id_exemplar: f.outroExemplar })).status, 200);
      const reservar = () => post({ id_aluno: f.outroAluno, id_livro: f.livro, origem: 'painel' }, '/reservas');
      const devolver = () => acao(id, 'devolver');
      const bloqueador = await admin.connect();
      const chamadas: Array<ReturnType<typeof post>> = [];
      try {
        await bloqueador.query('BEGIN');
        await bloqueador.query('SELECT id FROM livros WHERE id = $1 FOR UPDATE', [f.livro]);
        chamadas.push(reservaPrimeiro ? reservar() : devolver());
        await aguardarBloqueados(bloqueador, 1);
        chamadas.push(reservaPrimeiro ? devolver() : reservar());
        await aguardarBloqueados(bloqueador, 2);
        await bloqueador.query('COMMIT');
        const resultados = await Promise.all(chamadas);
        const [reserva, devolucao] = reservaPrimeiro ? resultados : resultados.reverse();
        assert.ok(reserva && devolucao);

        assert.equal(devolucao.status, 200);
        assert.match(devolucao.body.data_devolucao, /^\d{4}-\d{2}-\d{2}$/);
        assert.equal((await consultarEmprestimo(id)).rows[0].data_devolucao, devolucao.body.data_devolucao);
        if (reservaPrimeiro) {
          assert.equal(reserva.status, 200);
        } else {
          assert.deepEqual(reserva, {
            status: 409, body: 'Este livro possui exemplares disponíveis. Realize o empréstimo.',
          });
        }
        const pendentes = await admin.query('SELECT id_aluno FROM reservas WHERE id_livro = $1 AND concluido = false', [f.livro]);
        assert.deepEqual(pendentes.rows, reservaPrimeiro ? [{ id_aluno: f.outroAluno }] : []);
        assert.deepEqual(await estado(f), { emprestimos: 1, status: 'disponivel', concluido: true });
        const disponiveis = await fetch(`${baseUrl}/livros/${f.livro}/exemplares?status=disponivel`,
          { signal: AbortSignal.timeout(12000) });
        assert.equal(disponiveis.status, 200);
        assert.deepEqual(await disponiveis.json(), [{ id: f.exemplar, codigo: f.exemplar }]);
      } finally {
        await bloqueador.query('ROLLBACK');
        bloqueador.release();
        await Promise.allSettled(chamadas);
      }
    });
  }

  await t.test('ações com UUID válido inexistente retornam 404', async () => {
    for (const nome of ['renovar', 'devolver', 'excluir'] as const) {
      assert.deepEqual(await acao(randomUUID(), nome, true),
        { status: 404, body: 'Empréstimo não encontrado' });
    }
  });

  await t.test('renovação atravessa dia bissexto, mês e ano e respeita limites do banco', async () => {
    const f = await fixture();
    const id = await criarParaAcao(f);
    for (const [prazo, esperado] of [
      ['2024-02-19', '2024-02-29'], ['2024-02-25', '2024-03-06'], ['2024-12-25', '2025-01-04'],
      ['9999-12-21', '9999-12-31'],
    ] as const) {
      await admin.query('UPDATE emprestimos SET data_limite = $2, renovacoes = 32766 WHERE id = $1', [id, prazo]);
      const dados = { id, renovacoes: 32767, data_limite: esperado };
      assert.deepEqual(await acao(id.toUpperCase(), 'renovar', true), { status: 200, body: dados });
      assert.deepEqual((await consultarEmprestimo(id)).rows, [{ ...dados, data_devolucao: null }]);
    }
    assert.deepEqual(await acao(id, 'renovar'), { status: 409, body: 'Contador de renovações esgotado' });
    for (const prazo of ['9999-12-31', null, 'infinity']) {
      await admin.query('UPDATE emprestimos SET renovacoes = 0, data_limite = $2 WHERE id = $1', [id, prazo]);
      const antes = (await consultarEmprestimo(id)).rows;
      assert.deepEqual(await acao(id, 'renovar'),
        { status: 409, body: 'Empréstimo sem prazo válido para renovação' });
      assert.deepEqual((await consultarEmprestimo(id)).rows, antes);
    }
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: true });
  });

  await t.test('data de São Paulo, repetição e exclusão do histórico com novo empréstimo ativo', async (t) => {
    const f = await fixture();
    const id = await criarParaAcao(f);
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-07T02:59:59.000Z') });
    assert.deepEqual(await acao(id, 'devolver'),
      { status: 200, body: { id, data_devolucao: '2026-11-06' } });
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'disponivel', concluido: true });
    const disponiveis = await fetch(`${baseUrl}/livros/${f.livro}/exemplares?status=disponivel`);
    assert.equal(disponiveis.status, 200);
    assert.ok((await disponiveis.json() as { id: string }[]).some((e) => e.id === f.exemplar));

    const novo = await post(entrada(f));
    assert.equal(novo.status, 200);
    t.mock.timers.setTime(new Date('2026-11-07T03:00:00.000Z').getTime());
    for (const nome of ['devolver', 'renovar'] as const) {
      assert.deepEqual(await acao(id, nome), { status: 409, body: 'Empréstimo já devolvido' });
    }
    assert.equal((await consultarEmprestimo(id)).rows[0].data_devolucao, '2026-11-06');
    assert.deepEqual(await estado(f), { emprestimos: 2, status: 'indisponivel', concluido: true });
    assert.deepEqual(await acao(id, 'excluir'), { status: 200, body: mensagemExclusao });
    assert.equal((await consultarEmprestimo(id)).rowCount, 0);
    assert.equal((await consultarEmprestimo(novo.body.id)).rows[0].data_devolucao, null);
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: true });
    assert.deepEqual(await acao(novo.body.id, 'devolver'),
      { status: 200, body: { id: novo.body.id, data_devolucao: '2026-11-07' } });
  });

  for (const encerrado of [false, true]) {
    await t.test(`exclui empréstimo ${encerrado ? 'encerrado' : 'ativo'} e preserva penalidade e reserva`, async (t) => {
      const f = await fixture();
      const id = await criarParaAcao(f);
      const penalidade = randomUUID();
      t.after(() => admin.query('DELETE FROM penalidades WHERE id = $1', [penalidade]));
      await admin.query('INSERT INTO penalidades (id, id_emprestimo, id_aluno, causa) VALUES ($1, $2, $3, $4)',
        [penalidade, id, f.aluno, 'fixture']);
      if (encerrado) {
        assert.equal((await acao(id, 'devolver')).status, 200);
        await admin.query("UPDATE exemplares SET status = 'indisponivel' WHERE id = $1", [f.exemplar]);
      }

      assert.deepEqual(await acao(id, 'excluir', true), { status: 200, body: mensagemExclusao });
      assert.equal((await consultarEmprestimo(id)).rowCount, 0);
      assert.deepEqual(await estado(f), { emprestimos: 0, status: 'disponivel', concluido: true });
      const registro = await admin.query('SELECT id_emprestimo, id_aluno, causa FROM penalidades WHERE id = $1', [penalidade]);
      assert.deepEqual(registro.rows, [{ id_emprestimo: null, id_aluno: f.aluno, causa: 'fixture' }]);
    });
  }

  await t.test('ações em vínculos nulos ou exemplar sem livro', async (t) => {
    const f = await fixture();
    const id = await criarParaAcao(f);
    t.after(() => admin.query('DELETE FROM emprestimos WHERE id = $1', [id]));
    await admin.query('UPDATE exemplares SET id_livro = NULL WHERE id = $1', [f.exemplar]);
    await admin.query('UPDATE emprestimos SET id_aluno = NULL WHERE id = $1', [id]);
    assert.equal((await acao(id, 'renovar')).status, 200);
    assert.equal((await acao(id, 'devolver')).status, 200);
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'disponivel', concluido: true });

    await admin.query('DELETE FROM exemplares WHERE id = $1', [f.exemplar]);
    await admin.query('UPDATE emprestimos SET data_devolucao = NULL WHERE id = $1', [id]);
    assert.equal((await acao(id, 'renovar')).status, 200);
    assert.equal((await acao(id, 'devolver')).status, 200);
    assert.equal((await acao(id, 'excluir')).status, 200);
    assert.equal((await consultarEmprestimo(id)).rowCount, 0);
  });

  for (const nome of ['devolver', 'excluir'] as const) {
    await t.test(`erro SQL ao atualizar exemplar desfaz ${nome}`, async (t) => {
      const f = await fixture();
      const id = await criarParaAcao(f);
      const penalidade = randomUUID();
      const trigger = `fase3_falha_${randomUUID().replaceAll('-', '')}`;
      t.after(() => admin.query('DELETE FROM penalidades WHERE id = $1', [penalidade]));
      await admin.query('INSERT INTO penalidades (id, id_emprestimo) VALUES ($1, $2)', [penalidade, id]);
      try {
        await admin.query(`CREATE FUNCTION atenadados.${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN IF NEW.id = '${f.exemplar}'::uuid THEN RAISE EXCEPTION 'falha controlada fase 3'; END IF; RETURN NEW; END $$`);
        await admin.query(`CREATE TRIGGER ${trigger} BEFORE UPDATE ON atenadados.exemplares
          FOR EACH ROW EXECUTE FUNCTION atenadados.${trigger}()`);
        t.mock.method(console, 'error', () => {});
        assert.deepEqual(await acao(id, nome),
          { status: 500, body: `Erro ao ${nome} empréstimo. Verificar logs.` });
        assert.equal((await consultarEmprestimo(id)).rows[0].data_devolucao, null);
        assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: true });
        const registro = await admin.query('SELECT id_emprestimo FROM penalidades WHERE id = $1', [penalidade]);
        assert.deepEqual(registro.rows, [{ id_emprestimo: id }]);
      } finally {
        await admin.query(`DROP TRIGGER IF EXISTS ${trigger} ON atenadados.exemplares`);
        await admin.query(`DROP FUNCTION IF EXISTS atenadados.${trigger}()`);
      }
      assert.equal((await acao(id, nome)).status, 200);
    });
  }

  for (const [primeira, segunda, status, contador] of [
    ['renovar', 'renovar', 200, 2],
    ['renovar', 'devolver', 200, 1],
    ['devolver', 'renovar', 409, 0],
    ['devolver', 'devolver', 409, 0],
    ['excluir', 'renovar', 404, 0],
  ] as const) {
    await t.test(`ações concorrentes na ordem ${primeira} → ${segunda}`, async () => {
      const f = await fixture();
      const id = await criarParaAcao(f);
      const bloqueador = await admin.connect();
      const chamadas: Array<ReturnType<typeof acao>> = [];
      try {
        await bloqueador.query('BEGIN');
        await bloqueador.query('SELECT id FROM livros WHERE id = $1 FOR UPDATE', [f.livro]);
        chamadas.push(acao(id, primeira));
        await aguardarBloqueados(bloqueador, 1);
        chamadas.push(acao(id, segunda));
        await aguardarBloqueados(bloqueador, 2);
        await bloqueador.query('COMMIT');
        assert.deepEqual((await Promise.all(chamadas)).map((res) => res.status), [200, status]);
        const registro = await consultarEmprestimo(id);
        if (primeira === 'excluir') {
          assert.equal(registro.rowCount, 0);
        } else {
          const devolvido = primeira === 'devolver' || segunda === 'devolver';
          assert.equal(registro.rows[0].data_devolucao !== null, devolvido);
          assert.equal(registro.rows[0].renovacoes, contador);
          assert.equal(registro.rows[0].data_limite, ['2024-03-10', '2024-03-20', '2024-03-30'][contador]);
        }
        assert.equal((await estado(f)).status, primeira === 'renovar' && segunda === 'renovar'
          ? 'indisponivel' : 'disponivel');
      } finally {
        await bloqueador.query('ROLLBACK');
        bloqueador.release();
        await Promise.allSettled(chamadas);
      }
    });
  }

  await t.test('alteração de vínculo durante a espera é revalidada antes de escrever', async () => {
    const f = await fixture();
    const id = await criarParaAcao(f);
    const bloqueador = await admin.connect();
    let chamada: ReturnType<typeof acao> | undefined;
    try {
      await bloqueador.query('BEGIN');
      await bloqueador.query('SELECT id FROM livros WHERE id = $1 FOR UPDATE', [f.livro]);
      chamada = acao(id, 'devolver');
      await aguardarBloqueados(bloqueador, 1);
      await bloqueador.query('UPDATE exemplares SET id_livro = $1 WHERE id = $2', [f.outroLivro, f.exemplar]);
      await bloqueador.query('COMMIT');
      assert.deepEqual(await chamada,
        { status: 409, body: 'O vínculo do exemplar foi alterado. Tente novamente.' });
      assert.equal((await consultarEmprestimo(id)).rows[0].data_devolucao, null);
      assert.deepEqual(await estado(f), { emprestimos: 1, status: 'indisponivel', concluido: true });
      assert.equal((await acao(id, 'devolver')).status, 200);
      assert.equal((await estado(f)).status, 'disponivel');
    } finally {
      await bloqueador.query('ROLLBACK');
      bloqueador.release();
      if (chamada) await Promise.allSettled([chamada]);
    }
  });

  await t.test('devolução conserva indisponibilidade quando há outro ativo legado', async () => {
    const f = await fixture();
    const primeiro = await criarParaAcao(f);
    const segundo = randomUUID();
    await admin.query('INSERT INTO emprestimos (id, id_exemplar) VALUES ($1, $2)', [segundo, f.exemplar]);
    assert.equal((await acao(primeiro, 'devolver')).status, 200);
    assert.equal((await consultarEmprestimo(segundo)).rows[0].data_devolucao, null);
    assert.deepEqual(await estado(f), { emprestimos: 2, status: 'indisponivel', concluido: true });
    assert.equal((await acao(segundo, 'excluir')).status, 200);
    assert.deepEqual(await estado(f), { emprestimos: 1, status: 'disponivel', concluido: true });
  });

  await t.test('invariante final: nenhum exemplar da suíte possui dois empréstimos ativos', async () => {
    const duplicados = await admin.query(`SELECT id_exemplar FROM emprestimos
      WHERE id_exemplar = ANY($1::uuid[]) AND data_devolucao IS NULL
      GROUP BY id_exemplar HAVING count(*) > 1`, [registros.exemplares]);
    assert.deepEqual(duplicados.rows, []);
  });

  await t.test('invariante final: a disponibilidade corresponde aos empréstimos ativos', async () => {
    const inconsistentes = await admin.query(
      `SELECT e.id, e.status
       FROM exemplares e
       WHERE e.id = ANY($1::uuid[]) AND e.status IS DISTINCT FROM
         CASE WHEN EXISTS (
           SELECT 1 FROM emprestimos em WHERE em.id_exemplar = e.id AND em.data_devolucao IS NULL
         ) THEN 'indisponivel' ELSE 'disponivel' END`,
      [registros.exemplares],
    );
    assert.deepEqual(inconsistentes.rows, []);
  });
});
