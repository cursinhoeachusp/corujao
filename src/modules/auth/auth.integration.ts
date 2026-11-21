import assert from 'node:assert/strict';
import argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import express from 'express';
import { once } from 'node:events';
import { randomUUID, createHash } from 'node:crypto';
import { Pool } from 'pg';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';

const nomeBancoTeste = 'corujao_auth_test';

function cookieSetado(resposta: Response, nome: string) {
  const linhas = resposta.headers.getSetCookie();
  const linha = linhas.find((cookie) => cookie.startsWith(`${nome}=`));
  assert.ok(linha, `cookie ${nome} ausente`);
  return linha.slice(nome.length + 1).split(';', 1)[0]!;
}

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

test('auth real — login, sessão, papéis atuais, refresh rotativo e logout', { timeout: 30000 }, async (t) => {
  assert.equal(process.env.AUTH_INTEGRATION_TEST, '1', 'defina AUTH_INTEGRATION_TEST=1');
  assert.equal(process.env.DB_NAME, nomeBancoTeste, `use somente ${nomeBancoTeste}`);
  assert.ok(['127.0.0.1', 'localhost', '::1'].includes(process.env.DB_HOST ?? ''), 'DB_HOST precisa ser loopback');
  assert.ok(process.env.DB_TEST_ADMIN_USER && process.env.DB_TEST_ADMIN_PASSWORD, 'faltam credenciais DB_TEST_ADMIN_*');
  assert.ok(process.env.JWT_SECRET && Buffer.byteLength(process.env.JWT_SECRET) >= 32, 'JWT_SECRET precisa ter 32 bytes');
  assert.ok(process.env.APP_ORIGIN, 'APP_ORIGIN é obrigatório');

  const [{ app }, { pool }, { exigirAutenticacao, exigirPerfil }, { origemApp, segredoJWT, emissorJWT, audienciaJWT }] = await Promise.all([
    import('../../app.js'),
    import('../../config/db.js'),
    import('./auth.middleware.js'),
    import('./auth.config.js'),
  ]);
  const admin = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    database: nomeBancoTeste,
    user: process.env.DB_TEST_ADMIN_USER,
    password: process.env.DB_TEST_ADMIN_PASSWORD,
  });
  const idUsuario = randomUUID();
  const idInativo = randomUUID();
  const email = `auth-${idUsuario}@example.test`;
  const emailInativo = `auth-${idInativo}@example.test`;
  const senha = 'senha-de-teste-segura';
  const hash = await argon2.hash(senha, { type: argon2.argon2id });
  const hashInativo = await argon2.hash(senha, { type: argon2.argon2id });
  const servidor = app.listen(0, '127.0.0.1');
  const appDePerfil = express();
  appDePerfil.use(cookieParser());
  appDePerfil.get('/admin', exigirAutenticacao, exigirPerfil('admin'), (_req, res) => res.json({ permitido: true }));
  const servidorPerfil = appDePerfil.listen(0, '127.0.0.1');

  try {
    await Promise.all([once(servidor, 'listening'), once(servidorPerfil, 'listening')]);
    const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api/auth`;
    const rotaPerfil = `http://127.0.0.1:${(servidorPerfil.address() as AddressInfo).port}/admin`;
    const post = (path: string, body?: unknown, cookie?: string, origin = origemApp) => fetch(base + path, {
      method: 'POST',
      headers: {
        ...(origin ? { Origin: origin } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const me = (cookie: string) => fetch(`${base}/me`, { headers: { Cookie: cookie } });
    const login = (emailLogin: string, senhaLogin: string, origin = origemApp) => post('/login', { email: emailLogin, senha: senhaLogin }, undefined, origin);

    await admin.query(
      `INSERT INTO atenadados.usuarios (id, nome, imagem, email, ativo)
       VALUES ($1, 'Usuário auth', 'https://example.test/foto.png', $2, true),
              ($3, 'Usuário inativo', NULL, $4, false)`,
      [idUsuario, email, idInativo, emailInativo],
    );
    await admin.query(
      'INSERT INTO atenadados.credenciais (id_usuario, hash_senha) VALUES ($1, $2), ($3, $4)',
      [idUsuario, hash, idInativo, hashInativo],
    );
    await admin.query('INSERT INTO atenadados.perfis (id_usuario, perfil) VALUES ($1, $2)', [idUsuario, 'aluno']);

    assert.equal((await login(email, senha, 'https://outro.example')).status, 403);
    assert.equal((await login('email-invalido', senha)).status, 400);
    assert.equal((await login(email, 'senha-incorreta')).status, 401);
    assert.equal((await login('nao-existe@example.test', senha)).status, 401);
    const loginInativo = await login(emailInativo, senha);
    assert.equal(loginInativo.status, 401);
    assert.equal((await admin.query('SELECT id FROM atenadados.sessoes WHERE id_usuario = $1', [idInativo])).rowCount, 0);

    const autenticado = await login(email.toUpperCase(), senha);
    assert.equal(autenticado.status, 200);
    assert.equal(autenticado.headers.get('cache-control'), 'no-store');
    const corpoLogin = await autenticado.json() as { usuario: { id: string; nome: string; imagem: string; perfis: string[] } };
    assert.deepEqual(corpoLogin.usuario, {
      id: idUsuario,
      nome: 'Usuário auth',
      imagem: 'https://example.test/foto.png',
      perfis: ['aluno'],
    });
    let cookieAcesso = cookieSetado(autenticado, 'corujao_acesso');
    let cookieAtualizacao = cookieSetado(autenticado, 'corujao_atualizacao');
    const cookies = autenticado.headers.getSetCookie();
    const cookieAcessoEmitido = cookies.find((cookie) => cookie.startsWith('corujao_acesso='))!;
    const cookieAtualizacaoEmitido = cookies.find((cookie) => cookie.startsWith('corujao_atualizacao='))!;
    assert.ok(cookieAcessoEmitido.includes('HttpOnly'));
    assert.ok(cookieAcessoEmitido.includes('Path=/api'));
    assert.ok(cookieAcessoEmitido.includes('SameSite=Lax'));
    assert.ok(cookieAtualizacaoEmitido.includes('HttpOnly'));
    assert.ok(cookieAtualizacaoEmitido.includes('Path=/api/auth'));
    assert.ok(cookieAtualizacaoEmitido.includes('SameSite=Lax'));
    assert.equal(autenticado.headers.get('access-control-allow-origin'), origemApp);
    assert.equal(autenticado.headers.get('access-control-allow-credentials'), 'true');
    assert.ok(!JSON.stringify(corpoLogin).includes(cookieAcesso));
    assert.ok(!JSON.stringify(corpoLogin).includes(cookieAtualizacao));

    const claims = jwt.verify(cookieAcesso, segredoJWT, {
      algorithms: ['HS256'], issuer: emissorJWT, audience: audienciaJWT,
    }) as jwt.JwtPayload;
    assert.equal(claims.sub, idUsuario);
    assert.equal(claims.nome, 'Usuário auth');
    assert.equal(claims.imagem, 'https://example.test/foto.png');
    assert.deepEqual(claims.perfis, ['aluno']);
    const tokenAcessoExpirado = jwt.sign({
      sid: claims.sid,
      nome: claims.nome,
      imagem: claims.imagem,
      perfis: claims.perfis,
    }, segredoJWT, {
      algorithm: 'HS256', subject: idUsuario, issuer: emissorJWT, audience: audienciaJWT, expiresIn: -1,
    });
    const sessaoAntes = await admin.query<{ id: string; hash_token: string; expira_em: Date }>(
      'SELECT id::text AS id, hash_token, expira_em FROM atenadados.sessoes WHERE id = $1', [claims.sid],
    );
    assert.equal(sessaoAntes.rowCount, 1);
    assert.equal(sessaoAntes.rows[0]!.hash_token, digest(cookieAtualizacao));
    assert.notEqual(sessaoAntes.rows[0]!.hash_token, cookieAtualizacao);

    const respostaMe = await me(`corujao_acesso=${cookieAcesso}`);
    assert.equal(respostaMe.status, 200);
    assert.deepEqual(await respostaMe.json(), { usuario: corpoLogin.usuario });
    assert.equal((await me('corujao_acesso=assinatura-invalida')).status, 401);
    assert.equal((await me(`corujao_acesso=${tokenAcessoExpirado}`)).status, 401);
    const tokenDeOutroSegredo = jwt.sign({ sid: claims.sid }, 'segredo-incorreto', {
      algorithm: 'HS256', subject: idUsuario, issuer: emissorJWT, audience: audienciaJWT,
    });
    assert.equal((await me(`corujao_acesso=${tokenDeOutroSegredo}`)).status, 401);
    const tokenDeOutraSessao = jwt.sign({
      sid: randomUUID(), nome: claims.nome, imagem: claims.imagem, perfis: claims.perfis,
    }, segredoJWT, {
      algorithm: 'HS256', subject: idUsuario, issuer: emissorJWT, audience: audienciaJWT, expiresIn: 60,
    });
    assert.equal((await me(`corujao_acesso=${tokenDeOutraSessao}`)).status, 401);
    assert.equal((await post('/refresh', undefined, 'corujao_atualizacao=j%3A%7B%22x%22%3A1%7D')).status, 401);
    assert.equal((await post('/logout', undefined, 'corujao_atualizacao=j%3A%7B%22x%22%3A1%7D')).status, 200);
    assert.equal((await post('/refresh', undefined, `corujao_atualizacao=${cookieAtualizacao}`, 'https://outro.example')).status, 403);
    assert.equal((await post('/logout', undefined, `corujao_atualizacao=${cookieAtualizacao}`, 'https://outro.example')).status, 403);
    assert.deepEqual(await (await fetch(rotaPerfil, { headers: { Cookie: `corujao_acesso=${cookieAcesso}` } })).json(),
      { erro: 'Perfil insuficiente' });

    await admin.query('DELETE FROM atenadados.perfis WHERE id_usuario = $1', [idUsuario]);
    await admin.query('INSERT INTO atenadados.perfis (id_usuario, perfil) VALUES ($1, $2)', [idUsuario, 'admin']);
    assert.deepEqual((await (await me(`corujao_acesso=${cookieAcesso}`)).json()), {
      usuario: { ...corpoLogin.usuario, perfis: ['admin'] },
    });
    assert.equal((await fetch(rotaPerfil, { headers: { Cookie: `corujao_acesso=${cookieAcesso}` } })).status, 403,
      'perfil exigido usa os perfis assinados no token até refresh');

    await admin.query('UPDATE atenadados.usuarios SET ativo = false WHERE id = $1', [idUsuario]);
    assert.equal((await me(`corujao_acesso=${cookieAcesso}`)).status, 401);
    assert.equal((await post('/refresh', undefined, `corujao_atualizacao=${cookieAtualizacao}`)).status, 401);
    await admin.query('UPDATE atenadados.usuarios SET ativo = true WHERE id = $1', [idUsuario]);

    const refreshAposJWTExpirado = await post('/refresh', undefined, `corujao_atualizacao=${cookieAtualizacao}`);
    assert.equal(refreshAposJWTExpirado.status, 200, 'sessão ativa pode renovar um JWT de acesso expirado');
    cookieAcesso = cookieSetado(refreshAposJWTExpirado, 'corujao_acesso');
    cookieAtualizacao = cookieSetado(refreshAposJWTExpirado, 'corujao_atualizacao');
    assert.equal((await me(`corujao_acesso=${tokenAcessoExpirado}`)).status, 401);

    const atualizacoes = await Promise.all([
      post('/refresh', undefined, `corujao_atualizacao=${cookieAtualizacao}`),
      post('/refresh', undefined, `corujao_atualizacao=${cookieAtualizacao}`),
    ]);
    assert.deepEqual(atualizacoes.map(({ status }) => status).sort(), [200, 401]);
    const respostaAtualizada = atualizacoes.find(({ status }) => status === 200)!;
    const cookieAcessoNovo = cookieSetado(respostaAtualizada, 'corujao_acesso');
    const cookieAtualizacaoNova = cookieSetado(respostaAtualizada, 'corujao_atualizacao');
    const claimsNovas = jwt.verify(cookieAcessoNovo, segredoJWT, {
      algorithms: ['HS256'], issuer: emissorJWT, audience: audienciaJWT,
    }) as jwt.JwtPayload;
    assert.deepEqual(claimsNovas.perfis, ['admin']);
    assert.equal((await admin.query('SELECT hash_token FROM atenadados.sessoes WHERE id = $1', [claims.sid])).rows[0]!.hash_token,
      digest(cookieAtualizacaoNova));
    assert.equal((await admin.query('SELECT expira_em FROM atenadados.sessoes WHERE id = $1', [claims.sid])).rows[0]!.expira_em.getTime(),
      sessaoAntes.rows[0]!.expira_em.getTime());
    assert.equal((await post('/refresh', undefined, `corujao_atualizacao=${cookieAtualizacao}`)).status, 401);
    assert.equal((await fetch(rotaPerfil, { headers: { Cookie: `corujao_acesso=${cookieAcessoNovo}` } })).status, 200);

    const refreshComCorpo = await post('/refresh', { qualquer: true }, `corujao_atualizacao=${cookieAtualizacaoNova}`);
    assert.equal(refreshComCorpo.status, 400);
    const logout = await post('/logout', undefined,
      `corujao_acesso=${cookieAcessoNovo}; corujao_atualizacao=${cookieAtualizacaoNova}`);
    assert.equal(logout.status, 200);
    assert.equal((await admin.query('SELECT revogado_em FROM atenadados.sessoes WHERE id = $1', [claims.sid])).rows[0]!.revogado_em === null, false);
    assert.equal((await me(`corujao_acesso=${cookieAcessoNovo}`)).status, 401);
    assert.equal((await post('/refresh', undefined, `corujao_atualizacao=${cookieAtualizacaoNova}`)).status, 401);

    const loginExpirado = await login(email, senha);
    const tokenExpirado = cookieSetado(loginExpirado, 'corujao_acesso');
    const claimsExpiradas = jwt.verify(tokenExpirado, segredoJWT, {
      algorithms: ['HS256'], issuer: emissorJWT, audience: audienciaJWT,
    }) as jwt.JwtPayload;
    await admin.query('UPDATE atenadados.sessoes SET expira_em = now() - interval \'1 second\' WHERE id = $1', [claimsExpiradas.sid]);
    assert.equal((await me(`corujao_acesso=${tokenExpirado}`)).status, 401);
    assert.equal((await post('/refresh', undefined,
      `corujao_atualizacao=${cookieSetado(loginExpirado, 'corujao_atualizacao')}`)).status, 401);

    let limiteAtingido = false;
    for (let tentativa = 0; tentativa < 12; tentativa += 1) {
      const resposta = await login(email, 'senha-incorreta');
      if (resposta.status === 429) {
        limiteAtingido = true;
        break;
      }
      assert.equal(resposta.status, 401);
    }
    assert.equal(limiteAtingido, true, 'login limita tentativas inválidas');
  } finally {
    for (const server of [servidor, servidorPerfil]) {
      if (server.listening) {
        const closed = new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
        server.closeAllConnections();
        await closed;
      }
    }
    await admin.query('DELETE FROM atenadados.usuarios WHERE id = ANY($1::uuid[])', [[idUsuario, idInativo]]);
    await pool.end();
    await admin.end();
  }
});
