import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb } from './db/database.js';
import convocatoriasRouter from './routes/convocatorias.js';
import boeRouter from './routes/boe.js';
import simulacrosRouter from './routes/simulacros.js';
import apuntesRouter from './routes/apuntes.js';
import audioRouter from './routes/audio.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Dos niveles por encima tanto desde server/src/ como desde server/dist/
const PROJECT_ROOT = path.resolve(__dirname, '../../');

initDb();

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/convocatorias', convocatoriasRouter);
app.use('/api/boe', boeRouter);
app.use('/api/simulacros', simulacrosRouter);
app.use('/api/apuntes', apuntesRouter);
app.use('/api/audio', audioRouter);
app.use('/audio', express.static(path.join(PROJECT_ROOT, 'data', 'audio')));

// Servir frontend compilado (React/Vite) en producción — compatible con Express 4 y 5
const CLIENT_DIST = path.join(PROJECT_ROOT, 'client', 'dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/audio')) {
      return next();
    }
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`API corriendo en http://localhost:${PORT}`);
});