import { Router } from 'express';
import { db } from '../db/database.js';
import { generarCapsulaAudio } from '../services/ttsPipeline.js';

const router = Router();
const CONVOCATORIA_ID = 'age-tai-1188-2026';

// Generar cápsula de audio con los fallos recientes de FSRS (o preguntas pendientes)
// POST /api/audio/capsula-fallos
router.post('/capsula-fallos', async (req, res) => {
  const limit = Math.min(15, Math.max(1, Number(req.body?.limit) || 5));
  const usuarioId = 'local-user';

  const preguntas = db.prepare(`
    SELECT p.enunciado, p.opcion_a, p.opcion_b, p.opcion_c, p.opcion_d,
           p.correcta, p.explicacion,
           a.numero_articulo, l.nombre_corto AS ley_nombre,
           COALESCE(f.fallos, 0) AS fallos
    FROM preguntas p
    JOIN temas t ON t.id = p.tema_id
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    LEFT JOIN progreso_fsrs f ON f.pregunta_id = p.id AND f.usuario_id = ?
    WHERE t.convocatoria_id = ?
    ORDER BY COALESCE(f.fallos, 0) DESC, f.proxima_revision ASC
    LIMIT ?
  `).all(usuarioId, CONVOCATORIA_ID, limit) as Record<string, any>[];

  if (preguntas.length === 0) {
    return res.status(404).json({ error: 'No hay preguntas disponibles para generar la cápsula.' });
  }

  const mapaOpciones: Record<string, string> = {
    A: 'opcion_a',
    B: 'opcion_b',
    C: 'opcion_c',
    D: 'opcion_d'
  };

  const bloques = preguntas.map((p, idx) => {
    const textoCorrecta = p[mapaOpciones[p.correcta]];
    const ref = p.ley_nombre ? `Referencia oficial: ${p.ley_nombre}, ${p.numero_articulo}.` : '';
    return [
      `Pregunta ${idx + 1}. ${p.enunciado}`,
      `Respuesta correcta: ${textoCorrecta}`,
      p.explicacion ? `Clave de memoria: ${p.explicacion}` : '',
      ref
    ].filter(Boolean).join(' ');
  });

  const guion = [
    `Cápsula de repaso exprés. Cuerpo de Técnicos Auxiliares de Informática de la Administración del Estado. ${preguntas.length} puntos clave.`,
    ...bloques,
    'Fin del repaso.'
  ].join('\n\n');

  const nombreBase = `capsula_fallos_${Date.now()}`;
  const resultado = await generarCapsulaAudio(nombreBase, guion);

  res.json({
    preguntas_incluidas: preguntas.length,
    ...resultado
  });
});

export default router;
