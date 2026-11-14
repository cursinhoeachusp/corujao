-- 1. Usuários, Credenciais, Identidades, Sessões e Perfis
INSERT INTO atenadados.usuarios (id, nome, email, ativo) 
VALUES ('11111111-1111-1111-1111-111111111111', 'Aluno Teste', 'aluno.teste@usp.br', true) 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.credenciais (id_usuario, hash_senha) 
VALUES ('11111111-1111-1111-1111-111111111111', '$2b$10$ExemploDeHashDeSenhaFalsa') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.identidades (id_usuario, provedor, id_usuario_provedor) 
VALUES ('11111111-1111-1111-1111-111111111111', 'google', 'g-123456789') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.sessoes (id_usuario, hash_token, expira_em) 
VALUES ('11111111-1111-1111-1111-111111111111', 'token-sessao-fake-123', '2027-01-01 00:00:00+00') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.perfis (id_usuario, perfil) 
VALUES ('11111111-1111-1111-1111-111111111111', 'aluno') 
ON CONFLICT DO NOTHING;

-- 2. Alunos e Matrículas
INSERT INTO atenadados.alunos (id, id_usuario, ra) 
VALUES ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', '202601001') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.matriculas (id, id_aluno, turno, data_ingresso) 
VALUES ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'Noturno', '2026-01-01') 
ON CONFLICT DO NOTHING;

-- 3. Dias Letivos, Presenças e Justificativas
INSERT INTO atenadados.dias_letivos (id, data, turno, status) 
VALUES ('44444444-4444-4444-4444-444444444444', '2026-05-21', 'Noturno', 'Normal') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.presencas (id, id_matricula, id_dia_letivo, status) 
VALUES ('55555555-5555-5555-5555-555555555555', '33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444', 'falta') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.justificativas (id, id_presenca, motivo, status) 
VALUES ('66666666-6666-6666-6666-666666666666', '55555555-5555-5555-5555-555555555555', 'Atestado médico de teste', 'pendente') 
ON CONFLICT DO NOTHING;

-- 4. Biblioteca: Livros, Exemplares, Empréstimos, Reservas e Penalidades
INSERT INTO atenadados.livros (id, isbn, titulo, autor, editora, edicao, categoria) 
VALUES ('77777777-7777-7777-7777-777777777777', '978-8576082675', 'Clean Code', 'Robert C. Martin', 'Alta Books', '1', 'Tecnologia') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.exemplares (id, id_livro, codigo, status) 
VALUES ('88888888-8888-8888-8888-888888888888', '77777777-7777-7777-7777-777777777777', 'CC-001', 'emprestado') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.emprestimos (id, id_aluno, id_exemplar, data_inicio, data_limite) 
VALUES ('99999999-9999-9999-9999-999999999999', '22222222-2222-2222-2222-222222222222', '88888888-8888-8888-8888-888888888888', '2026-11-01', '2026-11-15') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.penalidades (id, id_aluno, id_emprestimo, data_inicio, tipo, causa) 
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', '99999999-9999-9999-9999-999999999999', '2026-11-16', 'Suspensão', 'Atraso na devolução') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.reservas (id, id_aluno, id_livro, concluido) 
VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', '77777777-7777-7777-7777-777777777777', false) 
ON CONFLICT DO NOTHING;

-- 5. Agendas, Inscrições e Ministrações
INSERT INTO atenadados.agendas (id, turno, dia_semana, disciplina) 
VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Noturno', 'Segunda-feira', 'Sistemas de Informação') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.inscricoes (id, id_usuario, id_agenda) 
VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-cccccccccccc') 
ON CONFLICT DO NOTHING;

INSERT INTO atenadados.ministracoes (id, id_usuario, id_agenda) 
VALUES ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-cccccccccccc') 
ON CONFLICT DO NOTHING;