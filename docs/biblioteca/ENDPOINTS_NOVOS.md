# Novos endpoints

[Ver os endpoints antigos](ENDPOINTS_ANTIGOS.md)


## Usuarios

### `GET /usuarios`

Uso:
- listagem padrao
- busca: `GET /usuarios?q=joao`
- filtro de atrasados: `GET /usuarios?atrasados=true`
- busca entre atrasados: `GET /usuarios?q=joao&atrasados=true`

Tabelas envolvidas:
- consultar: `alunos`
- consultar quando `atrasados=true`: `emprestimos`

Query params suportados:
- `q`
- `atrasados`

Regras:
- sem query params: retorna listagem padrao
- com `q`: busca por nome ou documento
- com `atrasados=true`: retorna apenas usuarios com emprestimos atrasados
- com `q` e `atrasados=true`: busca apenas entre usuarios com emprestimos atrasados

Resultados esperados:

Listagem padrao:
```json
[
  {
    "id": 1,
    "nome": "Joao Silva",
    "gmail": "joao@email.com",
    "telefone": "11999999999",
    "cpf": "12345678900",
    "status": "Regular",
    "endereco": {
      "cep": "01234567",
      "logradouro": "Rua A",
      "numero": "10",
      "complemento": "Casa"
    }
  }
]
```

Busca com `q`:
```json
[
  {
    "id": 1,
    "nome": "Joao Silva",
    "cpf": "12345678900"
  }
]
```

Filtro com `atrasados=true`:

Resultado esperado:
```json
[
  {
    "id": 1,
    "nome": "Joao Silva",
    "gmail": "joao@email.com",
    "telefone": "11999999999",
    "cpf": "12345678900",
    "status": "Bloqueado"
  }
]
```

### `GET /usuarios/:id/resumo`

Tabelas envolvidas:
- consultar: `alunos`
- consultar: `emprestimos`
- consultar: `exemplares`
- consultar: `livros`
- consultar: `reservas`

Resultado esperado:
```json
{
  "emprestimos": [
    {
      "titulo": "Dom Casmurro",
      "data_limite": "2026-06-30"
    }
  ],
  "reservas": [
    {
      "titulo": "Capitaes da Areia",
      "data_efetuacao": "2026-06-21"
    }
  ]
}
```

## Penalidade

### `GET /penalidade`

Tabelas envolvidas:
- consultar: `penalidades`
- consultar: `alunos`
- consultar: `emprestimos`
- consultar: `exemplares`
- consultar: `livros`

Resultado esperado:
```json
[
  {
    "id": 10,
    "id_aluno": 4,
    "id_emprestimo": 18,
    "data_penalidade": "2026-06-21",
    "tipo": "bloqueio",
    "causa": "atraso",
    "status_cumprida": false,
    "usuario_nome": "Maria",
    "titulo_livro": "Vidas Secas"
  }
]
```

### `DELETE /penalidade/:id`

Tabelas envolvidas:
- verificar: `penalidades`
- remover: `penalidades`

Resultado esperado:
```json
{
  "message": "Penalidade removida com sucesso"
}
```

### `PATCH /penalidade/:id/cumprida`

Tabelas envolvidas:
- verificar: `penalidades`
- atualizar: `penalidades`

Resultado esperado:
```json
{
  "id": 10,
  "status_cumprida": true
}
```

## Reserva

### `GET /livros?fields=id,titulo`

Regras:
- sem `fields`: retorna payload completo
- com `fields`: retorna apenas os campos solicitados
- a ordem dos campos em `fields` nao precisa alterar a ordem do JSON de resposta

Tabelas envolvidas:
- consultar: `livros`

Resultado esperado:
```json
[
  {
    "id": 1,
    "titulo": "Dom Casmurro"
  }
]
```

### `GET /livros/:id/exemplares?status=indisponivel`

Tabelas envolvidas:
- verificar: `livros`
- consultar: `exemplares`
- consultar para calcular status: `emprestimos`

Resultado esperado:
```json
[
  {
    "id": 8,
    "codigo": "9780000000001-1"
  }
]
```

### `GET /usuarios?q=...`

Tabelas envolvidas:
- consultar: `alunos`

Resultado esperado:
```json
[
  {
    "id": 1,
    "nome": "Joao Silva",
    "cpf": "12345678900"
  }
]
```

