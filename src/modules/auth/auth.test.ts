import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { segredoJWT, audienciaJWT, duracaoAcessoSegundos, emissorJWT } from './auth.config.js';
import { loginSchema } from './auth.schemas.js';
import { criarTokenAcesso, criarTokenAtualizacao, gerarHashToken, verificarTokenAcesso } from './auth.tokens.js';
import { exigirPerfil } from './auth.middleware.js';

test('login normaliza email e preserva a senha literal', () => {
  assert.deepEqual(loginSchema.parse({ email: ' TESTE@usp.br ', senha: ' senha ' }), {
    email: 'teste@usp.br', senha: ' senha ',
  });
});

test('login rejeita campos extras e entradas inválidas', () => {
  for (const body of [
    {}, null, [], 'texto',
    { email: 'sem-email', senha: 'x' },
    { email: 'a@b.com', senha: '' },
    { email: 'a@b.com', senha: 'x'.repeat(257) },
    { email: 'a@b.com', senha: 'x', perfil: 'admin' },
  ]) {
    assert.equal(loginSchema.safeParse(body).success, false, JSON.stringify(body));
  }
});

test('JWT access binds session and user, signs expected claims, and rejects a wrong key', () => {
  const usuario = {
    id: 'f2000000-0000-4000-8000-000000000101',
    nome: 'Teste',
    imagem: null,
    perfis: ['aluno'],
  };
  const sessao = 'f2000000-0000-4000-8000-000000000501';
  const token = criarTokenAcesso(usuario, sessao, 900);
  const claims = jwt.verify(token, segredoJWT, { algorithms: ['HS256'], issuer: emissorJWT, audience: audienciaJWT }) as jwt.JwtPayload;
  assert.equal(claims.sub, usuario.id);
  assert.equal(claims.sid, sessao);
  assert.equal(claims.nome, usuario.nome);
  assert.equal(claims.imagem, null);
  assert.deepEqual(claims.perfis, usuario.perfis);
  assert.equal(claims.exp! - claims.iat!, duracaoAcessoSegundos);
  assert.deepEqual(verificarTokenAcesso(token), {
    idUsuario: usuario.id,
    idSessao: sessao,
    nome: usuario.nome,
    imagem: null,
    perfis: ['aluno'],
  });
  assert.equal(verificarTokenAcesso(jwt.sign({ sub: usuario.id, sid: sessao }, 'wrong-secret')), null);
});

test('refresh token is random and only a deterministic SHA-256 digest is stored', () => {
  const primeiro = criarTokenAtualizacao();
  const segundo = criarTokenAtualizacao();
  assert.match(primeiro, /^[0-9a-f]{64}$/);
  assert.notEqual(primeiro, segundo);
  const digest = gerarHashToken(primeiro);
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(digest, gerarHashToken(primeiro));
  assert.notEqual(digest, primeiro);
});

test('profile middleware permits any listed profile and rejects missing or disallowed profiles', () => {
  function executar(perfisUsuario: string[] | undefined, ...permitidos: string[]) {
    const res = {
      locals: perfisUsuario === undefined
        ? {}
        : { usuarioAutenticado: { id: 'usuario', nome: null, imagem: null, perfis: perfisUsuario } },
      statusCode: 200,
      body: undefined as unknown,
      status(codigo: number) {
        this.statusCode = codigo;
        return this;
      },
      json(corpo: unknown) {
        this.body = corpo;
        return this;
      },
    };
    let chamouNext = false;
    exigirPerfil(...permitidos)({} as Request, res as unknown as Response, (() => { chamouNext = true; }) as NextFunction);
    return { chamouNext, status: res.statusCode, body: res.body };
  }

  assert.deepEqual(executar(['bibliotecario'], 'admin', 'bibliotecario'), {
    chamouNext: true, status: 200, body: undefined,
  });
  assert.deepEqual(executar(['admin'], 'admin', 'bibliotecario'), {
    chamouNext: true, status: 200, body: undefined,
  });
  assert.deepEqual(executar(['aluno'], 'admin', 'bibliotecario'), {
    chamouNext: false, status: 403, body: { erro: 'Perfil insuficiente' },
  });
  assert.deepEqual(executar(undefined, 'admin'), {
    chamouNext: false, status: 401, body: { erro: 'Sessão inválida' },
  });
  assert.deepEqual(executar(['admin'], 'admin'), {
    chamouNext: true, status: 200, body: undefined,
  });
  assert.deepEqual(executar(['admin']), {
    chamouNext: false, status: 403, body: { erro: 'Perfil insuficiente' },
  });
});
