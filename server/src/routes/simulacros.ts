import { Router } from 'express';
import { db } from '../db/database.js';
import { calcularSiguienteRevision } from '../services/fsrs.js';

const router = Router();
const CONVOCATORIA_ID = 'age-tai-1188-2026';

function calcularDirecta(aciertos: number, errores: number, divisor = 3): number {
  const raw = aciertos - errores / divisor;
  return Math.max(0, Number(raw.toFixed(4)));
}

/**
 * Transformación según punto 2.3.2 de las normas específicas:
 * - minDirecta (>= 30% de maxDirecta) equivale a 25 puntos.
 * - maxDirecta equivale a 50 puntos.
 */
function transformarNotaSobre50(
  puntuacionDirecta: number,
  maxDirecta: number,
  corteDirectoPct = 0.3
): number {
  if (maxDirecta <= 0) return 0;
  const pct = Math.min(0.99, Math.max(0.3, corteDirectoPct));
  const minDirecta = maxDirecta * pct;

  if (puntuacionDirecta >= minDirecta) {
    return Number((25 + 25 * ((puntuacionDirecta - minDirecta) / (maxDirecta - minDirecta))).toFixed(2));
  }
  return Number((25 * (puntuacionDirecta / minDirecta)).toFixed(2));
}

function normalizarDivisor(valor: unknown): number {
  const num = Number(valor);
  return Number.isFinite(num) && num > 0 ? num : 3;
}

function normalizarCortePct(valor: unknown): number {
  const num = Number(valor);
  return Number.isFinite(num) ? Math.min(0.99, Math.max(0.3, num)) : 0.3;
}

function getStatementsFsrs() {
  return {
    getFsrs: db.prepare(`
      SELECT estabilidad, dificultad, repeticiones, fallos
      FROM progreso_fsrs
      WHERE usuario_id = ? AND pregunta_id = ?
    `),
    upsertFsrs: db.prepare(`
      INSERT INTO progreso_fsrs (
        usuario_id, pregunta_id, estabilidad, dificultad, repeticiones, fallos, proxima_revision, ultima_revision
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(usuario_id, pregunta_id) DO UPDATE SET
        estabilidad = excluded.estabilidad,
        dificultad = excluded.dificultad,
        repeticiones = excluded.repeticiones,
        fallos = excluded.fallos,
        proxima_revision = excluded.proxima_revision,
        ultima_revision = datetime('now')
    `)
  };
}

// 1. Obtener preguntas para un simulacro o repaso inteligente FSRS
// GET /api/simulacros/generar?modo=fsrs|tema|convocatoria&limit=20&temaId=1
router.get('/generar', (req, res) => {
  const modo = String(req.query.modo || 'fsrs');
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const temaId = req.query.temaId ? Number(req.query.temaId) : null;
  const usuarioId = 'local-user';

  let sql = '';
  let params: unknown[] = [];

  if (modo === 'fsrs') {
    sql = `
      SELECT p.id, p.tema_id, p.tipo, p.enunciado, p.opcion_a, p.opcion_b, p.opcion_c, p.opcion_d,
             t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre,
             COALESCE(f.fallos, 0) AS fallos_previos
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      LEFT JOIN progreso_fsrs f ON f.pregunta_id = p.id AND f.usuario_id = ?
      WHERE t.convocatoria_id = ?
        AND (f.proxima_revision IS NULL OR f.proxima_revision <= datetime('now'))
      ORDER BY (f.fallos IS NOT NULL) DESC, f.proxima_revision ASC, RANDOM()
      LIMIT ?
    `;
    params = [usuarioId, CONVOCATORIA_ID, limit];
  } else if (modo === 'tema' && temaId) {
    sql = `
      SELECT p.id, p.tema_id, p.tipo, p.enunciado, p.opcion_a, p.opcion_b, p.opcion_c, p.opcion_d,
             t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      WHERE p.tema_id = ?
      ORDER BY RANDOM()
      LIMIT ?
    `;
    params = [temaId, limit];
  } else {
    sql = `
      SELECT p.id, p.tema_id, p.tipo, p.enunciado, p.opcion_a, p.opcion_b, p.opcion_c, p.opcion_d,
             t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      WHERE t.convocatoria_id = ?
      ORDER BY RANDOM()
      LIMIT ?
    `;
    params = [CONVOCATORIA_ID, limit];
  }

  const preguntas = db.prepare(sql).all(...params);
  res.json({ modo, total: preguntas.length, preguntas });
});

