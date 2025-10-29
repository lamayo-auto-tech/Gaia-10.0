import express from 'express';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import connectDB from './db/index.cjs'; // Importa a função de conexão do MongoDB
import { User, Campanha, Log } from './db/schemas.cjs'; // Importa os modelos

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  // Conecta ao MongoDB antes de iniciar o servidor
  await connectDB();

  const app = express();
  const server = createServer(app);
  
  app.use(express.json()); // Middleware para parsear JSON no corpo das requisições

  // Rota de teste
  app.get('/api/status', (_req, res) => {
    res.json({ status: 'API Gaia 10.0 - MongoDB Backend Ativo!' });
  });

  // Exemplo de rota para criar um usuário (para teste)
  app.post('/api/users', async (req, res) => {
      try {
          const { email, password } = req.body;
          const user = new User({ email, password });
          await user.save();
          res.status(201).json({ message: 'Usuário criado com sucesso!', id: user._id });
      } catch (error) {
          res.status(500).json({ error: error.message });
      }
  });

  // Serve static files from dist/public in production (mantendo a funcionalidade original)
  const staticPath =
    process.env.NODE_ENV === 'production'
      ? path.resolve(__dirname, 'public')
      : path.resolve(__dirname, '..', 'dist', 'public');

  app.use(express.static(staticPath));

  // Handle client-side routing - serve index.html for all routes
  app.get('*', (_req, res) => {
    res.sendFile(path.join(staticPath, 'index.html'));
  });

  const port = process.env.PORT || 3000;

  server.listen(port, () => {
    console.log(`Server rodando na porta ${port}. MongoDB Conectado.`);
  });
}

startServer().catch(console.error);
