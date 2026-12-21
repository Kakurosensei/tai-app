import { Router } from 'express';
import { db } from '../db/database.js';

const router = Router();

// Listar leyes indexadas con conteo de artículos
router.get('/leyes', (_req, res) => {
  const leyes = db.prepare(`
    SELECT l.*, COUNT(a.id) as total_articulos
    FROM leyes l
    LEFT JOIN leyes_articulos a ON a.ley_id = l.id
    GROUP BY l.id
  `).all();
  res.json(leyes);
});

// Buscador ultrarrápido FTS5 (?q=silencio&leyId=BOE-A-2015-10565)
router.get('/buscar', (req, res) => {
  const q = String(req.query.q || '').trim();
  const leyId = req.query.leyId ? String(req.query.leyId) : null;

  if (!q) {
    return res.status(400).json({ error: 'El parámetro ?q= es obligatorio' });
  }

  // Escapar comillas para evitar errores de sintaxis FTS5
  const safeQuery = q.replace(/"/g, '""');

    const sql = `
    SELECT
      a.id,
      a.ley_id,
      a.boe_bloque_id,
      l.nombre_corto,
      a.numero_articulo,
      snippet(leyes_articulos_fts, 2, '<mark>', '</mark>', '...', 24) AS extracto,
      a.contenido
    FROM leyes_articulos_fts fts
    JOIN leyes_articulos a ON a.id = fts.rowid
    JOIN leyes l ON l.id = a.ley_id
    WHERE leyes_articulos_fts MATCH ?
    ${leyId ? 'AND a.ley_id = ?' : ''}
    ORDER BY bm25(leyes_articulos_fts)
    LIMIT 20
  `;

  try {
    const params = leyId ? [`"${safeQuery}"`, leyId] : [`"${safeQuery}"`];
    const filas = db.prepare(sql).all(...params) as any[];
    const resultados = filas.map((art) => ({
      ...art,
      url_boe: `https://www.boe.es/buscar/act.php?id=${art.ley_id}${art.boe_bloque_id ? `#${art.boe_bloque_id}` : ''}`
    }));
    res.json({ query: q, total: resultados.length, resultados });
  } catch (err: any) {
    res.status(400).json({ error: 'Consulta FTS5 inválida', detalle: err.message });
  }

});

export default router;
