CREATE TABLE atenadados.usuarios (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    nupe text,
    nome text,
    email text UNIQUE,
    email_verificado_em timestamptz,
    ativo boolean NOT NULL DEFAULT true
);

CREATE TABLE atenadados.credenciais (
    id_usuario uuid PRIMARY KEY REFERENCES atenadados.usuarios(id) ON DELETE CASCADE,
    criado_em timestamptz NOT NULL DEFAULT now(),
    hash_senha text NOT NULL
);

CREATE TABLE atenadados.identidades (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid NOT NULL REFERENCES atenadados.usuarios(id) ON DELETE CASCADE,
    provedor text NOT NULL,
    id_usuario_provedor text NOT NULL,
    UNIQUE (provedor, id_usuario_provedor)
);

CREATE TABLE atenadados.sessoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid NOT NULL REFERENCES atenadados.usuarios(id) ON DELETE CASCADE,
    hash_token text NOT NULL UNIQUE,
    expira_em timestamptz NOT NULL,
    revogado_em timestamptz,
    ultimo_uso_em timestamptz,
    user_agent text,
    ip_origem inet
);

CREATE TABLE atenadados.perfis (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid NOT NULL REFERENCES atenadados.usuarios(id) ON DELETE CASCADE,
    perfil text NOT NULL
);

CREATE TABLE atenadados.agendas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    turno text,
    dia_semana text,
    data date,
    horario_inicio time,
    horario_fim time,
    disciplina text,
    tipo text
);

CREATE TABLE atenadados.alunos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid UNIQUE REFERENCES atenadados.usuarios(id) ON DELETE SET NULL,
    identidade text UNIQUE,
    ra text UNIQUE
);

CREATE TABLE atenadados.dias_letivos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    data date,
    turno text,
    status text,
    CONSTRAINT dias_letivos_data_turno_key UNIQUE (data, turno)
);

CREATE TABLE atenadados.livros (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    isbn text,
    titulo text,
    autor text,
    editora text,
    edicao text,
    categoria text
);

CREATE TABLE atenadados.exemplares (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_livro uuid REFERENCES atenadados.livros(id) ON DELETE SET NULL,
    codigo text,
    status text
);

CREATE TABLE atenadados.matriculas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES atenadados.alunos(id) ON DELETE SET NULL,
    turno text,
    data_ingresso date,
    data_conclusao date,
    data_evasao date,
    motivo_evasao text,
    CONSTRAINT matriculas_aluno_data_ingresso_key UNIQUE (id_aluno, data_ingresso)
);

CREATE TABLE atenadados.presencas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_matricula uuid REFERENCES atenadados.matriculas(id) ON DELETE SET NULL,
    id_dia_letivo uuid REFERENCES atenadados.dias_letivos(id) ON DELETE SET NULL,
    status text,
    CONSTRAINT presencas_matricula_dia_letivo_key UNIQUE (id_matricula, id_dia_letivo)
);

CREATE TABLE atenadados.justificativas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_presenca uuid UNIQUE NOT NULL REFERENCES atenadados.presencas(id) ON DELETE CASCADE,
    motivo text,
    status text NOT NULL DEFAULT 'pendente'
);

CREATE TABLE atenadados.inscricoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid REFERENCES atenadados.usuarios(id) ON DELETE SET NULL,
    id_agenda uuid REFERENCES atenadados.agendas(id) ON DELETE SET NULL
);

CREATE TABLE atenadados.ministracoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_usuario uuid REFERENCES atenadados.usuarios(id) ON DELETE SET NULL,
    id_agenda uuid REFERENCES atenadados.agendas(id) ON DELETE SET NULL
);

CREATE TABLE atenadados.emprestimos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES atenadados.alunos(id) ON DELETE SET NULL,
    id_exemplar uuid REFERENCES atenadados.exemplares(id) ON DELETE SET NULL,
    data_inicio date,
    data_limite date,
    data_devolucao date,
    renovacoes integer NOT NULL DEFAULT 0
);

CREATE TABLE atenadados.penalidades (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES atenadados.alunos(id) ON DELETE SET NULL,
    id_emprestimo uuid REFERENCES atenadados.emprestimos(id) ON DELETE SET NULL,
    data_inicio date,
    data_fim date,
    tipo text,
    causa text
);

CREATE TABLE atenadados.reservas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES atenadados.alunos(id) ON DELETE SET NULL,
    id_livro uuid REFERENCES atenadados.livros(id) ON DELETE SET NULL,
    concluido boolean NOT NULL DEFAULT false
);

CREATE TABLE atenadados.avaliacoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    nome text,
    tipo text,
    data_aplicacao date,
    quantidade_questoes integer,
);

CREATE TABLE atenadados.questoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_avaliacao uuid REFERENCES atenadados.avaliacoes(id) ON DELETE SET NULL,
    numero integer,
    disciplina text,
    gabarito text,
    anulada boolean NOT NULL DEFAULT false,
);

CREATE TABLE atenadados.resultados (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_aluno uuid REFERENCES atenadados.alunos(id) ON DELETE SET NULL,
    id_avaliacao uuid REFERENCES atenadados.avaliacoes(id) ON DELETE SET NULL,
    status text,
    data_correcao date,
    nota integer,
);

CREATE TABLE atenadados.respostas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    id_resultado uuid REFERENCES atenadados.resultados(id) ON DELETE SET NULL,
    id_questao uuid REFERENCES atenadados.questoes(id) ON DELETE SET NULL,
    alternativa text,
    status text,
);