### `GET /reservas`

Tabelas envolvidas:
- consultar: `reservas`
- consultar: `alunos`
- consultar: `livros`

Resultado esperado:
```json
[
  {
    "id": 3,
    "id_aluno": 1,
    "id_livro": 4,
    "concluida": false,
    "usuario_nome": "Joao Silva",
    "livro_titulo": "Dom Casmurro"
  }
]
```

### `POST /reservas`

Tabelas envolvidas:
- verificar: `alunos`
- verificar: `livros`
- verificar: `reservas`
- verificar para regra de disponibilidade/fila: `exemplares`
- verificar para regra de disponibilidade/fila: `emprestimos`
- inserir: `reservas`

Body esperado:
```json
{
  "id_aluno": 1,
  "id_livro": 4,
  "origem": "painel"
}
```

Observacao:
- tanto painel quanto carteirinha devem obedecer ao mesmo contrato
- `origem` serve apenas para identificar de onde veio a operacao
- valores esperados para `origem`: `"painel"` ou `"carteirinha"`

Resultado esperado:
```json
{
  "id": 3,
  "id_aluno": 1,
  "id_livro": 4,
  "concluida": false,
  "message": "Reserva efetuada com sucesso!"
}
```

## Emprestimos

### `GET /livros?fields=id,titulo`

Regras:
- sem `fields`: retorna payload completo
- com `fields`: retorna apenas os campos solicitados
- a ordem dos campos em `fields` nao precisa alterar a ordem do JSON de resposta

Tabelas envolvidas:
- consultar: `livros`

Resultado esperado:
```json
[
  {
    "id": 1,
    "titulo": "Dom Casmurro"
  }
]
```

### `GET /livros/:id/exemplares?status=disponivel`

Tabelas envolvidas:
- verificar: `livros`
- consultar: `exemplares`
- consultar para calcular status: `emprestimos`

Resultado esperado:
```json
[
  {
    "id": 5,
    "codigo": "9780000000001-2"
  }
]
```

### `GET /usuarios?q=...`

Tabelas envolvidas:
- consultar: `alunos`

Resultado esperado:
```json
[
  {
    "id": 1,
    "nome": "Joao Silva",
    "cpf": "12345678900"
  }
]
```

### `GET /emprestimos?ordenarPor=<inicio/devolucao>`

Implementado na fase 1 como `GET /api/biblioteca/emprestimos`.
Sem parâmetro, usa `ordenarPor=inicio`. `inicio` ordena por `data_inicio`;
`devolucao` usa `data_devolucao` efetiva, não `data_limite`. Ambas em ordem
decrescente, com nulos no fim e desempate por UUID crescente.
Somente esse parâmetro é aceito; valores inválidos/vazios/repetidos ou campos
extras retornam `400` como string JSON. Banco vazio retorna `[]`.
IDs reais são UUIDs (os números no exemplo legado abaixo são ilustrativos).
Datas são `YYYY-MM-DD` ou `null`; vínculos removidos preservam a linha com campos
relacionados nulos. O nome vem de `usuarios`, por `alunos.id_usuario`.
Contrato atualizado e exemplo com UUIDs: [implementação](EMPRESTIMOS_IMPLEMENTACAO.md).

Tabelas envolvidas:
- consultar: `emprestimos`
- consultar: `alunos`
- consultar: `usuarios`
- consultar: `exemplares`
- consultar: `livros`

Resultado esperado:
```json
[
  {
    "id": 18,
    "id_aluno": 1,
    "id_exemplar": 5,
    "data_inicio": "2026-06-21",
    "data_limite": "2026-07-01",
    "data_devolucao": null,
    "renovacoes": 0,
    "usuario_nome": "Joao Silva",
    "livro_titulo": "Dom Casmurro",
    "exemplar_codigo": "9780000000001-2"
  }
]
```

### `POST /emprestimos`

