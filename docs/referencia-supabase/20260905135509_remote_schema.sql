


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."causas_penalidade" AS ENUM (
    'atraso',
    'dano',
    'perda'
);


ALTER TYPE "public"."causas_penalidade" OWNER TO "postgres";


CREATE TYPE "public"."dias_semana" AS ENUM (
    'seg',
    'ter',
    'qua',
    'qui',
    'sex',
    'sab',
    'dom'
);


ALTER TYPE "public"."dias_semana" OWNER TO "postgres";


CREATE TYPE "public"."status_dia_letivo" AS ENUM (
    'normal',
    'feriado',
    'cancelado',
    'nivelamento'
);


ALTER TYPE "public"."status_dia_letivo" OWNER TO "postgres";


CREATE TYPE "public"."status_exemplar" AS ENUM (
    'disponivel',
    'indisponivel'
);


ALTER TYPE "public"."status_exemplar" OWNER TO "postgres";


CREATE TYPE "public"."status_justificativa" AS ENUM (
    'aprovado',
    'reprovado',
    'pendente'
);


ALTER TYPE "public"."status_justificativa" OWNER TO "postgres";


CREATE TYPE "public"."status_presenca" AS ENUM (
    'presente',
    'falta',
    'justificado'
);


ALTER TYPE "public"."status_presenca" OWNER TO "postgres";


CREATE TYPE "public"."tipos_agenda" AS ENUM (
    'aula',
    'plantao',
    'desenvolvimento'
);


ALTER TYPE "public"."tipos_agenda" OWNER TO "postgres";


CREATE TYPE "public"."tipos_penalidade" AS ENUM (
    'suspensao',
    'multa'
);


ALTER TYPE "public"."tipos_penalidade" OWNER TO "postgres";


CREATE TYPE "public"."tipos_perfil" AS ENUM (
    'aluno',
    'professor',
    'administrador',
    'visitante'
);


ALTER TYPE "public"."tipos_perfil" OWNER TO "postgres";


CREATE TYPE "public"."turnos" AS ENUM (
    'matutino',
    'vespertino',
    'noturno'
);


ALTER TYPE "public"."turnos" OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."agendas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "turno" "public"."turnos",
    "dia_semana" "public"."dias_semana",
    "data" "date",
    "horario_inicio" time without time zone,
    "horario_fim" time without time zone,
    "disciplina" "text",
    "tipo" "public"."tipos_agenda"
);


ALTER TABLE "public"."agendas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."alunos" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_user" "uuid",
    "identidade" "text",
    "ra" "text"
);


ALTER TABLE "public"."alunos" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."dias_letivos" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "data" "date",
    "turno" "public"."turnos",
    "status" "public"."status_dia_letivo"
);


ALTER TABLE "public"."dias_letivos" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."emprestimos" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_aluno" "uuid",
    "id_exemplar" "uuid",
    "data_inicio" "date",
    "data_limite" "date",
    "data_devolucao" "date",
    "renovacoes" smallint DEFAULT '0'::smallint
);


ALTER TABLE "public"."emprestimos" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."exemplares" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_livro" "uuid",
    "codigo" "text",
    "status" "public"."status_exemplar"
);


ALTER TABLE "public"."exemplares" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inscricoes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_user" "uuid",
    "id_agenda" "uuid"
);


ALTER TABLE "public"."inscricoes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."justificativas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_presenca" "uuid",
    "motivo" "text",
    "status" "public"."status_justificativa"
);


ALTER TABLE "public"."justificativas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."livros" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "isbn" "text",
    "titulo" "text",
    "autor" "text",
    "editora" "text",
    "edicao" "text",
    "categoria" "text"
);


ALTER TABLE "public"."livros" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."matriculas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_aluno" "uuid",
    "turno" "public"."turnos",
    "data_ingresso" "date",
    "data_conclusao" "date",
    "data_evasao" "date",
    "motivo_evasao" "text"
);


ALTER TABLE "public"."matriculas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ministracoes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_user" "uuid",
    "id_agenda" "uuid"
);


ALTER TABLE "public"."ministracoes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."penalidades" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_aluno" "uuid",
    "id_emprestimo" "uuid",
    "data_inicio" "date",
    "data_fim" "date",
    "tipo" "public"."tipos_penalidade",
    "causa" "public"."causas_penalidade"
);


