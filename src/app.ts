// Carrega as variaveis do .env (em Docker elas ja vem do compose; localmente vem do arquivo).
// Precisa vir antes dos requires abaixo, porque db.ts le as variaveis ao ser importado.
require("dotenv").config({ quiet: true });

import express from "express";
import exemplaresRoutes from "./modules/biblioteca/exemplares/exemplares.routes.js";
import livrosRoutes from "./modules/biblioteca/livros/livros.routes.js";
const alunosRoutes = require("./modules/sistema-de-chamada/alunos/alunos.routes.js");
const justificativasRoutes = require("./modules/sistema-de-chamada/justificativas/justificativas.routes.js");
const diasLetivosRoutes = require("./modules/sistema-de-chamada/dias-letivos/dias-letivos.routes");
const presencasRoutes = require("./modules/sistema-de-chamada/presencas/presencas.routes");
const estatisticasRoutes = require("./modules/sistema-de-chamada/estatisticas/estatisticas.routes");
const { tratarErros } = require("./middlewares/error-handler");

// Cria uma instância do express
export const app = express();

// middleware para o express entender json
app.use(express.json({ limit: "1mb" }));

app.use("/api/alunos", alunosRoutes);
app.use("/api/justificativas", justificativasRoutes);
app.use("/api/dias-letivos", diasLetivosRoutes);
app.use("/api/presencas", presencasRoutes);
app.use("/api/estatisticas", estatisticasRoutes);
app.use("/api/biblioteca/livros", livrosRoutes);
app.use("/api/biblioteca/exemplares", exemplaresRoutes);
app.use(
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
);

// middleware central de erros, deve vir sempre depois de todas as rotas
app.use(tratarErros);

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
}
