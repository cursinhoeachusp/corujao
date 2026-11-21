import type { PoolClient } from 'pg';
import { executarTransacao, pool } from '../../config/db.js';
import { duracaoSessaoSegundos } from './auth.config.js';
import type { UsuarioSessao } from './auth.tokens.js';

export interface CredencialUsuario {
  id: string;
  ativo: boolean;
  hashSenha: string | null;
}

interface SessaoBanco {
  id: string;
  id_usuario: string;
  expira_em: Date;
  nome: string | null;
  imagem: string | null;
}

async function buscarPerfis(cliente: PoolClient, idUsuario: string) {
  const resultado = await cliente.query<{ perfil: string }>(
    `SELECT perfil
     FROM atenadados.perfis
     WHERE id_usuario = $1
     ORDER BY perfil`,
    [idUsuario],
  );
  return resultado.rows.map(({ perfil }) => perfil);
}

export async function buscarCredenciais(email: string): Promise<CredencialUsuario[]> {
  const resultado = await pool.query<{
    id: string; ativo: boolean; hash_senha: string | null;
  }>(
    `SELECT u.id::text AS id, u.ativo, c.hash_senha
     FROM atenadados.usuarios u
     LEFT JOIN atenadados.credenciais c ON c.id_usuario = u.id
     WHERE lower(u.email) = lower($1)
     LIMIT 2`,
    [email],
  );
  return resultado.rows.map((usuario) => ({
    id: usuario.id,
    ativo: usuario.ativo,
    hashSenha: usuario.hash_senha,
  }));
}

export async function criarSessao(idUsuario: string, hashToken: string) {
  return executarTransacao(async (cliente) => {
    const usuario = await buscarUsuarioComPerfis(cliente, idUsuario);
    if (!usuario) return null;

    const sessao = await cliente.query<{ id: string; expira_em: Date }>(
      `INSERT INTO atenadados.sessoes (id_usuario, hash_token, expira_em)
       VALUES ($1, $2, now() + ($3::int * interval '1 second'))
       RETURNING id::text AS id, expira_em`,
      [idUsuario, hashToken, duracaoSessaoSegundos],
    );
    return { id: sessao.rows[0]!.id, expiraEm: sessao.rows[0]!.expira_em, usuario };
  });
}

async function buscarUsuarioComPerfis(cliente: PoolClient, idUsuario: string): Promise<UsuarioSessao | null> {
  const resultado = await cliente.query<{
    id: string; nome: string | null; imagem: string | null;
  }>(
    `SELECT id::text AS id, nome, imagem
     FROM atenadados.usuarios
     WHERE id = $1 AND ativo = true
     FOR SHARE`,
    [idUsuario],
  );
  const usuario = resultado.rows[0];
  if (!usuario) return null;
  return { ...usuario, perfis: await buscarPerfis(cliente, idUsuario) };
}

export async function buscarUsuarioDaSessao(idSessao: string, idUsuario: string): Promise<UsuarioSessao | null> {
  const resultado = await pool.query<{
    id: string; nome: string | null; imagem: string | null;
  }>(
    `SELECT u.id::text AS id, u.nome, u.imagem
     FROM atenadados.sessoes s
     JOIN atenadados.usuarios u ON u.id = s.id_usuario
     WHERE s.id = $1 AND s.id_usuario = $2
       AND s.revogado_em IS NULL AND s.expira_em > now() AND u.ativo = true
     LIMIT 1`,
    [idSessao, idUsuario],
  );
  const usuario = resultado.rows[0];
  if (!usuario) return null;
  const perfis = await pool.query<{ perfil: string }>(
    'SELECT perfil FROM atenadados.perfis WHERE id_usuario = $1 ORDER BY perfil',
    [idUsuario],
  );
  return { ...usuario, perfis: perfis.rows.map(({ perfil }) => perfil) };
}

export async function sessaoAtiva(idSessao: string, idUsuario: string) {
  const resultado = await pool.query(
    `SELECT 1
     FROM atenadados.sessoes s
     JOIN atenadados.usuarios u ON u.id = s.id_usuario
     WHERE s.id = $1 AND s.id_usuario = $2
       AND s.revogado_em IS NULL AND s.expira_em > now() AND u.ativo = true`,
    [idSessao, idUsuario],
  );
  return resultado.rowCount === 1;
}

export async function rotacionarSessao(hashAntigo: string, hashNovo: string) {
  return executarTransacao(async (cliente) => {
    const sessao = await cliente.query<SessaoBanco>(
      `SELECT s.id::text AS id, s.id_usuario::text AS id_usuario, s.expira_em, u.nome, u.imagem
       FROM atenadados.sessoes s
       JOIN atenadados.usuarios u ON u.id = s.id_usuario
       WHERE s.hash_token = $1 AND s.revogado_em IS NULL
         AND s.expira_em > now() AND u.ativo = true
       FOR UPDATE OF s`,
      [hashAntigo],
    );
    const anterior = sessao.rows[0];
    if (!anterior) return null;

    const ttl = Math.floor((anterior.expira_em.getTime() - Date.now()) / 1000);
    if (ttl <= 0) return null;
    const perfis = await buscarPerfis(cliente, anterior.id_usuario);
    const atualizado = await cliente.query(
      `UPDATE atenadados.sessoes
       SET hash_token = $1, ultimo_uso_em = now()
       WHERE id = $2 AND hash_token = $3
         AND revogado_em IS NULL AND expira_em > now()`,
      [hashNovo, anterior.id, hashAntigo],
    );
    if (atualizado.rowCount !== 1) return null;
    return {
      id: anterior.id,
      expiraEm: anterior.expira_em,
      usuario: { id: anterior.id_usuario, nome: anterior.nome, imagem: anterior.imagem, perfis },
    };
  });
}

export async function revogarSessao(idSessao: string | null, hashToken: string | null) {
  if (!idSessao && !hashToken) return;
  await pool.query(
    `
      UPDATE atenadados.sessoes
      SET revogado_em = now()
      WHERE revogado_em IS NULL
        AND (id = $1 OR hash_token = $2)
    `,
    [idSessao, hashToken],
  );
}
