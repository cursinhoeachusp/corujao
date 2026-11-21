// Importaçoes necessárias
import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import { tratarErros } from "./middlewares/error-handler.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { exemplaresRoutes } from "./modules/biblioteca/exemplares/exemplares.routes.js";
import { livrosRoutes } from "./modules/biblioteca/livros/livros.routes.js";
import { alunosRoutes } from "./modules/sistema-de-chamada/alunos/alunos.routes.js";
import { diasLetivosRoutes } from "./modules/sistema-de-chamada/dias-letivos/dias-letivos.routes.js";
import { estatisticasRoutes } from "./modules/sistema-de-chamada/estatisticas/estatisticas.routes.js";
import { justificativasRoutes } from "./modules/sistema-de-chamada/justificativas/justificativas.routes.js";
import { presencasRoutes } from "./modules/sistema-de-chamada/presencas/presencas.routes.js";
import { reservasRoutes } from './modules/biblioteca/reservas/reservas.routes.js';
import { emprestimosRoutes } from "./modules/biblioteca/emprestimos/emprestimos.routes.js";
import { penalidadeRoutes } from './modules/biblioteca/penalidade/penalidade.routes.js';

// Cria uma instância do express
export const app = express();

// middleware para o express entender json
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// rota direta apenas para verificar se o servidor está rodando
app.get("/health", (_req, res) => {
  res.status(200).send("OK");
});

app.use("/api/auth", authRoutes);
app.use("/api/alunos", alunosRoutes);
app.use("/api/justificativas", justificativasRoutes);
app.use("/api/dias-letivos", diasLetivosRoutes);
app.use("/api/presencas", presencasRoutes);
app.use("/api/estatisticas", estatisticasRoutes);
app.use("/api/biblioteca/livros", livrosRoutes);
app.use("/api/biblioteca/exemplares", exemplaresRoutes);
app.use('/api/biblioteca/reservas', reservasRoutes);
app.use('/api/biblioteca/emprestimos', emprestimosRoutes);
app.use('/api/biblioteca/penalidade', penalidadeRoutes);
/* app.use(
  (
    err: Error & { status?: number },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error("Request error", err);
    const status = err.status ?? 500;
    res
      .status(status)
      .json(
        status === 400
          ? "corpo da requisição inválido"
          : "Erro interno. Verificar logs.",
      );
  },
); */

// middleware central de erros, deve vir sempre depois de todas as rotas
app.use(tratarErros);

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
}
