# Contrato da API

## GET /api/alunos

### Tela

![image (2).png](<./image_(2).png>)

### Descrição

Essa rota é responsável pela listagem de todos os alunos do cursinho

Não possui corpo (body). Pode receber os seguintes parâmetros na URL (query string):

- `status`: Filtra os alunos pela situação atual (ex: `GET /api/alunos?status=emAtencao`, `GET /api/alunos?status=riscoEvasao`, `GET /api/alunos?status=regular`).
- `evadidos`: Se passado como `true`, retorna a lista da aba "Evasões" (ex: `GET /api/alunos?evadidos=true`).
- `ordem`: Permite ordenar a tabela. Para a aba "Faltas na Semana", o front-end pode pedir `GET /api/alunos?ordem=faltasSemanaDesc` para exibir os alunos com mais faltas no topo.

### Response esperado

```json
[
  {
    "ra": "202601001",
    "nome": "Ana Santos",
    "frequencia": 85,
    "status": "Regular",
    "faltasConsecutivas": 0,
    "faltasNaSemana": 0,
  {
    "ra": "202601013",
    "nome": "Beatriz Silva",
    "frequencia": 73,
    "status": "Atenção",
    "faltasConsecutivas": 2,
    "faltasNaSemana": 2,
  }
]
```

### Erros

Rotas de listagem pura geralmente só falham se houver algum problema de conexão com o banco de dados.

```json
{
  "sucesso": false,
  "erro": "ERRO_INTERNO_SERVIDOR"
}
```

## POST /api/alunos

### Descrição

Rota para inserir um novo aluno no sistema. Cria o registro do aluno e a sua matrícula inicial atrelada a um turno específico. Lembrando que para alunos reentrantes iremos manter seu RA antigo, assim como é na USP

### Request esperado

```json
{
  "ra": "202602001",
  "nome": "Carlos Almeida",
  "userid": "45434656",
  "email": "carlos@gmail.com"
  "identidade": "123456789",
  "turno": "Noturno",
  "dataIngresso": "2026-08-01"
}
```

### Response (sucesso)

```json
{
  "sucesso": true
}
```

### Erros

Se faltarem dados de envio:

```json
{
  "sucesso": false,
  "erro": "DADOS_OBRIGATORIOS_AUSENTES"
}
```

Se a data de matrícula já existir para aquele aluno

```json
{
  "sucesso": false,
  "erro": "MATRICULA_REPETIDA"
}
```

## PATCH /api/alunos/:ra/turno

### **Descrição**

Rota para trocar o aluno de turno em qualquer momento do ano letivo. Isso atualiza a tabela de matrículas.

### **Request esperado**

```json
{
  "novoTurno": "Vespertino"
}
```

### **Response (Sucesso)**

```json
{
  "sucesso": true
}
```

**Erros**

Se o RA não existir:

```json
{
  "sucesso": false,
  "erro": "ALUNO_NAO_ENCONTRADO"
}
```

- Se o turno enviado não for compatível com o ENUM (`Vespertino` ou `Noturno`):

```json
{
  "sucesso": false,
  "erro": "TURNO_INVALIDO"
}
```

## PATCH /api/alunos/:ra/status-historico

### Tela

![image.png](./image.png)

![image (1).png](<./image_(1).png>)

### Descrição

Essa rota serve para atualizar o histórico de frequência de um aluno. O front-end envia para o backend o status atual do aluno e os novos status (presente, justificado, e falta) dos determinados dias — que foram escolhidos através da interface. O backend atualiza a tabela presenças para os dias pedidos — lembrando que o nosso banco de dados não salva faltas nem o status do aluno, são métricas calculadas a partir das informações em diferentes tabelas —

Essa rota será reaproveitada para reativar a matrícula de um aluno. Na pratica reativar a matricula de um aluno significa mudar a data de evasão na tabela matriculas como NULL

### Mensagens enviadas — atualizar histórico

#### Request

```json
{
  "status": "Regular",
  "mes": 5,
  "ano": 2026,
  "historico": [
    { "dia": 20, "status": "Presente" },
    { "dia": 21, "status": "Justificado" },
    { "dia": 22, "status": "Falta" }
  ]
}
```

#### Response

```json
{
  "sucesso": true
}
```

### Mensagens enviadas — reativar matricula

#### Request

```json
{
  "status": "Regular"
}
```

#### Response

```json
{
  "sucesso": true
}
```

### Erros

Se o RA enviado na URL não existir no banco:

```json
{
  "sucesso": false,
  "erro": "ALUNO_NAO_ENCONTRADO"
}
```

Se o payload vier vazio ou com um status de matrícula que não existe (ex: digitou errado):

```json
{
  "sucesso": false,
  "erro": "DADOS_ATUALIZACAO_INVALIDOS"
}
```

## POST /api/presencas

### Descrição

Rota responsável pela coleta de frequência tanto manual (nome ou RA) quanto por Qr code.

### Mensagens

#### Request

```json
{
  "ra": "202601001",
  "nome": "Ana Silva"
}
```