ALTER TABLE "public"."penalidades" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."perfis" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_user" "uuid",
    "perfil" "public"."tipos_perfil"
);


ALTER TABLE "public"."perfis" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."presencas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_matricula" "uuid",
    "id_dia_letivo" "uuid",
    "status" "public"."status_presenca"
);


ALTER TABLE "public"."presencas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."reservas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT ("now"() AT TIME ZONE 'utc'::"text") NOT NULL,
    "id_aluno" "uuid",
    "id_livro" "uuid",
    "concluido" boolean
);


ALTER TABLE "public"."reservas" OWNER TO "postgres";


ALTER TABLE ONLY "public"."inscricoes"
    ADD CONSTRAINT "alunos_grades_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."alunos"
    ADD CONSTRAINT "alunos_id_user_key" UNIQUE ("id_user");



ALTER TABLE ONLY "public"."alunos"
    ADD CONSTRAINT "alunos_identidade_key" UNIQUE ("identidade");



ALTER TABLE ONLY "public"."alunos"
    ADD CONSTRAINT "alunos_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."alunos"
    ADD CONSTRAINT "alunos_ra_key" UNIQUE ("ra");



ALTER TABLE ONLY "public"."dias_letivos"
    ADD CONSTRAINT "aulas_data_key" UNIQUE ("data");



ALTER TABLE ONLY "public"."dias_letivos"
    ADD CONSTRAINT "aulas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."perfis"
    ADD CONSTRAINT "cargoss_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."emprestimos"
    ADD CONSTRAINT "emprestimos_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."exemplares"
    ADD CONSTRAINT "exemplares_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."agendas"
    ADD CONSTRAINT "grades_horarias_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."justificativas"
    ADD CONSTRAINT "justificativas_id_presenca_key" UNIQUE ("id_presenca");



ALTER TABLE ONLY "public"."justificativas"
    ADD CONSTRAINT "justificativas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."livros"
    ADD CONSTRAINT "livros_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."matriculas"
    ADD CONSTRAINT "matriculas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."penalidades"
    ADD CONSTRAINT "penalidades_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."presencas"
    ADD CONSTRAINT "presencas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ministracoes"
    ADD CONSTRAINT "professores_grades_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reservas"
    ADD CONSTRAINT "reservas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."alunos"
    ADD CONSTRAINT "alunos_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "auth"."users"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."perfis"
    ADD CONSTRAINT "cargoss_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "auth"."users"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."emprestimos"
    ADD CONSTRAINT "emprestimos_id_aluno_fkey" FOREIGN KEY ("id_aluno") REFERENCES "public"."alunos"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."emprestimos"
    ADD CONSTRAINT "emprestimos_id_exemplar_fkey" FOREIGN KEY ("id_exemplar") REFERENCES "public"."exemplares"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."exemplares"
    ADD CONSTRAINT "exemplares_id_livro_fkey" FOREIGN KEY ("id_livro") REFERENCES "public"."livros"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."inscricoes"
    ADD CONSTRAINT "inscritos_agendas_id_agenda_fkey" FOREIGN KEY ("id_agenda") REFERENCES "public"."agendas"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."inscricoes"
    ADD CONSTRAINT "inscritos_agendas_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "auth"."users"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ministracoes"
    ADD CONSTRAINT "instrutores_agendas_id_agenda_fkey" FOREIGN KEY ("id_agenda") REFERENCES "public"."agendas"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ministracoes"
    ADD CONSTRAINT "instrutores_agendas_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "auth"."users"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."justificativas"
    ADD CONSTRAINT "justificativas_id_presenca_fkey" FOREIGN KEY ("id_presenca") REFERENCES "public"."presencas"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."matriculas"
    ADD CONSTRAINT "matriculas_id_aluno_fkey" FOREIGN KEY ("id_aluno") REFERENCES "public"."alunos"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."penalidades"
    ADD CONSTRAINT "penalidades_id_aluno_fkey" FOREIGN KEY ("id_aluno") REFERENCES "public"."alunos"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."penalidades"
    ADD CONSTRAINT "penalidades_id_emprestimo_fkey" FOREIGN KEY ("id_emprestimo") REFERENCES "public"."emprestimos"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."presencas"
    ADD CONSTRAINT "presencas_id_dia_letivo_fkey" FOREIGN KEY ("id_dia_letivo") REFERENCES "public"."dias_letivos"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."presencas"
    ADD CONSTRAINT "presencas_id_matricula_fkey" FOREIGN KEY ("id_matricula") REFERENCES "public"."matriculas"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."reservas"
    ADD CONSTRAINT "reservas_id_aluno_fkey" FOREIGN KEY ("id_aluno") REFERENCES "public"."alunos"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE ONLY "public"."reservas"
    ADD CONSTRAINT "reservas_id_livro_fkey" FOREIGN KEY ("id_livro") REFERENCES "public"."livros"("id") ON UPDATE CASCADE ON DELETE SET NULL;



