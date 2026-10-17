# Sistema de Frequência - Backend

Backend responsável pelo gerenciamento de presença, alunos, calendários letivos e justificativas do Cursinho Popular da EACH. 

## Principais Funcionalidades

* **Gestão de Alunos:** Matrículas, troca de turnos e status de evasão automatizado.
* **Coleta de Frequência:** Suporte para registro de presença via QR Code da carteirinha virtual ou inserção manual (RA/Nome).
* **Justificativas em Lote:** Alunos enviam textos livres que são avaliados pelo pedagógico, com aprovações cobrindo múltiplos dias de uma vez.
* **Notificações Automatizadas:** Disparo assíncrono de e-mails para alunos (feedbacks de justificativas aprovadas/recusadas e alertas de risco de evasão) via conta institucional do cursinho.
* **Calendário Dinâmico:** Gerenciamento de dias letivos, feriados e cancelamentos de turnos (imprevistos).
* **Dashboard:** Processamento de métricas em tempo real (Frequência global, taxa de evasão e alunos em atenção).


## Passo a passo para rodar o projeto

### Passo A: Clonar o Repositório
Baixe o código do GitHub para a sua máquina:

``` bash
git clone https://github.com/cursinhoeachusp/backend-frequencia
```

### Passo B: Acessar a pasta do projeto
Navegue até o diretório que acabou de ser criado:

``` bash
cd backend-frequencia
```

### Passo C: Baixar as dependências do projeto
O código que está no GitHub não inclui a pasta node_modules (pois ela é muito pesada). Para baixar todas as bibliotecas que o projeto usa (Express, TypeScript, etc.), rode:

``` bash
npm install
```

Esse comando lê o arquivo package.json e baixa tudo automaticamente.

### Passo D: Configurar as Variáveis de Ambiente
O nosso projeto usa um arquivo .env para esconder dados sensíveis (como a porta do servidor e futuras senhas de banco de dados).

Crie um arquivo chamado exatamente .env na raiz do projeto.

Copie o conteúdo do arquivo .env.example e cole dentro do seu .env. Se o projeto ainda não tiver um .env.example, apenas escreva:

``` bash
PORT=3000
```

### Passo E: Rodar o servidor
Com tudo instalado, levante a API em modo de desenvolvimento:

``` bash
npm run dev
```
Se aparecer a mensagem de que o servidor está rodando, sucesso! O ts-node-dev ficará ativo; qualquer código que você salvar será recarregado automaticamente no terminal.



## Tecnologias Utilizadas

- Depois preenchemos isso

## Documentação da biblioteca

- [Endpoints antigos](docs/biblioteca/ENDPOINTS_ANTIGOS.md)
- [Novos endpoints](docs/biblioteca/ENDPOINTS_NOVOS.md)
