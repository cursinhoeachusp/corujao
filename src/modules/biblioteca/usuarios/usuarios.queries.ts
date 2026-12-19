import { pool } from '../../../config/db.js';

const FUSO_HORARIO = 'America/Sao_Paulo';

export interface EnderecoUsuario {
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
}

export interface UsuarioListagem {
  id: string;
  nome: string | null;
  gmail: string | null;
  telefone: string | null;
  cpf: string | null;
  status: 'Regular' | 'Bloqueado';
  endereco: EnderecoUsuario;
}

export interface UsuarioBusca {
  id: string;
  nome: string | null;
  cpf: string | null;
}

export interface UsuarioAtrasado {
  id: string;
  nome: string | null;
  gmail: string | null;
  telefone: string | null;
  cpf: string | null;
  status: 'Regular' | 'Bloqueado';
}

export interface EmprestimoResumo {
  titulo: string | null;
  data_limite: string | null;
}

export interface ReservaResumo {
  titulo: string | null;
  data_efetuacao: string | null;
}

export interface UsuarioResumo {
  emprestimos: EmprestimoResumo[];
  reservas: ReservaResumo[];
}

interface UsuarioBancoRow {
  id: string;
  nome: string | null;
  gmail: string | null;
  cpf: string | null;
  bloqueado: boolean;
}

const CONDICAO_ATRASO_SQL = `
  EXISTS (
    SELECT 1
    FROM emprestimos e
    WHERE e.id_aluno = a.id
      AND e.data_devolucao IS NULL
      AND e.data_limite < (now() AT TIME ZONE '${FUSO_HORARIO}')::date
  )
`;

const CONDICAO_PENALIDADE_ATIVA_SQL = `
  EXISTS (
    SELECT 1
    FROM penalidades p
    WHERE p.id_aluno = a.id
      AND (
        p.data_fim IS NULL
        OR p.data_fim >= (now() AT TIME ZONE '${FUSO_HORARIO}')::date
      )
  )
`;

function escaparLike(q: string): string {
  return `%${q.replace(/[\\%_]/g, '\\$&')}%`;
}

// o schema atual de agora ainda nao tem colunas de telefone e endereco;
// eu deixei as chaves com null por enquanto para respeitar o ENDPOINTS_NOVOS.md, mas podemos averiguar diferenças no futuro
function mapearUsuarioListagem(row: UsuarioBancoRow): UsuarioListagem {
  return {
    id: row.id,
    nome: row.nome,
    gmail: row.gmail,
    telefone: null,
    cpf: row.cpf,
    status: row.bloqueado ? 'Bloqueado' : 'Regular',
    endereco: {
      cep: null,
      logradouro: null,
      numero: null,
      complemento: null,
    },
  };
}

function mapearUsuarioAtrasado(row: UsuarioBancoRow): UsuarioAtrasado {
  return {
    id: row.id,
    nome: row.nome,
    gmail: row.gmail,
    telefone: null,
    cpf: row.cpf,
    status: row.bloqueado ? 'Bloqueado' : 'Regular',
  };
}

export async function listarUsuarios(): Promise<UsuarioListagem[]> {
  const result = await pool.query<UsuarioBancoRow>(
    `
      SELECT
        a.id::text AS id,
        u.nome,
        u.email AS gmail,
        a.identidade AS cpf,
        (${CONDICAO_ATRASO_SQL} OR ${CONDICAO_PENALIDADE_ATIVA_SQL}) AS bloqueado
      FROM alunos a
      LEFT JOIN usuarios u
        ON u.id = a.id_usuario
      ORDER BY u.nome
    `,
  );
  return result.rows.map(mapearUsuarioListagem);
}

export async function buscarUsuarios(q: string): Promise<UsuarioBusca[]> {
  const termo = escaparLike(q);
  const result = await pool.query<UsuarioBusca>(
    `
      SELECT
        a.id::text AS id,
        u.nome,
        a.identidade AS cpf
      FROM alunos a
      LEFT JOIN usuarios u
        ON u.id = a.id_usuario
      WHERE u.nome ILIKE $1 ESCAPE '\\'
        OR a.identidade ILIKE $1 ESCAPE '\\'
      ORDER BY u.nome
    `,
    [termo],
  );
  return result.rows;
}

export async function listarUsuariosAtrasados(q?: string): Promise<UsuarioAtrasado[]> {
  const filtros = [CONDICAO_ATRASO_SQL];
  const valores: unknown[] = [];

  if (q !== undefined) {
    valores.push(escaparLike(q));
    filtros.push(`(u.nome ILIKE $1 ESCAPE '\\' OR a.identidade ILIKE $1 ESCAPE '\\')`);
  }

  const result = await pool.query<UsuarioBancoRow>(
    `
      SELECT
        a.id::text AS id,
        u.nome,
        u.email AS gmail,
        a.identidade AS cpf,
        true AS bloqueado
      FROM alunos a
      LEFT JOIN usuarios u
        ON u.id = a.id_usuario
      WHERE ${filtros.join('\n        AND ')}
      ORDER BY u.nome
    `,
    valores,
  );
  return result.rows.map(mapearUsuarioAtrasado);
}

export async function buscarUsuarioPorId(id: string): Promise<UsuarioListagem | null> {
  const result = await pool.query<UsuarioBancoRow>(
    `
      SELECT
        a.id::text AS id,
        u.nome,
        u.email AS gmail,
        a.identidade AS cpf,
        (${CONDICAO_ATRASO_SQL} OR ${CONDICAO_PENALIDADE_ATIVA_SQL}) AS bloqueado
      FROM alunos a
      LEFT JOIN usuarios u
        ON u.id = a.id_usuario
      WHERE a.id = $1
    `,
    [id],
  );
  return result.rows[0] ? mapearUsuarioListagem(result.rows[0]) : null;
}

export async function buscarResumoUsuario(id: string): Promise<UsuarioResumo | null> {
  const found = await pool.query(
    `
      SELECT 1
      FROM alunos
      WHERE id = $1
    `,
    [id],
  );
  if (!found.rowCount) return null;

  const [emprestimos, reservas] = await Promise.all([
    pool.query<EmprestimoResumo>(
      `
        SELECT
          l.titulo,
          to_char(em.data_limite, 'YYYY-MM-DD') AS data_limite
        FROM emprestimos em
        JOIN exemplares ex
          ON ex.id = em.id_exemplar
        JOIN livros l
          ON l.id = ex.id_livro
        WHERE em.id_aluno = $1
          AND em.data_devolucao IS NULL
        ORDER BY em.data_limite ASC NULLS LAST, l.titulo ASC
      `,
      [id],
    ),
    pool.query<ReservaResumo>(
      `
        SELECT
          l.titulo,
          to_char((r.criado_em AT TIME ZONE '${FUSO_HORARIO}')::date, 'YYYY-MM-DD') AS data_efetuacao
        FROM reservas r
        JOIN livros l
          ON l.id = r.id_livro
        WHERE r.id_aluno = $1
          AND r.concluido = false
        ORDER BY r.criado_em ASC, l.titulo ASC
      `,
      [id],
    ),
  ]);

  return {
    emprestimos: emprestimos.rows,
    reservas: reservas.rows,
  };
}