ALTER TABLE "public"."emprestimos" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."exemplares" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."livros" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."matriculas" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."penalidades" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."reservas" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";





































































































































































GRANT ALL ON TABLE "public"."agendas" TO "anon";
GRANT ALL ON TABLE "public"."agendas" TO "authenticated";
GRANT ALL ON TABLE "public"."agendas" TO "service_role";



GRANT ALL ON TABLE "public"."alunos" TO "anon";
GRANT ALL ON TABLE "public"."alunos" TO "authenticated";
GRANT ALL ON TABLE "public"."alunos" TO "service_role";



GRANT ALL ON TABLE "public"."dias_letivos" TO "anon";
GRANT ALL ON TABLE "public"."dias_letivos" TO "authenticated";
GRANT ALL ON TABLE "public"."dias_letivos" TO "service_role";



GRANT ALL ON TABLE "public"."emprestimos" TO "anon";
GRANT ALL ON TABLE "public"."emprestimos" TO "authenticated";
GRANT ALL ON TABLE "public"."emprestimos" TO "service_role";



GRANT ALL ON TABLE "public"."exemplares" TO "anon";
GRANT ALL ON TABLE "public"."exemplares" TO "authenticated";
GRANT ALL ON TABLE "public"."exemplares" TO "service_role";



GRANT ALL ON TABLE "public"."inscricoes" TO "anon";
GRANT ALL ON TABLE "public"."inscricoes" TO "authenticated";
GRANT ALL ON TABLE "public"."inscricoes" TO "service_role";



GRANT ALL ON TABLE "public"."justificativas" TO "anon";
GRANT ALL ON TABLE "public"."justificativas" TO "authenticated";
GRANT ALL ON TABLE "public"."justificativas" TO "service_role";



GRANT ALL ON TABLE "public"."livros" TO "anon";
GRANT ALL ON TABLE "public"."livros" TO "authenticated";
GRANT ALL ON TABLE "public"."livros" TO "service_role";



GRANT ALL ON TABLE "public"."matriculas" TO "anon";
GRANT ALL ON TABLE "public"."matriculas" TO "authenticated";
GRANT ALL ON TABLE "public"."matriculas" TO "service_role";



GRANT ALL ON TABLE "public"."ministracoes" TO "anon";
GRANT ALL ON TABLE "public"."ministracoes" TO "authenticated";
GRANT ALL ON TABLE "public"."ministracoes" TO "service_role";



GRANT ALL ON TABLE "public"."penalidades" TO "anon";
GRANT ALL ON TABLE "public"."penalidades" TO "authenticated";
GRANT ALL ON TABLE "public"."penalidades" TO "service_role";



GRANT ALL ON TABLE "public"."perfis" TO "anon";
GRANT ALL ON TABLE "public"."perfis" TO "authenticated";
GRANT ALL ON TABLE "public"."perfis" TO "service_role";



GRANT ALL ON TABLE "public"."presencas" TO "anon";
GRANT ALL ON TABLE "public"."presencas" TO "authenticated";
GRANT ALL ON TABLE "public"."presencas" TO "service_role";



GRANT ALL ON TABLE "public"."reservas" TO "anon";
GRANT ALL ON TABLE "public"."reservas" TO "authenticated";
GRANT ALL ON TABLE "public"."reservas" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































