# Corujão

Backend central do Cursinho Popular da EACH.

## Principais Funcionalidades

- **Gestão de Alunos:** matrículas, troca de turnos e status de evasão automatizado.
- **Coleta de Frequência:** suporte para registro de presença via QR Code da carteirinha virtual ou inserção manual (RA/Nome).
- **Justificativas em Lote:** alunos enviam textos livres que são avaliados pelo pedagógico, com aprovações cobrindo múltiplos dias de uma vez.
- **Notificações Automatizadas:** disparo assíncrono de e-mails para alunos (feedbacks de justificativas aprovadas/recusadas e alertas de risco de evasão) via conta institucional do cursinho.
- **Calendário Dinâmico:** gerenciamento de dias letivos, feriados e cancelamentos de turnos (imprevistos).
- **Dashboard:** processamento de métricas em tempo real (Frequência global, taxa de evasão e alunos em atenção).

## Tecnologias Utilizadas

- **Node.js 22** e **TypeScript**: base do backend
- **Express 5**: framework web da API
- **PostgreSQL 16** com o driver **pg**: banco de dados, com consultas em SQL puro nos `*.repository.ts`
- **dotenv**: leitura das variáveis do `.env`
- **tsx**: execução do TypeScript em desenvolvimento, com recarga automática
- **Docker e Docker Compose**: ambiente de desenvolvimento (API, banco e Adminer)
- **Adminer**: interface web para consultar o banco

## Como rodar o projeto

Passo a passo explicado em [how-to-run.md](how-to-run.md).

## Documentação da biblioteca

- [Endpoints antigos](docs/biblioteca/ENDPOINTS_ANTIGOS.md)
- [Novos endpoints](docs/biblioteca/ENDPOINTS_NOVOS.md)
