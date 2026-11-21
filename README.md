# Corujão

Backend central do Cursinho Popular da EACH.

## Principais Funcionalidades

- **Gestão de Alunos:** Matrículas, troca de turnos e status de evasão automatizado.
- **Coleta de Frequência:** Suporte para registro de presença via QR Code da carteirinha virtual ou inserção manual (RA/Nome).
- **Justificativas em Lote:** Alunos enviam textos livres que são avaliados pelo pedagógico, com aprovações cobrindo múltiplos dias de uma vez.
- **Notificações Automatizadas:** Disparo assíncrono de e-mails para alunos (feedbacks de justificativas aprovadas/recusadas e alertas de risco de evasão) via conta institucional do cursinho.
- **Calendário Dinâmico:** Gerenciamento de dias letivos, feriados e cancelamentos de turnos (imprevistos).
- **Dashboard:** Processamento de métricas em tempo real (Frequência global, taxa de evasão e alunos em atenção).

## Passo a passo para rodar o projeto

### Pré-requisitos

- [Git](https://git-scm.com/)
- [Docker](https://www.docker.com/) com Docker Compose (recomendado: sobe a API e o banco juntos)
- [Node.js](https://nodejs.org/) 22 ou superior (só necessário para rodar a API fora do Docker)

### Passo A: Clonar o repositório

Baixe o código do GitHub para a sua máquina:

```bash
git clone https://github.com/cursinhoeachusp/corujao
```

### Passo B: Acessar a pasta do projeto

Navegue até o diretório que acabou de ser criado:

```bash
cd corujao
```

### Passo C: Configurar as variáveis de ambiente

O projeto usa um arquivo `.env` para guardar dados sensíveis (porta do servidor e credenciais do banco). Ele não vai para o Git.

Copie o arquivo de exemplo:

```bash
cp .env.example .env
```

O `.env.example` já traz valores que funcionam para desenvolvimento:

```env
PORT=3000

DB_NAME=db
DB_ADMIN_USER=atenadados_admin
DB_ADMIN_PASSWORD=admin
DB_APP_USER=atenadados_app
DB_APP_PASSWORD=app
JWT_SECRET=<gere com openssl rand -hex 32>
APP_ORIGIN=http://localhost:3000
```

`JWT_SECRET` precisa ter pelo menos 32 bytes. `APP_ORIGIN` deve ser a origem exata do frontend.

O login é `POST /api/auth/login` com `{ "email", "senha" }`. A API envia cookies HTTP-only: o token de acesso dura 15 minutos e a sessão renovável dura até 8 horas, com rotação do token de renovação. `GET /api/auth/me`, `POST /api/auth/refresh` e `POST /api/auth/logout` usam esses cookies. Em frontend hospedado em outra origem, configure `APP_ORIGIN` para essa origem e envie as chamadas com `credentials: "include"`.

> Os usuários `atenadados_admin` e `atenadados_app` são os criados pelo script `docker/postgres/001-database-config.sql`. Não troque os nomes, só as senhas, se quiser.

### Passo D: Subir a API e o banco (Docker)

Na raiz do projeto, rode:

```bash
docker compose -f compose.yaml -f compose.local.yaml up --build
```

O arquivo `compose.local.yaml` serve para expor as portas 3000 no host local, sem ela não conseguimos acessar.
A versão de produção irá rodar apenas `docker compose up --build` pois a rede dele será gerenciado pelo Caddy.

Isso sobe três serviços:

| Serviço      | O que é                | Endereço                             |
| ------------ | ---------------------- | ------------------------------------ |
| `corujao`    | API (backend)          | http://localhost:3000                |
| `atenadados` | Banco PostgreSQL 16    | acessível só pelos outros containers |
| `adminer`    | Interface web do banco | http://localhost:8080                |

Se aparecer a mensagem `Servidor rodando na porta 3000`, deu certo.

No Adminer, entre com: sistema **PostgreSQL**, servidor `atenadados`, usuário `atenadados_app`, senha do `DB_APP_PASSWORD` e banco `db`. As tabelas ficam no schema `atenadados`.

**Importante sobre o banco:** os scripts de `docker/postgres/` só rodam na **primeira vez** que o volume do banco é criado. Em uma base existente, aplique `docker/postgres/004-auth-imagem.sql` uma vez para adicionar a coluna da imagem do usuário, por exemplo: `docker compose exec -T atenadados psql -U atenadados_admin -d db -v ON_ERROR_STOP=1 < docker/postgres/004-auth-imagem.sql`. Se alterar `001-database-config.sql` ou `002-schema.sql`, ou o usuário/senha no `.env`, recrie o banco local (isso apaga os dados locais):

```bash
docker compose down -v
docker compose -f compose.yaml -f compose.local.yaml up --build
```

Depois de instalar ou atualizar dependências (`package.json`), use sempre `--build` para a imagem ser reconstruída.

### Passo E (opcional): Rodar a API fora do Docker

Útil para desenvolver com recarga automática. O banco continua rodando no Docker, mas a porta dele precisa estar acessível da sua máquina.

1. No `compose.yaml`, no serviço `atenadados`, publique a porta (somente para a sua máquina):
   ```yaml
   ports:
     - "127.0.0.1:5432:5432"
   ```
2. Suba só o banco:
   ```bash
   docker compose -f compose.yaml -f compose.local.yaml up atenadados
   ```
3. No seu `.env`, acrescente:
   ```env
   DB_HOST=localhost
   DB_PORT=5432
   ```
   e use `DB_APP_USER=atenadados_app`.
4. Em outro terminal, instale as dependências e rode a API:
   ```bash
   npm install
   npm run dev
   ```
   O `tsx` fica ativo e recarrega a API a cada arquivo salvo.

> Não suba a mudança de `ports` do passo 1 para o ambiente de produção.

### Passo F: Testar a API

Com tudo rodando, chame as rotas em `http://localhost:3000`, pelo navegador, `curl`, Postman ou Insomnia. Por exemplo:

```bash
curl http://localhost:3000/api/estatisticas/dashboard
curl "http://localhost:3000/api/dias-letivos?mes=10&ano=2026"
```

O banco começa **vazio**. Como ainda não existe rota para cadastrar dias letivos, `GET /api/dias-letivos` devolve `[]` até você inserir alguns pelo Adminer (aba "Comando SQL"):

```sql
INSERT INTO atenadados.dias_letivos (data, turno, status) VALUES
  ('2026-10-19', 'vespertino', 'normal'),
  ('2026-10-19', 'noturno',    'normal'),
  ('2026-10-20', 'vespertino', 'normal'),
  ('2026-10-20', 'noturno',    'normal'),
  ('2026-11-02', 'vespertino', 'feriado'),
  ('2026-11-02', 'noturno',    'feriado');
```

> Os demais módulos (alunos, presenças, estatísticas) ainda respondem com dados de exemplo (mock) e serão ligados ao banco aos poucos.

### Problemas comuns

| Sintoma                                                                          | Causa provável                                                                   |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `Variaveis de ambiente do banco ausentes: ...`                                   | Falta criar o `.env` (Passo C), ou rodando fora do Docker sem `DB_HOST`          |
| Erro de login no banco (`password authentication failed` ou usuário inexistente) | Volume criado com valores antigos do `.env`: recrie com `docker compose down -v` |
| `Cannot find module 'pg'` no container                                           | Imagem desatualizada: rode `docker compose up --build`                           |
| `ECONNREFUSED` ao rodar fora do Docker                                           | Porta 5432 não publicada (Passo E) ou banco parado                               |

## Tecnologias Utilizadas

- **Node.js 22** e **TypeScript**: base do backend
- **Express 5**: framework web da API
- **PostgreSQL 16** com o driver **pg**: banco de dados, com consultas em SQL puro nos `*.repository.ts`
- **dotenv**: leitura das variáveis do `.env`
- **tsx**: execução do TypeScript em desenvolvimento, com recarga automática
- **Docker e Docker Compose**: ambiente de desenvolvimento (API, banco e Adminer)
- **Adminer**: interface web para consultar o banco

## Documentação da biblioteca

- [Endpoints antigos](docs/biblioteca/ENDPOINTS_ANTIGOS.md)
- [Novos endpoints](docs/biblioteca/ENDPOINTS_NOVOS.md)
