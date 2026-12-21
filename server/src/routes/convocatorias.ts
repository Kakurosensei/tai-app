import { Router } from 'express';
import { db } from '../db/database.js';

const router = Router();

// Listar todas las convocatorias
router.get('/', (_req, res) => {
  const rows = db.prepare('SELECT * FROM convocatorias ORDER BY created_at DESC').all();
  res.json(rows);
});

// Detalle de una convocatoria + sus temas
router.get('/:id', (req, res) => {
  const conv = db.prepare('SELECT * FROM convocatorias WHERE id = ?').get(req.params.id) as any;
  if (!conv) {
    return res.status(404).json({ error: 'Convocatoria no encontrada' });
  }

  const temas = db.prepare(`
    SELECT id, bloque, numero, titulo
    FROM temas
    WHERE convocatoria_id = ?
    ORDER BY bloque, numero
  `).all(req.params.id);

  res.json({
    ...conv,
    config_turnos: JSON.parse(conv.config_turnos_json),
    temas
  });
});

export default router;
