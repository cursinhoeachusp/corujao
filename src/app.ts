
// Importaçoes necessárias
const express = require('express');
const alunosRoutes = require('./modules/alunos/alunos.routes');


// Cria uma instância do express
const app = express();

// Middleware para o express entender json
app.use(express.json());    


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
})

app.use('/api/alunos', alunosRoutes);

