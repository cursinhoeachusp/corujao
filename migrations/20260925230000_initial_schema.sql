CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public.usuarios (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    email text UNIQUE,
    senha_hash text,
    nome text,
    email_verificado_em timestamptz,
    ativo boolean NOT NULL DEFAULT true
);

CREATE TABLE public.identidades (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
    provedor text NOT NULL,
    provedor_usuario_id text NOT NULL,
    criado_em timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provedor, provedor_usuario_id)
);

CREATE TABLE public.sessoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz
);

CREATE TABLE public.agendas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    turno text,
    dia_semana text,
    data date,
    horario_inicio time,
    horario_fim time,
    disciplina text,
    tipo text
);

CREATE TABLE public.alunos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid UNIQUE REFERENCES public.usuarios(id) ON DELETE SET NULL,
    identidade text UNIQUE,
    ra text UNIQUE
);

CREATE TABLE public.dias_letivos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    data date UNIQUE,
    turno text,
    status text
);

CREATE TABLE public.livros (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    isbn text,
    titulo text,
    autor text,
    editora text,
    edicao text,
    categoria text,
    CONSTRAINT livros_isbn_unique UNIQUE (isbn)
);

CREATE TABLE public.exemplares (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_livro uuid REFERENCES public.livros(id) ON DELETE SET NULL,
    codigo text,
    status text,
    CONSTRAINT exemplares_codigo_unique UNIQUE (codigo)
);

CREATE TABLE public.matriculas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES public.alunos(id) ON DELETE SET NULL,
    turno text,
    data_ingresso date,
    data_conclusao date,
    data_evasao date,
    motivo_evasao text
);

CREATE TABLE public.presencas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_matricula uuid REFERENCES public.matriculas(id) ON DELETE SET NULL,
    id_dia_letivo uuid REFERENCES public.dias_letivos(id) ON DELETE SET NULL,
    status text
);

CREATE TABLE public.justificativas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_presenca uuid UNIQUE NOT NULL REFERENCES public.presencas(id) ON DELETE CASCADE,
    motivo text,
    status text
);

CREATE TABLE public.inscricoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
    id_agenda uuid REFERENCES public.agendas(id) ON DELETE SET NULL
);

CREATE TABLE public.ministracoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
    id_agenda uuid REFERENCES public.agendas(id) ON DELETE SET NULL
);

CREATE TABLE public.emprestimos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES public.alunos(id) ON DELETE SET NULL,
    id_exemplar uuid REFERENCES public.exemplares(id) ON DELETE SET NULL,
    data_inicio date,
    data_limite date,
    data_devolucao date,
    renovacoes smallint NOT NULL DEFAULT 0
);

CREATE TABLE public.penalidades (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES public.alunos(id) ON DELETE SET NULL,
    id_emprestimo uuid REFERENCES public.emprestimos(id) ON DELETE SET NULL,
    data_inicio date,
    data_fim date,
    tipo text,
    causa text
);

CREATE TABLE public.reservas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES public.alunos(id) ON DELETE SET NULL,
    id_livro uuid REFERENCES public.livros(id) ON DELETE SET NULL,
    concluido boolean NOT NULL DEFAULT false
);

CREATE TABLE public.perfis (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
    perfil text NOT NULL
);
