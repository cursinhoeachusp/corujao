# Empréstimos — evidências e reprodução

## Fase 4 — validação final (06/11/2026)

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | Passou. |
| `npm test` | 62 testes passaram, incluindo regressões de livros, exemplares e reservas. |
| `npm run test:emprestimos:integration` | 42 testes passaram, sem falhas ou ignorados, com HTTP e PostgreSQL 16.15 e 18.6 reais. |
| Validação com a base remota | Os três comandos passaram em uma cópia temporária da entrega com as mudanças de matrícula da `main` em `a9dfcc5`, usando Node.js 22.23.4 e PostgreSQL 16.15. |
| Coleção Postman | Newman 6.2.3 executou 28 requisições e 57 asserções com sucesso contra a API local com PostgreSQL 16.15. |
| Adminer 6.3.0 | Conferência visual do estado inicial e final e das datas de um empréstimo de controle. |

A suíte real roda em Windows com Node.js 24.13.0 na cópia local. As instâncias PostgreSQL descartáveis foram inicializadas com os scripts oficiais e acessadas apenas por loopback. A suíte cobre ordenação por início e devolução, empates e vínculos nulos, disputa entre reserva e devolução nas duas ordens e as verificações finais de unicidade do ativo e de disponibilidade.

A primeira execução no Newman mostrou que seu ambiente de scripts não fornece `Intl`. A coleção passou após permitir informar explicitamente `dataDevolucaoEsperada`. A asserção continua comparando a data exata de São Paulo. O Postman Desktop solicitou confirmação de conta e a coleção foi validada pelo Newman. O Docker Desktop excedeu o tempo de inicialização. A validação usou PostgreSQL 16 portátil e Adminer local. O frontend integrado e o Compose completo ficaram sem execução registrada. A busca de usuários permanece como dependência do seletor.

### Reproduzir a coleção completa

