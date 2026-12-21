import { Router } from 'express';
import multer from 'multer';
import { db } from '../db/database.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // Máx. 5 MB por archivo
});

// 1. Listar todos los apuntes privados del usuario
router.get('/', (_req, res) => {
  const apuntes = db.prepare(`
    SELECT a.id, a.tema_id, a.titulo, a.origen_archivo, a.created_at,
           substr(a.contenido, 1, 180) AS extracto,
           t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo
    FROM apuntes_usuario a
    LEFT JOIN temas t ON t.id = a.tema_id
    WHERE a.usuario_id = 'local-user'
    ORDER BY a.created_at DESC
  `).all();

  res.json(apuntes);
});

// 2. Crear apunte (subiendo archivo .txt/.md o enviando JSON con titulo y contenido)
router.post('/', upload.single('archivo'), (req, res) => {
  const temaId = req.body.tema_id ? Number(req.body.tema_id) : null;
  let titulo = String(req.body.titulo || '').trim();
  let contenido = String(req.body.contenido || '').trim();
  let origenArchivo: string | null = null;

  if (req.file) {
    origenArchivo = req.file.originalname;
    contenido = req.file.buffer.toString('utf-8').trim();
    if (!titulo) {
      titulo = origenArchivo.replace(/\.(md|txt)$/i, '');
    }
  }

  if (!titulo || !contenido) {
    return res.status(400).json({ error: 'Debes proporcionar título y contenido (o un archivo .txt/.md).' });
  }

  const info = db.prepare(`
    INSERT INTO apuntes_usuario (usuario_id, tema_id, titulo, contenido, origen_archivo)
    VALUES ('local-user', ?, ?, ?, ?)
  `).run(temaId, titulo, contenido, origenArchivo);

  // Actualizar índice FTS5 de apuntes privados
  db.exec(`INSERT INTO apuntes_usuario_fts(apuntes_usuario_fts) VALUES('rebuild');`);

  res.status(201).json({
    id: info.lastInsertRowid,
    titulo,
    tema_id: temaId,
    origen_archivo: origenArchivo
  });
});

// 3. Buscar dentro de los apuntes propios (FTS5)
router.get('/buscar', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    return res.status(400).json({ error: 'El parámetro ?q= es obligatorio' });
  }

  const safeQuery = q.replace(/"/g, '""');
  const resultados = db.prepare(`
    SELECT a.id, a.titulo, a.tema_id,
           snippet(apuntes_usuario_fts, 1, '<mark>', '</mark>', '...', 24) AS extracto
    FROM apuntes_usuario_fts fts
    JOIN apuntes_usuario a ON a.id = fts.rowid
    WHERE apuntes_usuario_fts MATCH ? AND a.usuario_id = 'local-user'
    ORDER BY bm25(apuntes_usuario_fts)
    LIMIT 20
  `).all(`"${safeQuery}"`);

  res.json({ query: q, total: resultados.length, resultados });
});

// 4. Cruce inteligente: detecta referencias legales en el apunte y trae los artículos del BOE
router.get('/:id/cruzar-boe', (req, res) => {
  const apunte = db.prepare(`
    SELECT id, titulo, contenido FROM apuntes_usuario
    WHERE id = ? AND usuario_id = 'local-user'
  `).get(req.params.id) as { id: number; titulo: string; contenido: string } | undefined;

  if (!apunte) {
    return res.status(404).json({ error: 'Apunte no encontrado' });
  }

  // Detectar menciones tipo "art. 24", "artículo 14", "Art 41"
  const regexArticulos = /\bart(?:[íi]culo|\.)?\s*(\d+)/gi;
  const numerosDetectados = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = regexArticulos.exec(apunte.contenido)) !== null) {
    numerosDetectados.add(match[1]);
  }

  const articulosBOE: any[] = [];

  if (numerosDetectados.size > 0) {
    const stmt = db.prepare(`
      SELECT a.id, l.nombre_corto, a.numero_articulo, substr(a.contenido, 1, 300) AS extracto
      FROM leyes_articulos a
      JOIN leyes l ON l.id = a.ley_id
      WHERE a.numero_articulo = ? OR a.numero_articulo LIKE ?
      LIMIT 3
    `);

    for (const num of numerosDetectados) {
      const encontrados = stmt.all(`Artículo ${num}`, `Artículo ${num}.%`);
      articulosBOE.push(...encontrados);
    }
  }

  res.json({
    apunte_id: apunte.id,
    titulo: apunte.titulo,
    referencias_detectadas: Array.from(numerosDetectados).map((n) => `Artículo ${n}`),
    articulos_boe_relacionados: articulosBOE
  });
});

export default router;