#### Response

```json
{
  "sucesso": true
}
```

### Erros

Se não enviar RA ou Nome:

```json
{
  "sucesso": false,
  "erro": "DADOS_OBRIGATORIOS_AUSENTES"
}
```

Se o RA for inválido:

```json
{
  "sucesso": false,
  "erro": "ALUNO_NAO_ENCONTRADO"
}
```

Se o aluno já tiver batido o ponto (evitar duplicidade no mesmo dia):

```json
{
  "sucesso": false,
  "erro": "PRESENCA_JA_REGISTRADA"
}
```

## GET /api/frequencias/:ra?view=resumida (view default dessa rota)

###

![image.png](./image%201.png)

### Descrição

Rota responsável por pegar os seguintes dados dos alunos: ra, frequência geral, numero de faltas, e o status da matrícula. A frequência é calculada da seguinte maneira: (diasGarantidos / totalDiasEsperados) — basicamente: os dias que ele de fato foi (ou justificou) dividido pelos dias que ele deveria ter ido obrigatoriamente.

### Mensagens

#### Response

```json
{
  "ra": "202601001",
  "frequencia": 85,
  "totalFaltas": 3,
  "diasGarantidos": 10,
  "totalDiasEsperados": 13,
  "totalFaltasJustificadas": 1,
  "faltasConsecutivas": 1,
  "statusMatricula": "Regular"
}
```

### Erros

Se o RA for inválido:

```json
{
  "sucesso": false,
  "erro": "ALUNO_NAO_ENCONTRADO"
}
```

## GET /api/frequencias/:ra?view=detalhada (view alternativa dessa rota)

### Descrição

Rota que pega o histórico de faltas e presenças do aluno em cada dia. Pode receber query param de mês e ano: exemplo; GET /api/frequencias/:ra?view=detalhada&mes=4&ano=2026. Para pegar todo o historico do aluno no mes e anos passados na query. Caso o front queira mais de um mês pode ser assim GET /api/frequencias/:ra?view=detalhada&mes=4&mes=5&mes=6

### Mensagens

#### Response

```json
{
  "ra": "202601001",
  "calendario": [
    { "data": "2026-05-20", "statusPresenca": "Presente" },
    { "data": "2026-05-21", "statusPresenca": "Falta" },
    { "data": "2026-05-22", "statusPresenca": "Justificado" }
  ]
}
```

### Erros

Se o RA for inválido:

```json
{
  "sucesso": false,
  "erro": "ALUNO_NAO_ENCONTRADO"
}
```

## GET /api/justificativas

### Tela

![image (2).png](<./image_(2)%201.png>)

                                                                **Descrição**

Rota para listar as justificativas. Quando chamada sem parâmetros, lista as solicitações pendentes de todos os alunos (visão da coordenação). Quando chamada com o parâmetro `ra` na query string, retorna o histórico completo de justificativas (pendentes, aprovadas e rejeitadas) de um aluno específico.

### Request esperado

Pode receber parâmetros de busca na URL (ex: `GET /api/justificativas?ra=202401013`). Não possui corpo (body).

### Response (Sucesso - Exemplo com filtro por RA)

```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "ra": "202601013",
    "nome": "Beatriz Silva",
    "turno": "Vespertino",
    "datasFalta": ["2026-05-21", "2026-05-22"],
    "motivo": "Falta de energia elétrica no bairro...",
    "statusAnalise": "pendente",
    "dataEnvio": "2026-05-23T14:30:00Z"
  },
  {
    "id": "a1b2c3d4-e29b-41d4-a716-112233445566",
    "ra": "202601013",
    "nome": "Beatriz Silva",
    "turno": "Vespertino"
    "datasFalta": ["2026-04-10"],
    "motivo": "Atestado médico (anexo entregue).",
    "statusAnalise": "aprovado",
    "dataEnvio": "2026-04-11T09:15:00Z"
  }
]
```

### Erros

Rotas de listagem pura geralmente só falham se houver algum problema de conexão com o banco de dados.

```json
{
  "sucesso": false,
  "erro": "ERRO_INTERNO_SERVIDOR"
}
```

Se o RA passado na query string não existir no banco:

```json
{
  "sucesso": false,
  "erro": "ALUNO_NAO_ENCONTRADO"
}
```
Se os parâmetros enviados na query string estiverem malformados (Status `400`, ex: `?ra=123&ra=456`):

```json
{
  "sucesso": false,
  "erro": "PARAMETROS_INVALIDOS"
}
```
## PATCH /api/justificativas/:id/status

### Tela

![image (3).png](<./image_(3).png>)

### Descrição

Rota para aprovar ou rejeitar uma justificativa

### Mensagens

#### Request

```json
{
  "statusAnalise": "aprovado"
}
```

#### Response

```json
{
  "sucesso": true
}
```

### Erros

Se o ID da justificativa não existir (alguém pode ter apagado antes):

```json
{
  "sucesso": false,
  "erro": "JUSTIFICATIVA_NAO_ENCONTRADA"
}
```