// 2. Corregir simulacro rápido, aplicar penalización -1/3 y actualizar FSRS
// POST /api/simulacros/corregir
router.post('/corregir', (req, res) => {
  const { respuestas, penalizacion_divisor = 3, corte_directo_pct = 0.3 } = req.body as {
    penalizacion_divisor?: number;
    corte_directo_pct?: number;
    respuestas: { pregunta_id: number; respuesta: 'A' | 'B' | 'C' | 'D' | null }[];
  };

  if (!Array.isArray(respuestas) || respuestas.length === 0) {
    return res.status(400).json({ error: 'Debes enviar un array de respuestas' });
  }

  const divisor = normalizarDivisor(penalizacion_divisor);
  const pctAplicado = normalizarCortePct(corte_directo_pct);
  const usuarioId = 'local-user';
  let aciertos = 0;
  let errores = 0;
  let enBlanco = 0;

  const getPregunta = db.prepare(`
    SELECT p.*, a.numero_articulo, l.nombre_corto AS ley_nombre
    FROM preguntas p
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    WHERE p.id = ?
  `);

  const { getFsrs, upsertFsrs } = getStatementsFsrs();
  const detalle: Record<string, unknown>[] = [];

  db.transaction(() => {
    for (const item of respuestas) {
      const p = getPregunta.get(item.pregunta_id) as Record<string, any> | undefined;
      if (!p) continue;

      const esBlanco = !item.respuesta;
      const esCorrecta = !esBlanco && item.respuesta === p.correcta;

      if (esBlanco) enBlanco++;
      else if (esCorrecta) aciertos++;
      else errores++;

      if (!esBlanco) {
        const previo = (getFsrs.get(usuarioId, p.id) as any) || {
          estabilidad: 0,
          dificultad: 5,
          repeticiones: 0,
          fallos: 0
        };
        const nuevo = calcularSiguienteRevision(previo, esCorrecta ? 3 : 1);
        upsertFsrs.run(
          usuarioId,
          p.id,
          nuevo.estabilidad,
          nuevo.dificultad,
          nuevo.repeticiones,
          nuevo.fallos,
          nuevo.proxima_revision
        );
      }

      detalle.push({
        pregunta_id: p.id,
        enunciado: p.enunciado,
        tu_respuesta: item.respuesta,
        correcta: p.correcta,
        resultado: esBlanco ? 'BLANCO' : esCorrecta ? 'ACIERTO' : 'ERROR',
        explicacion: p.explicacion,
        referencia_boe: p.ley_nombre ? `${p.ley_nombre} - ${p.numero_articulo}` : null
      });
    }
  })();

  const total = aciertos + errores + enBlanco;
  const puntuacionDirecta = calcularDirecta(aciertos, errores, divisor);
  const notaSobre50 = transformarNotaSobre50(puntuacionDirecta, total, pctAplicado);

  res.json({
    resumen: {
      total,
      aciertos,
      errores,
      en_blanco: enBlanco,
      penalizacion_aplicada: `1/${divisor}`,
      corte_directo_pct_aplicado: Math.round(pctAplicado * 100),
      puntuacion_directa: puntuacionDirecta,
      nota_sobre_50: notaSobre50,
      aprobado_corte_25: notaSobre50 >= 25
    },
    detalle
  });
});