Implementado na fase 2 como `POST /api/biblioteca/emprestimos` (sucesso 200).
IDs são UUIDs; os números do exemplo legado abaixo são ilustrativos. Corpo estrito,
datas reais `YYYY-MM-DD` obrigatórias e `data_limite >= data_inicio`.
`reserva_id` pode ser omitido, mas não pode ser `null`. Se fornecido, precisa ser
pendente e do mesmo aluno/livro; é concluído com `concluido=true`, preservando histórico.
Sem ele, não há bloqueio por fila nem conclusão implícita de reservas.
Exemplar precisa estar `disponivel` e não possuir empréstimo ativo. Inserção,
indisponibilidade e conclusão da reserva são transacionais. Entrada inválida: 400;
recurso inexistente: 404; conflito de estado/vínculo: 409; falha inesperada: 500,
sempre como string JSON. Exemplos atuais com UUIDs, mensagens e bloqueios:
[implementação](EMPRESTIMOS_IMPLEMENTACAO.md).

Tabelas envolvidas:
- verificar: `alunos`
- verificar: `exemplares`
- verificar disponibilidade: `emprestimos`
- inserir: `emprestimos`
- atualizar status/estado do exemplar: `exemplares`
- verificar e concluir/remover quando houver `reserva_id`: `reservas`

Body esperado:
```json
{
  "id_aluno": 1,
  "id_exemplar": 5,
  "data_inicio": "2026-06-21",
  "data_limite": "2026-07-01",
  "reserva_id": 3
}
```

Observacao:
- `reserva_id` e opcional
- quando enviado, o backend deve concluir/remover a reserva na mesma transacao
- `renovacoes` deve ser iniciado com `0`

Resultado esperado:
```json
{
  "id": 18,
  "id_aluno": 1,
  "id_exemplar": 5,
  "data_inicio": "2026-06-21",
  "data_limite": "2026-07-01",
  "data_devolucao": null,
  "renovacoes": 0
}
```

### Ações sobre empréstimos

As três ações recebem UUID no caminho e aceitam requisição sem corpo ou com objeto JSON vazio. Corpo com campos ou ID inválido retorna `400`. UUID válido sem empréstimo correspondente retorna `404`. Conflitos de estado retornam `409`. Os erros são strings JSON. As respostas de sucesso usam `200` e as datas usam `YYYY-MM-DD`.

### `DELETE /emprestimos/:id`

A disponibilidade é recalculada pelos empréstimos ativos do exemplar. Ao excluir um registro histórico, o exemplar continua indisponível se houver outro empréstimo ativo, mesmo com a mensagem de sucesso abaixo. Penalidades são preservadas com o vínculo ao empréstimo excluído em `null`. Reservas concluídas permanecem concluídas.

Tabelas envolvidas:
- verificar: `emprestimos`
- remover: `emprestimos`
- atualizar status/estado do exemplar: `exemplares`

Resultado esperado:
```json
{
  "message": "Emprestimo deletado e exemplar disponibilizado com sucesso"
}
```

### `POST /emprestimos/:id/renovar`

Soma dez dias corridos ao prazo atual e incrementa o contador em uma operação. Empréstimo devolvido, prazo incompatível com uma renovação ou contador no limite técnico de 32.767 retornam `409`.

Tabelas envolvidas:
- verificar: `emprestimos`
- atualizar: `emprestimos`

Resultado esperado:
```json
{
  "id": "f1000000-0000-4000-8000-000000000401",
  "renovacoes": 1,
  "data_limite": "2026-07-11"
}
```

### `POST /emprestimos/:id/devolver`

Registra a data corrente em `America/Sao_Paulo` e recalcula a disponibilidade na mesma transação. Devoluções repetidas retornam `409` e preservam a primeira data. Sem exemplar vinculado, a devolução atualiza somente o empréstimo.

Tabelas envolvidas:
- verificar: `emprestimos`
- atualizar: `emprestimos`
- atualizar status/estado do exemplar: `exemplares`

Resultado esperado:
```json
{
  "id": "f1000000-0000-4000-8000-000000000401",
  "data_devolucao": "2026-06-21"
}
```

## Livros

### `GET /livros`

Tabelas envolvidas:
- consultar: `livros`
- consultar para agregados: `exemplares`
- consultar para agregados/status: `emprestimos`

Resultado esperado:
```json
[
  {
    "id": 1,
    "isbn": "9780000000001",
    "titulo": "Dom Casmurro",
    "autor": "Machado de Assis",
    "editora": "Editora X",
    "edicao": 1,
    "categoria": "Romance",
    "total_exemplares": 3,
    "exemplares_disponiveis": 2
  }
]
```