Se enviarem algo diferente de "aprovado" ou "rejeitado":

```json
{
  "sucesso": false,
  "erro": "STATUS_ANALISE_INVALIDO"
}
```

Se o ID enviado na URL não for um UUID válido (Status `400`, ex: `/api/justificativas/123/status`):

```json
{
  "sucesso": false,
  "erro": "PARAMETROS_INVALIDOS"
}
```

Se houver um erro interno de banco de dados ou servidor

```json
{
  "sucesso": false,
  "erro": "ERRO_INTERNO_SERVIDOR"
}
```

## POST /api/justificativas

### Descrição

Rota para submeter uma nova justificativa para determinada falta de um determinado aluno

### Mensagens

#### Request

```json
{
	"ra": "202601001",
	"datasFalta": ["2026-05-21", "2026-05-22"], (se quiser mandar para um dia só pode mandar só uma data)
	"motivo": "Falta de energia elétrica no bairro, impossibilitando sair de casa a tempo."
}
```

#### Response

```json
{
  "sucesso": true
}
```

### Erros

Falta de campos (RA, Data ou Motivo):

```json
{
  "sucesso": false,
  "erro": "DADOS_OBRIGATORIOS_AUSENTES"
}
```

- Aluno não encontrado:

```json
{
  "sucesso": false,
  "erro": "ALUNO_NAO_ENCONTRADO"
}
```

Justificativa repetida para o mesmo dia:

```json
{
  "sucesso": false,
  "erro": "JUSTIFICATIVA_JA_EXISTENTE"
}
```

Data de justificativa invalida, dia letivo não existe

```json
{
  "sucesso": false,
  "erro": "DIA_LETIVO_NAO_ENCONTRADO"
}
```

## GET /api/dias-letivos

                                                                 **Descrição**

Rota para listar o calendário. Permite visualizar os dias letivos para facilitar a edição pela coordenação.

### **Request esperado**

Pode receber parâmetros de busca na URL (ex: `GET /api/dias-letivos?mes=8&ano=2026`).

**Response (Sucesso)**

```json
[
  {
    "id": 1,
    "data": "2026-08-01",
    "turno": "Noturno",
    "status": "Normal"
  },
  {
    "id": 2,
    "data": "2026-08-02",
    "turno": "Noturno",
    "status": "Nivelamento"
  }
]
```

**Erros**

- Falha geral de busca:

```json
{
  "sucesso": false,
  "erro": "ERRO_INTERNO_SERVIDOR"
}
```

### PATCH /api/dias-letivos/:id/status

                                                               **Descrição**

Rota para lidar com imprevistos, alterando o status de um dia letivo específico para cancelado, ou atualizando para nivelamento.

                                                           **Request esperado**

```json
{
  "status": "Cancelado"
}
```

                                                         **Response (Sucesso)**

```json
{
  "sucesso": true
}
```

                                                                   **Erros**

Se o ID do dia letivo não existir:

```json
{
  "sucesso": false,
  "erro": "DIA_LETIVO_NAO_ENCONTRADO"
}
```

Se o status enviado não estiver no ENUM (`Normal`, `Cancelado`, `Nivelamento`):

```json
{
  "sucesso": false,
  "erro": "STATUS_DIA_INVALIDO"
}
```

## GET /api/estatisticas/dashboard

![image.png](./image%202.png)

                                                                    **Descrição**

Rota responsável por retornar os dados sumarizados para alimentar os "cards" indicadores no topo do painel administrativo. Ela processa as métricas atuais de todos os alunos ativos e retorna as contagens absolutas.

### Response (Sucesso)

```json
{
  "sucesso": true,
  "dados": {
    "totalAlunos": 120,
    "regulares": 114,
    "emAtencao": 3,
    "riscoEvasao": 3
  }
}
```

### Erros.

Falha na conexão ou cálculo interno:

```json
{
  "sucesso": false,
  "erro": "ERRO_INTERNO_SERVIDOR"
}
```

src/
┣ modules/
┃ ┣ alunos/
┃ ┃ ┣ alunos.routes.js <-- (GET /, POST /, PATCH /:ra/turno, PATCH /:ra/status)
┃ ┃ ┗ …
┃ ┃
┃ ┣ presencas/
┃ ┃ ┣ presencas.routes.js <-- (POST /)
┃ ┃ ┗ ...
┃ ┃
┃ ┣ frequencias/
┃ ┃ ┣ frequencias.routes.js <-- (GET /:ra resumida e detalhada)
┃ ┃ ┗ ...
┃ ┃
┃ ┣ justificativas/
┃ ┃ ┣ justificativas.routes.js <-- (GET /, POST /, PATCH /:id/status)
┃ ┃ ┗ ...
┃ ┃
┃ ┣ dias-letivos/
┃ ┃ ┣ dias-letivos.routes.js <-- (GET /, POST/, PATCH /:id/status)
┃ ┃ ┗ ...
┃ ┃
┃ ┗ estatisticas/
┃ ┣ estatisticas.routes.js <-- (GET /dashboard)
┃ ┗ ...