// 3. Generar Simulacro Oficial TAI 1188 (120 min: P1 80+5 + P2: 2 supuestos 20+5 a elegir 1)
// GET /api/simulacros/oficial-1188
router.get('/oficial-1188', (_req, res) => {
  const rawParte1 = db.prepare(`
    SELECT p.id, p.tema_id, p.tipo, p.enunciado, p.opcion_a, p.opcion_b, p.opcion_c, p.opcion_d,
           t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo
    FROM preguntas p
    JOIN temas t ON t.id = p.tema_id
    WHERE t.convocatoria_id = ? AND p.tipo = 'TEORIA'
    ORDER BY RANDOM()
    LIMIT 85
  `).all(CONVOCATORIA_ID) as Record<string, any>[];

  const supuestosRaw = db.prepare(`
    SELECT id, codigo, titulo, bloques_json, enunciado
    FROM supuestos
    WHERE convocatoria_id = ?
    ORDER BY codigo ASC
  `).all(CONVOCATORIA_ID) as Record<string, any>[];

  const stmtPregSupuesto = db.prepare(`
    SELECT p.id, p.tema_id, p.supuesto_id, p.tipo, p.enunciado, p.opcion_a, p.opcion_b, p.opcion_c, p.opcion_d,
           t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo
    FROM preguntas p
    JOIN temas t ON t.id = p.tema_id
    WHERE p.supuesto_id = ? AND p.tipo = 'SUPUESTO'
    ORDER BY p.id ASC
    LIMIT 25
  `);

  const supuestos = supuestosRaw.map((s) => {
    const rawP2 = stmtPregSupuesto.all(s.id) as Record<string, any>[];
    return {
      id: s.id,
      codigo: s.codigo,
      titulo: s.titulo,
      bloques: JSON.parse(s.bloques_json) as string[],
      enunciado: s.enunciado,
      preguntas: rawP2.map((p, idx) => ({
        ...p,
        orden: idx + 1,
        es_reserva: idx >= 20
      }))
    };
  });

  res.json({
    convocatoria: 'Cuerpo de Técnicos Auxiliares de Informática (1188) — Ingreso Libre',
    duracion_minutos: 120,
    penalizacion_divisor: 3,
    penalizacion_etiqueta: '-1/3',
    corte_directo_min_pct: 30,
    parte1: rawParte1.map((p, idx) => ({
      ...p,
      orden: idx + 1,
      es_reserva: idx >= 80
    })),
    supuestos
  });
});

