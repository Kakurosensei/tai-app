import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb } from './db/database.js';
import apuntesRouter from './routes/apuntes.js';
import audioRouter from './routes/audio.js';
import boeRouter from './routes/boe.js';
import convocatoriasRouter from './routes/convocatorias.js';
import simulacrosRouter from './routes/simulacros.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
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

app.listen(PORT, () => {
  console.log(`🚀 API corriendo en http://localhost:${PORT}`);
});