1. Inicialize uma instância descartável com os scripts oficiais e inicie a API apontando para ela. As [instruções da suíte real](#reproduzir-os-testes-da-fase-2) mostram a inicialização em PowerShell. Para a coleção, use outro banco descartável com o mesmo schema.
2. Aplique [as fixtures de listagem](emprestimos.fixtures.sql) e [as de criação](emprestimos.fase2.fixtures.sql). Importe [a coleção](emprestimos.postman_collection.json) no Postman, configure `baseUrl` e execute na ordem original. Em executores sem `Intl`, informe `dataDevolucaoEsperada` em `YYYY-MM-DD`, usando a data de São Paulo.
3. No Adminer, compare os dados antes e depois de cada operação usando [as consultas abaixo](#reproduzir-manualmente-no-postmanadminer). Na execução final, o exemplar 301 ficou indisponível com um único empréstimo ativo após a exclusão do histórico. O 302 ficou disponível e a reserva 501 seguiu concluída, enquanto a 502 continuou pendente. Em um empréstimo de controle com o exemplar 303, o Adminer confirmou prazo `2026-11-24`, uma renovação e devolução em `2026-11-06`, com o exemplar disponível.

Alternativa local por linha de comando, a partir da raiz do repositório:

```powershell
$dataDevolucaoEsperada = node -p "new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())"
npx --yes --package=newman@6 -- newman run docs/biblioteca/emprestimos.postman_collection.json --env-var "baseUrl=http://127.0.0.1:3000" --env-var "dataDevolucaoEsperada=$dataDevolucaoEsperada"
```

## Histórico — fase 1 (04/11/2026)

Execução em **04/11/2026**, Windows, Node.js **24.13.0**, npm **11.20.0**, dependências instaladas com `npm ci --ignore-scripts --no-audit --no-fund`. Base: `ddd18516115510814f68ac68c110702e38e8565b`.

## Resultado inicial, antes das alterações

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | Falhou: TS2305 em `src/app.ts`, import de `frequenciasRoutes` inexistente. |
| `npm test` | 5 testes passaram; os arquivos de testes de livros e reservas falharam ao importar a aplicação (`TypeError: argument handler must be a function`). |

A causa e a correção mínima estão descritas em [EMPRESTIMOS_IMPLEMENTACAO.md](EMPRESTIMOS_IMPLEMENTACAO.md).

## Resultado após a implementação

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | Passou, sem erros. |
| `npm test` | **30 testes passaram**, 0 falhas, 0 ignorados; inclui regressão de exemplares, livros e reservas. |
| Listagem por HTTP com banco simulado | Passou: rota montada em `app.ts`, 200/400/500, lista vazia/preenchida, campos nulos, contrato e ausência de detalhes internos na resposta de erro. |
| Entradas inválidas | Passou: valor desconhecido, vazio, repetido (igual/diferente), colchetes, tipo inesperado, campos extras e tentativa de SQL na consulta. Nenhum acesso ao banco nos testes desses casos. |
| Ações das fases seguintes | POST, DELETE, renovar e devolver continuam sem registro; testes HTTP verificam 404. `/health` continua respondendo 200. |
| HTTP + PostgreSQL **18.6 real**, schema oficial | **36 grupos de verificações passaram**, sem mocks. Detalhes abaixo. |

O comando `npm test` descobre o arquivo novo pelo padrão existente `src/modules/**/*.test.ts`. Os subtestes que simulam `pool.query` são sequenciais e usam `t.mock.method`; o runner restaura cada mock ao encerrar o respectivo contexto.

### Verificação com PostgreSQL real

O Docker Desktop não ficou disponível nesta sessão. Foi usado o PostgreSQL 18.6 já instalado, criando uma **instância temporária própria**, em diretório temporário novo, escutando somente em `127.0.0.1:55437`. Banco exclusivo `corujao_fase1_test`, com os scripts `docker/postgres/001-database-config.sql` e `002-schema.sql`. A API usou o papel `atenadados_app`; nenhum banco existente foi acessado.

A aplicação completa foi iniciada em porta dinâmica e consultada com `fetch`, por HTTP real. Primeiro foi comprovado `[]` em banco vazio; depois foram inseridas [fixtures identificáveis](emprestimos.fixtures.sql): dois usuários/alunos, dois livros, três exemplares e cinco empréstimos. A verificação comparou valores literais esperados, e não apenas o texto do `ORDER BY`.

| Cenário real | Resultado observado |
| --- | --- |
| Sem parâmetro e `ordenarPor=inicio` | Mesma lista; sufixos dos UUIDs: `401,403,402,404,405`. |
| `ordenarPor=devolucao` | `402,404,401,403,405`, devoluções nulas no fim. |
| Empate na data inicial | 401 antes de 403, por UUID crescente. |
| Empate de devoluções nulas | 401 antes de 403 antes de 405. |
| Data inicial nula | Empréstimo 405 no fim da ordenação por início. |
| Datas exatas e bissexto | `2024-02-29`, `2024-03-01`, `2026-11-04` e demais datas mantidas como strings, sem timestamp. |
| Vínculos/datas nulos | Empréstimos 404 e 405 permanecem na lista, com `null` nos campos ausentes. |
| Serialização | Exatos 11 campos, UUIDs como string e `renovacoes` como número. |
| Fuso/estilo de data | Mesmas respostas com PostgreSQL em `America/Sao_Paulo`, `Pacific/Kiritimati` e `America/Los_Angeles`, `DateStyle=German,DMY` e Node com `TZ=Pacific/Honolulu`. |
| Remoção real de usuário | Nome passa a `null`, mas aluno/empréstimo permanecem. |
| Remoção real de livro | Título passa a `null`, mas exemplar/código/empréstimo permanecem. |
| Remoção real de aluno | `id_aluno` e nome passam a `null`; empréstimos permanecem. |
| Remoção real de exemplar | `id_exemplar`, código e título passam a `null`; empréstimo permanece. |
| Consulta inválida/repetida/vazia/com colchetes | 400 e string JSON. |
| Rotas compartilhadas | Projeção `livros?fields=id,titulo` retorna dois livros; exemplares disponíveis do primeiro livro retorna somente o exemplar 303. `GET /api/biblioteca/reservas` retorna `[]`. |

As remoções acima ocorreram somente nas fixtures da instância descartável. O servidor HTTP, o pool e a instância temporária do banco foram encerrados após a validação.

## Reproduzir os testes sem banco

Não é necessário `.env` real nem serviço PostgreSQL para os testes automatizados atuais, mas `config/db.ts` exige estas variáveis ao importar a aplicação. Em PowerShell, na raiz do repositório:

```powershell
npm ci --ignore-scripts --no-audit --no-fund
$env:DB_HOST = '127.0.0.1'
$env:DB_NAME = 'corujao_fase1_test'
$env:DB_APP_USER = 'atenadados_app'
$env:DB_APP_PASSWORD = 'somente-teste'
npm run typecheck
npm test
```

Esses valores são fictícios e servem apenas aos testes com mocks. Eles não são credenciais para um banco existente.

## Reproduzir as consultas com banco local

1. Use um banco **descartável de teste** com schema oficial, conforme o README. No Docker, use um projeto separado (`-p corujao-fase1`) para não reutilizar o volume de desenvolvimento; configure as portas locais livres. O Compose publica API/Adminer, mas não publica a porta do PostgreSQL por padrão. Não execute `down -v` em projeto compartilhado.
2. Antes das fixtures, consulte `/api/biblioteca/emprestimos`: deve retornar 200 e `[]` em banco vazio.
3. Execute `docs/biblioteca/emprestimos.fixtures.sql` pelo Adminer ou `psql`, conectado ao banco descartável. O script contém uma transação e não sobrescreve linhas existentes em caso de colisão de UUID.
4. Importe `docs/biblioteca/emprestimos.postman_collection.json` no Postman/Insomnia e ajuste `baseUrl`, por padrão `http://localhost:3000`. Execute as seis consultas: padrão, início, devolução, inválida, repetida e vazia. A coleção inclui verificações Postman do contrato e da ordenação.
5. Compare a ordem com os sufixos de UUID da tabela acima. Confira os dados diretamente pelo SQL abaixo. As fixtures devem estar intactas; após os testes de remoção, use um banco novo para repetir os mesmos exemplos.

```sql
SELECT em.id, em.id_aluno, em.id_exemplar,
       em.data_inicio, em.data_limite, em.data_devolucao, em.renovacoes,
       u.nome AS usuario_nome, l.titulo AS livro_titulo, e.codigo AS exemplar_codigo
FROM atenadados.emprestimos em
LEFT JOIN atenadados.alunos a ON a.id = em.id_aluno
LEFT JOIN atenadados.usuarios u ON u.id = a.id_usuario
LEFT JOIN atenadados.exemplares e ON e.id = em.id_exemplar
LEFT JOIN atenadados.livros l ON l.id = e.id_livro
ORDER BY em.data_inicio DESC NULLS LAST, em.id ASC;
-- Para devolução: ORDER BY em.data_devolucao DESC NULLS LAST, em.id ASC.
```

Exemplos HTTP:

```text
GET {{baseUrl}}/api/biblioteca/emprestimos
GET {{baseUrl}}/api/biblioteca/emprestimos?ordenarPor=inicio
GET {{baseUrl}}/api/biblioteca/emprestimos?ordenarPor=devolucao
GET {{baseUrl}}/api/biblioteca/emprestimos?ordenarPor=qualquer             → 400
GET {{baseUrl}}/api/biblioteca/emprestimos?ordenarPor=inicio&ordenarPor=devolucao → 400
GET {{baseUrl}}/api/biblioteca/emprestimos?ordenarPor=                     → 400
```

## Limites das evidências

- PostgreSQL 18.6 foi usado nesta execução; a imagem PostgreSQL 16 do Compose não foi executada. O SQL novo usa apenas funções e joins convencionais, mas isso não substitui uma execução no ambiente Docker do projeto.
- As consultas HTTP e SQL reais foram automatizadas; não houve inspeção gráfica de Postman/Adminer, capturas de tela ou teste de frontend. A coleção serve à reprodução manual; sua execução no aplicativo Postman não é declarada como concluída.
- Erro 500 foi verificado com falha simulada no driver. A ordenação foi comprovada em banco real separadamente.
- Criação, transações de escrita, concorrência, renovação, devolução, exclusão e suíte permanente de integração pertencem às fases 2–4. Não há `npm run test:integration` nesta fase.
- Busca de usuários ausente e limitações preexistentes de livros/disponibilidade estão registradas na documentação de implementação.

## Fase 2 — criação transacional

Executada em 04/11/2026 sobre a mesma base Git, preservando as alterações locais da fase 1. Node.js 24.13.0, npm 11.20.0, PostgreSQL 18.6. Não foram alteradas dependências nem necessário reinstalá-las. A execução inicial confirmou os 30 testes existentes e o typecheck aprovados; uma primeira execução restrita falhou apenas nas conexões HTTP locais (`EACCES`), e a repetição com acesso local autorizado passou integralmente.

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | Passou. |
| `npm test` | 61 testes passaram; 0 falhas, 0 ignorados. Inclui regressões de listagem, exemplares, livros e reservas. |
| `npm run test:emprestimos:integration` | 23 testes passaram; 0 falhas, 0 ignorados, com HTTP e PostgreSQL reais. São 22 cenários e o teste agregador. |
| POST sem reserva | 200, UUID gerado, sete campos exatos, datas de calendário, contador zero, devolução nula, exemplar indisponível. Reserva pendente preservada. |
| POST com reserva | 200; inserção, status e conclusão do histórico confirmados por outra conexão. |
| Validação | Corpo incompleto, UUIDs, tipos, datas impossíveis, ano zero, prazo anterior, campos gerenciados e `reserva_id: null` rejeitados. Sem abrir conexão nos testes do schema/handler. |
| Recursos ausentes e conflitos | 404/409 conforme contrato, sem mudanças persistidas; inclui empréstimo ativo com status disponível incorreto e reservas incompatíveis/concluídas. |
| Falha simulada | ROLLBACK e liberação da conexão em falhas de inserção, atualização do exemplar, conclusão da reserva e commit; escritas sem efeito também rejeitadas. |
| Falha SQL real | Triggers temporários de teste provocaram erro no UPDATE do exemplar ou da reserva, depois do INSERT. Outra conexão confirmou ausência do empréstimo, status original e reserva pendente. Nova tentativa após remover o trigger funcionou. |
| Duas criações do mesmo exemplar | Conexões distintas, bloqueadas simultaneamente antes da liberação; resultados 200 e 409, somente um empréstimo persistido. |
| Mesma reserva em dois exemplares | Resultados 200 e 409, uma única criação e uma conclusão de reserva. |
| Reserva concorrente com empréstimo | Ambas operações passam no cenário controlado; reserva original concluída, nova reserva pendente e exemplar indisponível. |
| Mudança durante espera de bloqueio | Troca de livro retorna 409; remoção de exemplar/livro retorna 404. Nenhum empréstimo criado usando vínculo antigo. |
| Rotas compartilhadas | Disponíveis não inclui exemplar recém-emprestado; listagem contém o novo registro. Exclusões existentes de exemplar/livro com empréstimo ativo continuam retornando 409. |
| Fusos e estilo de data | Suíte final aprovada também com Node em `Pacific/Honolulu` e conexões da API em `Pacific/Kiritimati`, `DateStyle=German,DMY`; datas retornadas continuam exatas. |
| Coleção e fixtures manuais | SQL aplicado com sucesso; 18 requests (6 da fase 1 + 12 da fase 2) e 36 verificações de resposta aprovadas por HTTP real, usando adaptador temporário para os scripts Postman. |
| Integração sem configuração | Processo sem `EMPRESTIMOS_FASE2_TEST=1` rejeitado com a mensagem esperada, sem executar a suíte. |
| Revisão final | `git diff --check` sem erros; não foram alterados `src/app.ts`, fixtures da fase 1, dependências ou módulos compartilhados nesta execução. As mudanças anteriores da fase 1 foram preservadas. |

### Ambiente real e isolamento

O Docker Desktop estava indisponível. Foi criada uma instância PostgreSQL própria em diretório temporário novo, escutando somente em `127.0.0.1:55438`, banco `corujao_fase2_test`. Inicializada pelos dois scripts oficiais de `docker/postgres/`; API conectada como `atenadados_app`. A conta de administração só prepara fixtures, observa bloqueios e cria/remove os triggers de falha; os endpoints usam o papel comum da aplicação.

A API escuta em porta dinâmica. A suíte cria UUIDs novos, limpa apenas registros associados aos seus IDs e fecha servidor/pools. A sincronização de concorrência consulta `pg_stat_activity` e `pg_blocking_pids`, sem sleeps arbitrários. Há limites de tempo nos bloqueios, requests e suíte. Não há TRUNCATE, uso de produção, alteração de volume existente ou migração. A instância temporária é encerrada ao terminar a validação.

A primeira execução da nova suíte encontrou ambiguidade de tipo UUID/texto na preparação das fixtures. As conversões foram explicitadas e a suíte completa passou após a correção.

### Reproduzir os testes da fase 2

`npm test` continua independente de PostgreSQL; use as quatro variáveis fictícias da seção de testes sem banco acima. A integração é **explícita** e não é descoberta pelo padrão `*.test.ts`. Sem configuração, o comando falha informando a ausência; isso não conta como integração aprovada.

Para integração, use uma instância **descartável própria**, com banco chamado exatamente `corujao_fase2_test`, host local e schema oficial. Exemplo em PowerShell, partindo da raiz do repositório, com PostgreSQL já instalado e porta 55438 livre. As senhas abaixo são valores fictícios exclusivos dessa nova instância:

```powershell
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
$clusterPath = Join-Path $env:TEMP ('corujao-fase2-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $clusterPath | Out-Null
$passwordPath = Join-Path $clusterPath 'admin-password.txt'
Set-Content -LiteralPath $passwordPath -Value 'fase2-local-admin' -NoNewline
& "$pgBin\initdb.exe" -D "$clusterPath\data" -U atenadados_admin -A scram-sha-256 --pwfile $passwordPath --encoding=UTF8 --locale=C
if ($LASTEXITCODE -ne 0) { throw 'Falha no initdb' }
& "$pgBin\pg_ctl.exe" -D "$clusterPath\data" -l "$clusterPath\postgres.log" -o '-h 127.0.0.1 -p 55438' -w start
if ($LASTEXITCODE -ne 0) { throw 'Falha ao iniciar instância' }
try {
  $env:PGPASSWORD = 'fase2-local-admin'
  & "$pgBin\createdb.exe" -h 127.0.0.1 -p 55438 -U atenadados_admin corujao_fase2_test
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar banco' }
  $env:DB_APP_PASSWORD = 'fase2-local-app'
  & "$pgBin\psql.exe" -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55438 -U atenadados_admin -d corujao_fase2_test -f docker/postgres/001-database-config.sql -f docker/postgres/002-schema.sql
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar schema' }
  $env:EMPRESTIMOS_FASE2_TEST = '1'
  $env:DB_HOST = '127.0.0.1'
  $env:DB_PORT = '55438'
  $env:DB_NAME = 'corujao_fase2_test'
  $env:DB_APP_USER = 'atenadados_app'
  $env:DB_TEST_ADMIN_USER = 'atenadados_admin'
  $env:DB_TEST_ADMIN_PASSWORD = 'fase2-local-admin'
  $env:PGOPTIONS = '-c statement_timeout=10000 -c lock_timeout=8000'
  npm run typecheck
  if ($LASTEXITCODE -ne 0) { throw 'Typecheck falhou' }
  npm test
  if ($LASTEXITCODE -ne 0) { throw 'Testes falharam' }
  npm run test:emprestimos:integration
  if ($LASTEXITCODE -ne 0) { throw 'Integração falhou' }
} finally {
  & "$pgBin\pg_ctl.exe" -D "$clusterPath\data" -m fast -w stop
}
```

A suíte requer `DB_TEST_ADMIN_USER/PASSWORD` para seus triggers e consulta de bloqueios. Essas variáveis são exclusivas do processo de teste e não foram adicionadas à configuração de produção. As fixtures automatizadas são próprias; não é preciso executar os scripts de fixtures manuais antes da suíte.

### Reproduzir manualmente no Postman/Adminer

1. Com uma API apontando a banco local descartável, aplique `docs/biblioteca/emprestimos.fase2.fixtures.sql` uma vez. Ele é independente das fixtures da fase 1 e aborta em colisões, sem sobrescrever dados.
2. Importe a coleção atual e configure `baseUrl`. As variáveis de IDs `fase2*` já correspondem a esse SQL.
3. Execute a pasta **Fase 2 — criação** na ordem. Ela cobre reserva de outro livro (409), criação sem reserva (200), repetição (409), criação com reserva (200), reserva já concluída (409), ausência de reserva (404), data impossível (400) e exemplares disponíveis após commit.
4. O exemplar 301 deve estar indisponível, com um empréstimo e sem conclusão implícita da reserva. Depois de emprestar o 302 com a reserva 501, ela deve estar concluída. O 303 continua disponível e a reserva incompatível 502 permanece pendente. Inspecione as tabelas diretamente pelo Adminer:

```sql
SELECT id_aluno, id_exemplar, data_inicio, data_limite, data_devolucao, renovacoes
FROM atenadados.emprestimos
WHERE id_exemplar IN ('f2000000-0000-4000-8000-000000000301',
                      'f2000000-0000-4000-8000-000000000302',
                      'f2000000-0000-4000-8000-000000000303');
SELECT id, status FROM atenadados.exemplares
WHERE id_livro = 'f2000000-0000-4000-8000-000000000201';
SELECT id, concluido FROM atenadados.reservas
WHERE id IN ('f2000000-0000-4000-8000-000000000501',
             'f2000000-0000-4000-8000-000000000502');
```

As criações da coleção não são idempotentes: para repetir os sucessos, use banco novo/fixtures novas. Reexecutar o SQL com os mesmos UUIDs aborta por colisão.

### Limites atuais

- PostgreSQL 18.6 real foi validado; PostgreSQL 16 do Compose não foi executado nesta sessão, pois o Docker estava indisponível.
- A coleção e seus scripts de resposta foram validados por HTTP automatizado com um adaptador temporário das asserções utilizadas. Não houve execução no aplicativo Postman nem uso gráfico de Adminer ou frontend.
- Na entrega original da fase 2, a suíte real cobria a criação. A fase 3 ampliou essa suíte com renovação, devolução e exclusão.
- A busca de usuários segue ausente; `created_at` em consultas completas de livros e disponibilidade baseada apenas no status são limitações preexistentes. A criação atualiza esse status e a rota compartilhada reflete o commit. Não houve expansão de escopo nesses módulos.

## Fase 3 — renovação, devolução e exclusão (06/11/2026)

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | Passou. |
| `npm test` | 62 testes passaram, incluindo regressões e rejeição de IDs e corpos inválidos nas três ações. |
| `npm run test:emprestimos:integration` | 38 testes passaram com HTTP e PostgreSQL 18.6 reais, incluindo os cenários da fase 2 e os novos cenários de calendário, vínculos, exclusão e transações. |
| Data e renovação | Virada da meia-noite de São Paulo com relógio controlado, dia bissexto, troca de mês/ano, prazo legado inválido e teto do `smallint`. |
| Estado e disponibilidade | Devolução repetida, exclusão de ativo e de encerrado, exclusão histórica após novo empréstimo, registros legados e vínculos nulos. Reservas preservadas e penalidades desvinculadas conforme a FK. |
| Atomicidade | Erros reais provocados por triggers de teste na atualização do exemplar. Outra conexão confirmou que devolução ou exclusão, disponibilidade e vínculo da penalidade mantiveram o estado anterior. |
| Concorrência | Duas renovações preservaram os dois incrementos. Renovar/devolver foram testados nas duas ordens, além de duas devoluções, exclusão antes da renovação e alteração do vínculo durante a espera. |
| Coleção Postman | 28 requisições, 57 asserções dos scripts e 10 verificações SQL aprovadas com um adaptador local. Os aplicativos Postman e Adminer não foram usados nessa execução. |

A suíte foi executada na instância descartável em `127.0.0.1:55439` com os scripts oficiais de inicialização. O processo Node usou `Pacific/Honolulu` e as conexões PostgreSQL usaram `Pacific/Kiritimati` e `DateStyle=German,DMY`. As instruções de integração da fase 2 acima executam a mesma suíte, agora com as três ações.

Para reproduzir no Postman, aplique as fixtures da fase 2 em um banco descartável, importe a coleção, configure `baseUrl` e execute as pastas **Fase 2 — criação** e **Fase 3 — renovação, devolução e exclusão** na ordem. A fase 3 usa os IDs gravados pela pasta anterior. Para incluir a listagem original da coleção, aplique também as fixtures da fase 1.

No Adminer, use a consulta de empréstimos, exemplares e reservas da fase 2 acima. Após renovar, confira prazo `2026-11-24` e uma renovação. Após devolver, confira a data de São Paulo e o exemplar 301 disponível. Após o novo empréstimo e a exclusão do histórico, deve sobrar apenas o registro ativo para o exemplar 301, que segue indisponível. Após excluir o ativo do exemplar 302, ele fica disponível e a reserva 501 segue concluída. Repita o roteiro com fixtures novas, pois as ações alteram o estado.