// 4. Corregir Simulacro Oficial TAI 1188 (regla eliminatoria, -1/3, corte >= 30%, desempates y FSRS)
// POST /api/simulacros/corregir-oficial
router.post('/corregir-oficial', (req, res) => {
  const {
    supuesto_elegido = null,
    respuestas_parte1 = [],
    respuestas_parte2 = [],
    penalizacion_divisor = 3,
    corte_directo_pct = 0.3
  } = req.body as {
    supuesto_elegido: string | null;
    respuestas_parte1: { pregunta_id: number; respuesta: 'A' | 'B' | 'C' | 'D' | null; es_reserva?: boolean }[];
    respuestas_parte2: { pregunta_id: number; respuesta: 'A' | 'B' | 'C' | 'D' | null; es_reserva?: boolean }[];
    penalizacion_divisor?: number;
    corte_directo_pct?: number;
  };

  const divisor = normalizarDivisor(penalizacion_divisor);
  const pctAplicado = normalizarCortePct(corte_directo_pct);
  const usuarioId = 'local-user';

  const getPregunta = db.prepare(`
    SELECT p.*, s.codigo AS supuesto_codigo, a.numero_articulo, l.nombre_corto AS ley_nombre
    FROM preguntas p
    LEFT JOIN supuestos s ON s.id = p.supuesto_id
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    WHERE p.id = ?
  `);

  const supuestosValidos = new Set(
    (db.prepare('SELECT codigo FROM supuestos WHERE convocatoria_id = ?').all(CONVOCATORIA_ID) as { codigo: string }[])
      .map((r) => r.codigo)
  );

  const { getFsrs, upsertFsrs } = getStatementsFsrs();

  function evaluarParte(
    items: { pregunta_id: number; respuesta: 'A' | 'B' | 'C' | 'D' | null; es_reserva?: boolean }[],
    codigoSupuestoEsperado?: string
  ) {
    let aciertos = 0;
    let errores = 0;
    let enBlanco = 0;
    let totalTitulares = 0;
    const detalle: Record<string, unknown>[] = [];

    for (const item of items) {
      const p = getPregunta.get(item.pregunta_id) as Record<string, any> | undefined;
      if (!p) continue;
      if (codigoSupuestoEsperado && p.supuesto_codigo !== codigoSupuestoEsperado) continue;

      const esBlanco = !item.respuesta;
      const esCorrecta = !esBlanco && item.respuesta === p.correcta;

      if (!item.es_reserva) {
        totalTitulares++;
        if (esBlanco) enBlanco++;
        else if (esCorrecta) aciertos++;
        else errores++;

        if (!esBlanco) {
          const previo = (getFsrs.get(usuarioId, p.id) as any) || {
            estabilidad: 0,
            dificultad: 5,
            repeticiones: 0,
            fallos: 0
          };
          const nuevo = calcularSiguienteRevision(previo, esCorrecta ? 3 : 1);
          upsertFsrs.run(
            usuarioId,
            p.id,
            nuevo.estabilidad,
            nuevo.dificultad,
            nuevo.repeticiones,
            nuevo.fallos,
            nuevo.proxima_revision
          );
        }
      }

      detalle.push({
        pregunta_id: p.id,
        es_reserva: Boolean(item.es_reserva),
        enunciado: p.enunciado,
        tu_respuesta: item.respuesta,
        correcta: p.correcta,
        resultado: esBlanco ? 'BLANCO' : esCorrecta ? 'ACIERTO' : 'ERROR',
        explicacion: p.explicacion,
        referencia_boe: p.ley_nombre ? `${p.ley_nombre} - ${p.numero_articulo}` : null
      });
    }

    const puntuacionDirecta = calcularDirecta(aciertos, errores, divisor);
    const notaSobre50 = transformarNotaSobre50(puntuacionDirecta, totalTitulares, pctAplicado);
    const minDirecta = Number((totalTitulares * pctAplicado).toFixed(2));

    return {
      total_titulares: totalTitulares,
      aciertos,
      errores,
      en_blanco: enBlanco,
      puntuacion_directa: puntuacionDirecta,
      minimo_directo_exigido: minDirecta,
      nota_sobre_50: notaSobre50,
      supera_corte_25: notaSobre50 >= 25,
      detalle
    };
  }

  const { eval1, eval2, parte2AnuladaPorMarca } = db.transaction(() => {
    const e1 = evaluarParte(respuestas_parte1);
    let e2: ReturnType<typeof evaluarParte> | null = null;
    let anulada = false;

    if (e1.supera_corte_25) {
      if (!supuesto_elegido || !supuestosValidos.has(supuesto_elegido)) {
        anulada = true;
      } else {
        e2 = evaluarParte(respuestas_parte2, supuesto_elegido);
      }
    }

    return { eval1: e1, eval2: e2, parte2AnuladaPorMarca: anulada };
  })();

  const superaP2 = Boolean(eval2 && eval2.supera_corte_25);
  const apto = eval1.supera_corte_25 && superaP2;
  const notaFinalSobre100 =
    eval1.supera_corte_25 && eval2
      ? Number((eval1.nota_sobre_50 + eval2.nota_sobre_50).toFixed(2))
      : eval1.nota_sobre_50;

  let motivo = 'APTO en ambas partes del ejercicio único.';
  if (!eval1.supera_corte_25) {
    motivo = 'No supera Primera Parte (< 25/50). Según la convocatoria, la Segunda Parte no se evalúa.';
  } else if (parte2AnuladaPorMarca) {
    motivo = 'Segunda Parte no corregida: no se señaló un supuesto válido (o se marcaron ambos).';
  } else if (!superaP2) {
    motivo = 'Primera Parte superada, pero no supera Segunda Parte (< 25/50).';
  }

  res.json({
    apto,
    motivo,
    corte_directo_pct_aplicado: Math.round(pctAplicado * 100),
    supuesto_elegido,
    parte2_anulada_por_marca: parte2AnuladaPorMarca,
    nota_final_sobre_100: notaFinalSobre100,
    parte1: eval1,
    parte2: eval2,
    criterios_desempate: {
      puntuacion_directa_p2: eval2?.puntuacion_directa ?? 0,
      aciertos_p2: eval2?.aciertos ?? 0,
      aciertos_p1: eval1.aciertos,
      errores_p2: eval2?.errores ?? 0,
      errores_p1: eval1.errores
    }
  });
});

export default router;
