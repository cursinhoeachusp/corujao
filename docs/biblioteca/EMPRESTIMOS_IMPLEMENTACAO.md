# Empréstimos — implementação e validação

## Fase 4 — validação do ciclo completo (06/11/2026)

A suíte de integração valida as duas ordenações da lista, incluindo empates, nulos e datas de calendário. Confere também as duas ordens de bloqueio entre criação de reserva e devolução. Se a reserva adquirir o bloqueio primeiro e todos os exemplares estiverem emprestados, a reserva entra na fila. Se a devolução ocorrer primeiro e houver um exemplar livre além da fila, a tentativa de reserva recebe `409`. Ao final, a suíte compara a disponibilidade de cada exemplar de teste com seus empréstimos ativos e verifica que nenhum ficou com dois ativos.

Os comandos, resultados e o roteiro da coleção estão nas [evidências da fase 4](EMPRESTIMOS_TESTES.md#fase-4--validação-final-06112026).

## Fase 3 — renovação, devolução e exclusão (06/11/2026)

| Método e caminho sob `/api/biblioteca/emprestimos` | Resposta 200 |
| --- | --- |
| `POST /:id/renovar` | `{ id, renovacoes, data_limite }` |
| `POST /:id/devolver` | `{ id, data_devolucao }` |
| `DELETE /:id` | `{ message: "Emprestimo deletado e exemplar disponibilizado com sucesso" }` |

- A política confirmada soma dez dias corridos ao prazo atual, registra a devolução pela data de São Paulo e retorna `409` para renovação ou devolução de um empréstimo já devolvido. A renovação não tem restrições adicionais por atraso, fila ou penalidade.
- UUID inválido ou corpo inválido retorna `400`. Aceita-se corpo ausente ou JSON `{}`. UUID inexistente retorna `404`. Mudança de vínculo durante a espera pelos bloqueios retorna `409` e permite nova tentativa.
- A renovação exige prazo existente e representável após os dez dias, no intervalo `0001–9999`. Prazos legados inválidos e o teto de 32.767 renovações retornam `409`.
- As três ações aceitam empréstimos sem aluno ou exemplar vinculado. Sem exemplar, devolução e exclusão afetam o empréstimo e suas referências conforme as chaves estrangeiras. Um exemplar existente sem livro é bloqueado e tem sua disponibilidade recalculada normalmente.
- Cada ação usa a ordem livro → exemplar → empréstimo para os vínculos presentes e relê o registro antes de escrever. Duas renovações válidas acumulam os dois incrementos. Se a devolução ocorrer primeiro, a renovação retorna `409`. Se a exclusão ocorrer primeiro, a ação subsequente retorna `404`.
- Devolução e exclusão recalculam o status do exemplar pelos empréstimos ainda ativos na mesma transação. A exclusão mantém a mensagem do contrato, inclusive quando o exemplar continua indisponível por outro empréstimo ativo. Penalidades são preservadas pelo `ON DELETE SET NULL` e reservas permanecem no estado anterior.

A suíte real existente inclui as novas ações. Consulte as [evidências e instruções de reprodução](EMPRESTIMOS_TESTES.md).

## Fase 2 — criação transacional (04/11/2026)

Entregue `POST /api/biblioteca/emprestimos`, mantendo o GET da fase 1. As regras abaixo foram confirmadas pelo solicitante nesta execução. As ações sobre empréstimos estão descritas na fase 3.

### Entrada e resposta

Corpo estrito com `id_aluno`, `id_exemplar`, `data_inicio`, `data_limite` obrigatórios e `reserva_id` opcional. IDs são UUIDs, normalizados para minúsculas. Datas são de calendário `YYYY-MM-DD`, anos 0001–9999, incluindo validação de anos bissextos; não há conversão via `Date`. O prazo pode ser igual ao início, mas não anterior. `reserva_id` omitido é válido; `null` é inválido. Campos extras, inclusive `renovacoes` e `data_devolucao`, retornam 400 sem abrir conexão.

Exemplo **sem reserva**, usando [fixtures próprias da fase 2](emprestimos.fase2.fixtures.sql):

```json
{
  "id_aluno": "f2000000-0000-4000-8000-000000000101",
  "id_exemplar": "f2000000-0000-4000-8000-000000000301",
  "data_inicio": "2026-11-04",
  "data_limite": "2026-11-14"
}
```

Exemplo **com reserva**, para outro exemplar livre:

```json
{
  "id_aluno": "f2000000-0000-4000-8000-000000000101",
  "id_exemplar": "f2000000-0000-4000-8000-000000000302",
  "data_inicio": "2026-11-04",
  "data_limite": "2026-11-14",
  "reserva_id": "f2000000-0000-4000-8000-000000000501"
}
```

Sucesso `200`, com exatamente `id` (UUID gerado pelo banco), `id_aluno`, `id_exemplar`, `data_inicio`, `data_limite`, `data_devolucao: null`, `renovacoes: 0`. A reserva não aparece no payload. Datas de saída usam `to_char(..., 'YYYY-MM-DD')`, preservando o dia independentemente do fuso/DateStyle.

| Status | String JSON de erro |
| --- | --- |
| 400 | `Dados do empréstimo inválidos` |
| 404 | `Aluno não encontrado`, `Exemplar não encontrado`, `Livro não encontrado` ou `Reserva não encontrada` |
| 409 | `Exemplar indisponível` ou `Exemplar já possui um empréstimo ativo` |
| 409 | `Reserva não pertence ao aluno informado`, `Reserva não pertence ao livro do exemplar` ou `Reserva já concluída` |
| 409 | `Exemplar sem livro vinculado` ou `O livro do exemplar foi alterado. Tente novamente.` |
| 500 | `Erro ao criar empréstimo. Verificar logs.` |

JSON malformado e valores primitivos rejeitados pelo middleware existente retornam 400 com `corpo da requisição inválido`. Não são expostos SQL, stack trace ou credenciais ao cliente.

### Regras e atomicidade

- Exemplar precisa estar com status exato `disponivel` **e** não possuir empréstimo com `data_devolucao IS NULL`. O status textual sozinho não autoriza a criação.
- Reserva informada precisa existir, estar pendente e pertencer ao aluno e ao livro atuais do exemplar. Relações nulas também são incompatíveis. O histórico é preservado com `reservas.concluido = true`.
- Sem `reserva_id`, a fila não bloqueia a criação e nenhuma reserva é concluída implicitamente, mesmo que exista reserva pendente do mesmo aluno. Essa política foi confirmada; a contagem usada para criar reservas não autoriza nem prioriza empréstimos.
- Exemplar sem livro vinculado é rejeitado com 409: não há livro pelo qual coordenar a operação. Vínculo alterado após a descoberta exige nova tentativa, sem escrever sobre o estado antigo.
- Todas as consultas da criação usam o mesmo `client` de `executarTransacao`. Primeiro são concluídas todas as verificações; depois são inseridos o empréstimo, o status `indisponivel` e a conclusão opcional da reserva. O retorno de sucesso ocorre após o COMMIT do helper.
- Rejeições de negócio retornam resultado tipado antes de qualquer escrita (o COMMIT desse caso não persiste alterações). Falhas SQL ou escritas sem o resultado esperado lançam erro para executar ROLLBACK e liberar a conexão no `finally`.

### Bloqueios e revisão dos módulos compartilhados

1. Descobrir `id_livro` do exemplar, ainda sem bloqueio. Essa leitura serve apenas ao roteamento do bloqueio.
2. Bloquear a linha do **livro** com `FOR UPDATE`, ponto comum com `criarReserva`, `adicionarExemplares` e `excluirLivro`.
3. Bloquear o **exemplar** com `FOR UPDATE`, reler existência/vínculo/status e rejeitar vínculo alterado ou removido.
4. Proteger o **aluno** com `FOR KEY SHARE` contra remoção até o commit. Consultar empréstimo ativo após bloquear o exemplar.
5. Se fornecida, bloquear a **reserva** com `FOR UPDATE`, reler vínculos e conclusão. Só então escrever.

A fase 3 segue a mesma ordem para os bloqueios compartilhados. A exclusão de livro já bloqueia livro → exemplares; a criação de reservas bloqueia livro e só depois escreve reserva. A exclusão de exemplar bloqueia somente o exemplar e não tenta adquirir o livro depois, portanto não inverte a ordem; a checagem de empréstimo ativo, feita após esse bloqueio, continua protegida. Não foi necessário alterar esses módulos.

Não foi criado índice nem migração obrigatória. A proteção contra duas criações simultâneas ocorre pelos bloqueios cooperativos das rotas da API. Escritas externas que ignorem esses bloqueios não recebem garantia adicional de unicidade no banco atual; eventual índice único parcial exige auditoria dos dados e migração própria para bancos existentes, conforme o plano.

### Arquivos e validação

Schema, query, handler e router foram estendidos; `emprestimos.criacao.test.ts` cobre HTTP com driver simulado. A fase 2 introduziu a suíte real em `emprestimos.integration.ts`, ampliada na fase 3. Ela é executada explicitamente por `npm run test:emprestimos:integration`, separada de `npm test` e protegida contra uso de banco remoto/sem configuração.

Os testes reais verificam concorrência sobre exemplar/reserva, reserva concorrente com empréstimo, alteração/remoção durante a espera de bloqueio, rollback após INSERT e após atualização do exemplar, disponibilidade e proteção de exclusão. Reprodução e resultados: [EMPRESTIMOS_TESTES.md](EMPRESTIMOS_TESTES.md). A coleção Postman inclui os dois fluxos e os erros principais. A busca de usuários continua como dependência externa ausente.

## Fase 1 — registro da entrega original

Implementado em 04/11/2026 sobre `main` em `ddd18516115510814f68ac68c110702e38e8565b` (mesma referência do plano, obtida por clone atualizado). Branch local: `feat/biblioteca-emprestimos-fase1`. Fontes: `ENDPOINTS_NOVOS.md`, SQL local, módulos de livros/exemplares/reservas e histórico dos PRs #4 e #15 disponível no Git.

## Entrega e contrato HTTP

Na entrega original da fase 1, somente `GET /api/biblioteca/emprestimos` foi montado. A criação está descrita na fase 2 e as ações sobre empréstimos na fase 3. Não houve alteração de telas, schema do banco, autenticação ou infraestrutura.

| Consulta | Regra |
| --- | --- |
| Sem parâmetros | Mesmo resultado de `ordenarPor=inicio` |
| `?ordenarPor=inicio` | `data_inicio DESC NULLS LAST`, depois `id ASC` |
| `?ordenarPor=devolucao` | `data_devolucao DESC NULLS LAST`, depois `id ASC` |

**Ordenação confirmada pelo solicitante nesta execução:** datas mais recentes primeiro, devolução efetiva (não prazo), nulos no fim e UUID crescente como desempate. A seção específica do contrato foi esclarecida e a observação contraditória da tabela final foi corrigida.

A consulta aceita somente o campo opcional `ordenarPor`, com enum exato `inicio` ou `devolucao`. Valor vazio, desconhecido, repetido (mesmo que igual), array, objeto ou outro tipo é inválido. Campos de consulta desconhecidos, incluindo notação com colchetes, também são rejeitados. O `ORDER BY` usa um mapa interno de dois fragmentos SQL fixos após a validação.

- `200`: array de empréstimos; banco vazio retorna `[]`.
- `400`: string JSON `"Consulta de empréstimos inválida: use apenas ordenarPor=inicio ou ordenarPor=devolucao"`. Nenhuma consulta ao banco nesse caso.
- `500`: string JSON `"Erro ao buscar empréstimos. Verificar logs."`. Detalhes da falha ficam no log do servidor.

Exemplo com UUIDs das [fixtures locais](emprestimos.fixtures.sql):

```json
[
  {
    "id": "f1000000-0000-4000-8000-000000000401",
    "id_aluno": "f1000000-0000-4000-8000-000000000101",
    "id_exemplar": "f1000000-0000-4000-8000-000000000301",
    "data_inicio": "2026-11-04",
    "data_limite": "2026-11-14",
    "data_devolucao": null,
    "renovacoes": 0,
    "usuario_nome": "Aluno Teste Fase 1 A",
    "livro_titulo": "Livro Teste Fase 1 A",
    "exemplar_codigo": "fase1-livro-a-1"
  }
]
```

O exemplo acima mostra uma linha; com todas as fixtures, a resposta contém cinco. Ordem pelos sufixos dos IDs:

- Padrão/início: `401, 403, 402, 404, 405` (401 e 403 empatam na data; 405 não tem início).
- Devolução: `402, 404, 401, 403, 405` (os três últimos são nulos, ordenados por UUID).

## Dados e decisões confirmadas no código

| Tema | Comportamento e evidência |
| --- | --- |
| Identificadores | UUIDs, serializados como string. `id_aluno` e `id_exemplar` podem ser `null`, conforme FKs com `ON DELETE SET NULL`. |
| Nome do aluno | `emprestimos.id_aluno → alunos.id → alunos.id_usuario → usuarios.id → usuarios.nome`. Não existe nome em `alunos`. |
| Históricos | Todos os relacionamentos usam `LEFT JOIN`. Nome, título e código ausentes são `null`; não há substituição por string vazia. |
| Datas de saída | As três colunas são `date` e aceitam `null` no SQL atual. `to_char(..., 'YYYY-MM-DD')` produz strings ou `null` no banco, sem passar por `Date` do JavaScript ou deslocar o dia por fuso. A ordenação usa a coluna original de data. |
| Renovação | `renovacoes` é número inteiro (`smallint NOT NULL DEFAULT 0`). |
| Padrões | Router, handler, schema e query separados; Express, Zod, `pg`, SQL direto e `node:test` já existentes. A listagem é uma única consulta de leitura; não precisa de transação. |

## Rotas compartilhadas e pendências

| Rota completa | Estado observado |
| --- | --- |
| `GET /api/biblioteca/livros?fields=id,titulo` | Implementada em livros; projeção compatível com o SQL local. |
| `GET /api/biblioteca/livros/:id/exemplares?status=disponivel` | Implementada em exemplares, montada em livros. Usa UUID e retorna `id,codigo`. |
| `GET /usuarios?q=...` | Ausente, inclusive no prefixo `/api/biblioteca`. Encaminhar à equipe responsável pelo módulo de usuários antes da integração do seletor. Não foi duplicada em empréstimos. |
| `GET /api/alunos` | Existe, com contrato próprio; não equivale à busca de usuários contratada. |

A disponibilidade nas consultas compartilhadas ainda considera apenas `exemplares.status`, sem conferir empréstimo ativo. A listagem completa de livros também referencia `created_at`, enquanto o SQL local define `criado_em`; a projeção `fields=id,titulo` não usa esse campo. São limitações preexistentes para tratar nos módulos correspondentes, sem declarar a integração completa do frontend concluída.

### Encaminhamentos fora do módulo de empréstimos

| Área responsável pelo encaminhamento | Pendência |
| --- | --- |
| Usuários da biblioteca | Implementar a busca contratada antes de integrar o seletor. O teste do backend usa os UUIDs de aluno das fixtures. |
| Livros e exemplares | Fazer a consulta de disponíveis considerar empréstimos ativos quando o status armazenado estiver incoerente. Alinhar `created_at` da listagem completa ao `criado_em` do schema local. |
| Frequências, no sistema de chamada | Implementar e registrar um router válido para a rota de frequências. |

## Correção necessária à inicialização

A base importava e montava `frequenciasRoutes`, mas `frequencias.routes.ts` contém apenas funções de repositório e não exporta router. Isso causava TS2305 e `TypeError: argument handler must be a function`, impedindo a API de iniciar e os testes de livros/reservas de rodar. Foram removidos somente esse import e esse registro inválidos de `app.ts`; não foi criado um router fictício, e os arquivos de frequências foram preservados. Encaminhar a implementação do router de frequências à equipe desse módulo. Os demais middlewares e rotas foram mantidos.

A consulta à `main` remota em 06/11/2026 mostrou que o import e o registro inválidos ainda existiam. Desde a base local `ddd1851`, a `main` havia recebido apenas alterações de matrícula no módulo de alunos. A checagem de tipos e as duas suítes também passaram em uma cópia temporária com essas alterações aplicadas. [Commit consultado](https://github.com/cursinhoeachusp/corujao/commit/a9dfcc541b4204907e625652fcdeba4a00a1f999)

## Verificação

Resultados, ambiente, comandos e reprodução: [EMPRESTIMOS_TESTES.md](EMPRESTIMOS_TESTES.md). A [coleção Postman](emprestimos.postman_collection.json) cobre os cinco endpoints e o fluxo de seleção de livro e exemplar.