### `GET /livros/isbn/:isbn`

Tabelas envolvidas:
- verificar: `livros`
- consultar: `livros`
- consultar: `exemplares`
- consultar para status/emprestimo atual: `emprestimos`

Resultado esperado:
```json
{
  "id": 1,
  "isbn": "9780000000001",
  "titulo": "Dom Casmurro",
  "autor": "Machado de Assis",
  "editora": "Editora X",
  "edicao": 1,
  "categoria": "Romance",
  "exemplares": [
    {
      "id": 5,
      "codigo": "9780000000001-1",
      "status_disponibilidade": true
    }
  ]
}
```

### `POST /livros`

Tabelas envolvidas:
- verificar unicidade: `livros`
- inserir: `livros`
- inserir: `exemplares`

Body esperado:
```json
{
  "isbn": "9780000000001",
  "titulo": "Dom Casmurro",
  "autor": "Machado de Assis",
  "editora": "Editora X",
  "edicao": 1,
  "categoria": "Romance",
  "quantidade_exemplares": 3
}
```

Resultado esperado:
```json
{
  "id": 1,
  "isbn": "9780000000001",
  "titulo": "Dom Casmurro",
  "autor": "Machado de Assis",
  "editora": "Editora X",
  "edicao": 1,
  "categoria": "Romance",
  "total_exemplares": 3,
  "exemplares_disponiveis": 3
}
```

### `POST /livros/import`

Tabelas envolvidas:
- verificar unicidade: `livros`
- inserir: `livros`
- inserir: `exemplares`

Body esperado:
- `multipart/form-data`
- campo `arquivo`

Resultado esperado:
```json
{
  "message": "Importacao concluida com sucesso"
}
```

### `PUT /livros/:id`

Tabelas envolvidas:
- verificar: `livros`
- atualizar: `livros`

Body esperado:
```json
{
  "isbn": "9780000000001",
  "titulo": "Dom Casmurro",
  "autor": "Machado de Assis",
  "editora": "Editora X",
  "edicao": 2,
  "categoria": "Romance"
}
```

Resultado esperado:
```json
{
  "id": 1,
  "isbn": "9780000000001",
  "titulo": "Dom Casmurro",
  "autor": "Machado de Assis",
  "editora": "Editora X",
  "edicao": 2,
  "categoria": "Romance"
}
```

### `DELETE /livros/:id`

Tabelas envolvidas:
- verificar: `livros`
- verificar bloqueios/emprestimos ativos: `exemplares`
- verificar bloqueios/emprestimos ativos: `emprestimos`
- remover: `livros`
- remover em cascata ou explicitamente: `exemplares`

Resultado esperado:
```json
{
  "message": "Livro removido com sucesso"
}
```

### `POST /livros/:id/exemplares`

Tabelas envolvidas:
- verificar: `livros`
- inserir: `exemplares`

Body esperado:
```json
{
  "quantidade": 1
}
```

Resultado esperado:
```json
{
  "message": "Exemplar adicionado com sucesso",
  "exemplares": [
    {
      "id": 9,
      "codigo": "9780000000001-4",
      "status_disponibilidade": true
    }
  ]
}
```

### `DELETE /exemplares/:id`

Tabelas envolvidas:
- verificar: `exemplares`
- verificar bloqueios/emprestimo ativo: `emprestimos`
- remover: `exemplares`

Resultado esperado:
```json
{
  "message": "Exemplar removido com sucesso"
}
```

## Comparacao de endpoints antigos x novos

