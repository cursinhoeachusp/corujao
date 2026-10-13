CREATE ROLE atenadados_app
    LOGIN
    PASSWORD 'app_dev_password'
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT;

CREATE SCHEMA atenadados
    AUTHORIZATION atenadados_admin;

REVOKE ALL ON SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA atenadados
    TO atenadados_app;

ALTER ROLE atenadados_admin
    SET search_path = atenadados, public;

ALTER ROLE atenadados_app
    SET search_path = atenadados, public;