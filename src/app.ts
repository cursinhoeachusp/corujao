
import express from 'express';
const alunosRoutes = require('./modules/sistema-de-chamada/alunos/alunos.routes.js');
const justificativasRoutes = require('./modules/sistema-de-chamada/justificativas/justificativas.routes.js');
import livrosRoutes from './modules/biblioteca/livros/livros.routes.js';
import exemplaresRoutes from './modules/biblioteca/exemplares/exemplares.routes.js';

export const app = express();
app.use(express.json({ limit: '1mb' }));
app.use('/api/alunos', alunosRoutes);
app.use('/api/justificativas', justificativasRoutes);
app.use('/api/biblioteca/livros', livrosRoutes);
app.use('/api/biblioteca/exemplares', exemplaresRoutes);
app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Request error', err);
  const status = err.status ?? 500;
  res.status(status).json(status === 400 ? 'corpo da requisição inválido' : 'Erro interno. Verificar logs.');
});

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
}
