-- Executar somente em banco LOCAL DESCARTÁVEL com o schema oficial.
-- Independente das fixtures da fase 1. INSERT sem upsert: colisões abortam tudo.
BEGIN;
SET LOCAL search_path = atenadados, public;
INSERT INTO usuarios (id, nome) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'Aluno Teste Fase 2 A'),
  ('f2000000-0000-4000-8000-000000000002', 'Aluno Teste Fase 2 B');
INSERT INTO alunos (id, id_usuario) VALUES
  ('f2000000-0000-4000-8000-000000000101', 'f2000000-0000-4000-8000-000000000001'),
  ('f2000000-0000-4000-8000-000000000102', 'f2000000-0000-4000-8000-000000000002');
INSERT INTO livros (id, titulo, isbn) VALUES
  ('f2000000-0000-4000-8000-000000000201', 'Livro Teste Fase 2 A', 'fase2-livro-a'),
  ('f2000000-0000-4000-8000-000000000202', 'Livro Teste Fase 2 B', 'fase2-livro-b');
INSERT INTO exemplares (id, id_livro, codigo, status) VALUES
  ('f2000000-0000-4000-8000-000000000301', 'f2000000-0000-4000-8000-000000000201', 'fase2-livro-a-1', 'disponivel'),
  ('f2000000-0000-4000-8000-000000000302', 'f2000000-0000-4000-8000-000000000201', 'fase2-livro-a-2', 'disponivel'),
  ('f2000000-0000-4000-8000-000000000303', 'f2000000-0000-4000-8000-000000000201', 'fase2-livro-a-3', 'disponivel');
-- Reserva 501 é válida para o livro A; 502 pertence ao livro B, para testar rejeição.
INSERT INTO reservas (id, id_aluno, id_livro) VALUES
  ('f2000000-0000-4000-8000-000000000501', 'f2000000-0000-4000-8000-000000000101', 'f2000000-0000-4000-8000-000000000201'),
  ('f2000000-0000-4000-8000-000000000502', 'f2000000-0000-4000-8000-000000000101', 'f2000000-0000-4000-8000-000000000202');
COMMIT;
