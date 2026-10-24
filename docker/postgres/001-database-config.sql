\getenv atenadados_app_password DB_APP_PASSWORD

SET TIME ZONE 'America/Sao_Paulo';

CREATE ROLE atenadados_app
    LOGIN
    PASSWORD :'atenadados_app_password'
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT;

CREATE SCHEMA atenadados
    AUTHORIZATION atenadados_admin;

REVOKE ALL ON SCHEMA public FROM PUBLIC;

ALTER ROLE atenadados_admin
    SET search_path = atenadados, public;

ALTER ROLE atenadados_app
    SET search_path = atenadados, public;

GRANT USAGE ON SCHEMA atenadados
    TO atenadados_app;

GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA atenadados
TO atenadados_app;

GRANT USAGE, SELECT, UPDATE
ON ALL SEQUENCES IN SCHEMA atenadados
TO atenadados_app;

ALTER DEFAULT PRIVILEGES FOR ROLE atenadados_admin
IN SCHEMA atenadados
GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLES TO atenadados_app;

ALTER DEFAULT PRIVILEGES FOR ROLE atenadados_admin
IN SCHEMA atenadados
GRANT USAGE, SELECT, UPDATE
ON SEQUENCES TO atenadados_app;