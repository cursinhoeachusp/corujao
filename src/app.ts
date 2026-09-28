
// Importaçoes necessárias
const express = require('express');
const alunosRoutes = require('./modules/sistema-de-chamada/alunos/alunos.routes');
const justificativasRoutes = require('./modules/sistema-de-chamada/justificativas/justificativas.routes')


// Cria uma instância do express
const app = express();

// Middleware para o express entender json
app.use(express.json());    


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
})

app.use('/api/alunos', alunosRoutes);
app.use('/api/justificativas', justificativasRoutes);