| Contexto | Endpoint antigo | Endpoint novo | Observacao |
| --- | --- | --- | --- |
| Usuarios listagem | `GET /usuarios` | `GET /usuarios` | Mantido. |
| Usuarios atrasados | `GET /usuarios/atrasados` | `GET /usuarios?atrasados=true` | Virou filtro no endpoint principal. |
| Usuarios busca | `GET /usuarios/search?q=...` | `GET /usuarios?q=...` | Busca consolidada no endpoint principal. |
| Usuario por id | `GET /usuarios/:id` | `GET /usuarios/:id` | Mantido por compatibilidade de edicao/consulta. |
| Resumo da carteirinha | `GET /usuarios/resumo/:email` | `GET /usuarios/:id/resumo` | Sai de email na rota e passa a usar id do usuario. |
| Livros listagem completa | `GET /livros` | `GET /livros` | Mantido. |
| Livros listagem leve | inexistente | `GET /livros?fields=id,titulo` | Novo contrato para combos e seletores. |
| Livro detalhado | `GET /livros/isbn/:isbn` | `GET /livros/isbn/:isbn` | Mantem ISBN como identificador de consulta do livro. |
| Exemplares disponiveis por livro | `GET /livros/:isbn/exemplares-disponiveis` | `GET /livros/:id/exemplares?status=disponivel` | Mantem comportamento e normaliza o contrato. |
| Exemplares indisponiveis por livro | `GET /livros/:isbn/exemplares-indisponiveis` | `GET /livros/:id/exemplares?status=indisponivel` | Mantem comportamento e normaliza o contrato. |
| Criar livro | `POST /livros` | `POST /livros` | Mantido, com payload simplificado para o novo modelo. |
| Importar livros | `POST /livros/import` | `POST /livros/import` | Mantido. |
| Editar livro | `PUT /livros/:id` | `PUT /livros/:id` | Mantido. |
| Excluir livro | `DELETE /livros/isbn/:isbn` | `DELETE /livros/:id` | Identificacao passa de ISBN para id. |
| Adicionar exemplar | `POST /exemplares/adicionar` | `POST /livros/:id/exemplares` | Operacao fica subordinada ao livro. |
| Remover exemplar | `DELETE /exemplares/:codigo` | `DELETE /exemplares/:id` | Identificacao passa de codigo para id. |
| Autores listagem | `GET /autores` | removido da proposta | Novo modelo sugere autor direto em `livros`. |
| Criar autor | `POST /autores` | removido da proposta | Novo modelo sugere autor direto em `livros`. |
| Vincular autor ao livro | `POST /livros/autor` | removido da proposta | Novo modelo sugere autor direto em `livros`. |
| Reservas listagem | `GET /reservas` | `GET /reservas` | Mantido. |
| Criar reserva no painel | `POST /reservas` | `POST /reservas` | Mantido, mas com novo modelo por `id_livro` e `origem`. |
| Criar reserva na carteirinha | `POST /reservas/carteirinha` | `POST /reservas` | Unificado no mesmo contrato com `origem: "carteirinha"`. |
| Emprestimos listagem | `GET /emprestimos` | `GET /emprestimos?ordenarPor=inicio` | Ordenação no backend por início ou devolução; ver regra da fase 1. |
| Criar emprestimo | `POST /emprestimos` | `POST /emprestimos` | Mantido, agora com `id_exemplar` e `reserva_id` opcional. |
| Excluir emprestimo | `DELETE /emprestimos/:usuario_id/:exemplar_codigo/:data_inicio` | `DELETE /emprestimos/:id` | Sai de chave composta e passa a usar id. |
| Renovar emprestimo | `PATCH /emprestimos/:usuario_id/:exemplar_codigo/:data_inicio/renovar` | `POST /emprestimos/:id/renovar` | Sai de chave composta e passa a usar id. |
| Devolver emprestimo | `PATCH /emprestimos/:usuario_id/:exemplar_codigo/:data_inicio/devolver` | `POST /emprestimos/:id/devolver` | Sai de chave composta e passa a usar id. |
| Penalidades listagem | `GET /penalidade` | `GET /penalidade` | Mantido. |
| Criar penalidade | `POST /penalidade` | `POST /penalidade` | Mantido, agora baseado em `id_emprestimo`. |
| Excluir penalidade | `DELETE /penalidade/:usuario_id/:exemplar_codigo/:emprestimo_data_inicio/:data_aplicacao` | `DELETE /penalidade/:id` | Sai de chave composta e passa a usar id. |
| Marcar penalidade como cumprida | `PATCH /penalidade/:usuario_id/:exemplar_codigo/:emprestimo_data_inicio/:data_aplicacao/cumprida` | `PATCH /penalidade/:id/cumprida` | Sai de chave composta e passa a usar id. |
| Tipos de penalidade | `GET /penalidade/tipos` | `GET /penalidade/tipos` | Mantido. |
| Causas de penalidade | `GET /penalidade/causas` | `GET /penalidade/causas` | Mantido. |
