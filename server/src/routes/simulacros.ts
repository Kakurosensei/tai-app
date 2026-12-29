import { Router } from 'express';
import { db } from '../db/database.js';
import { calcularSiguienteRevision } from '../services/fsrs.js';

const router = Router();
const CONVOCATORIA_ID = 'age-tai-1188-2026';

type Letra = 'A' | 'B' | 'C' | 'D';
type RespuestaLetra = Letra | null;
type AlcanceExamen = 'completo' | 'parte1' | 'parte2';

interface ItemRespuesta {
  pregunta_id: number;
  respuesta: RespuestaLetra;
}

interface PreguntaRow {
  id: number;
  tema_id: number;
  supuesto_id: number | null;
  tipo: 'TEORIA' | 'SUPUESTO';
  enunciado: string;
  opcion_a: string;
  opcion_b: string;
  opcion_c: string;
  opcion_d: string;
  correcta: Letra;
  explicacion: string | null;
  origen: 'OFICIAL' | 'GENERADA';
  examen_oficial_id: string | null;
  numero_oficial: number | null;
  es_reserva: number;
  anulada: number;
  estado_normativo: 'VIGENTE' | 'REVISAR' | 'DEROGADA';
  bloque: string;
  tema_numero: number;
  tema_titulo: string;
  supuesto_codigo?: string | null;
  numero_articulo?: string | null;
  ley_nombre?: string | null;
}

interface EstadoFsrsRow {
  estabilidad: number;
  dificultad: number;
  repeticiones: number;
  fallos: number;
}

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

function normalizarAlcance(valor: unknown): AlcanceExamen {
  if (valor === 'parte1' || valor === 'parte2') return valor;
  return 'completo';
}

function shuffle<T>(arr: T[]): T[] {
  const copia = [...arr];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function parseBloques(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function coincideEspecialidad(bloques: string[], especialidad: string): boolean {
  if (especialidad === 'II_III') return bloques.includes('BLOQUE_III');
  if (especialidad === 'II_IV') return bloques.includes('BLOQUE_IV');
  return true;
}

function mapPreguntaApi(p: Record<string, any>, orden: number) {
  return {
    id: Number(p.id),
    tema_id: Number(p.tema_id),
    supuesto_id: p.supuesto_id != null ? Number(p.supuesto_id) : null,
    tipo: p.tipo as 'TEORIA' | 'SUPUESTO',
    enunciado: String(p.enunciado),
    opcion_a: String(p.opcion_a),
    opcion_b: String(p.opcion_b),
    opcion_c: String(p.opcion_c),
    opcion_d: String(p.opcion_d),
    bloque: String(p.bloque),
    tema_numero: Number(p.tema_numero),
    tema_titulo: String(p.tema_titulo),
    origen: (p.origen || 'GENERADA') as 'OFICIAL' | 'GENERADA',
    examen_oficial_id: p.examen_oficial_id ? String(p.examen_oficial_id) : null,
    numero_oficial: p.numero_oficial != null ? Number(p.numero_oficial) : null,
    es_reserva: Boolean(p.es_reserva),
    anulada: Boolean(p.anulada),
    estado_normativo: (p.estado_normativo || 'VIGENTE') as 'VIGENTE' | 'REVISAR' | 'DEROGADA',
    numero_articulo: p.numero_articulo ? String(p.numero_articulo) : null,
    ley_nombre: p.ley_nombre ? String(p.ley_nombre) : null,
    fallos_previos: p.fallos_previos != null ? Number(p.fallos_previos) : 0,
    orden
  };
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

function evaluarParteConReservas(
  items: ItemRespuesta[],
  getPregunta: { get: (...params: any[]) => any; run: (...params: any[]) => any },
  getFsrs: { get: (...params: any[]) => any; run: (...params: any[]) => any },
  upsertFsrs: { get: (...params: any[]) => any; run: (...params: any[]) => any },
  usuarioId: string,
  divisor: number,
  pctAplicado: number,
  codigoSupuestoEsperado?: string
) {
  const resueltos: { item: ItemRespuesta; p: PreguntaRow; idx: number }[] = [];

  items.forEach((item, idx) => {
    const p = getPregunta.get(item.pregunta_id) as PreguntaRow | undefined;
    if (!p) return;
    if (codigoSupuestoEsperado && p.supuesto_codigo !== codigoSupuestoEsperado) return;
    resueltos.push({ item, p, idx });
  });

  const ordenNum = (a: { p: PreguntaRow; idx: number }, b: { p: PreguntaRow; idx: number }) =>
    (a.p.numero_oficial ?? a.idx + 1) - (b.p.numero_oficial ?? b.idx + 1);

  const titulares = resueltos.filter((r) => !r.p.es_reserva).sort(ordenNum);
  const reservas = resueltos.filter((r) => Boolean(r.p.es_reserva)).sort(ordenNum);

  const anuladasTitulares = titulares.filter((r) => Boolean(r.p.anulada)).length;
  let reservasActivadas = 0;

  let aciertos = 0;
  let errores = 0;
  let enBlanco = 0;
  let totalEvaluadas = 0;
  const detalle: Record<string, unknown>[] = [];

  const procesarRegistro = (
    entry: { item: ItemRespuesta; p: PreguntaRow },
    estadoCorreccion: 'TITULAR' | 'RESERVA_ACTIVADA' | 'RESERVA_NO_USADA' | 'ANULADA'
  ) => {
    const { item, p } = entry;
    const esAnulada = Boolean(p.anulada);
    const esBlanco = !item.respuesta;
    const esCorrecta = !esAnulada && !esBlanco && item.respuesta === p.correcta;
    const computa = estadoCorreccion === 'TITULAR' || estadoCorreccion === 'RESERVA_ACTIVADA';

    if (computa) {
      totalEvaluadas++;
      if (esBlanco) enBlanco++;
      else if (esCorrecta) aciertos++;
      else errores++;
    }

    // Actualiza FSRS para toda pregunta válida contestada (incluye reservas practicadas)
    if (!esAnulada && !esBlanco) {
      const previo = (getFsrs.get(usuarioId, p.id) as EstadoFsrsRow | undefined) || {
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
      numero_oficial: p.numero_oficial,
      es_reserva: Boolean(p.es_reserva),
      anulada: esAnulada,
      estado_correccion: estadoCorreccion,
      origen: p.origen || 'GENERADA',
      estado_normativo: p.estado_normativo || 'VIGENTE',
      enunciado: p.enunciado,
      tu_respuesta: item.respuesta,
      correcta: esAnulada ? null : p.correcta,
      resultado: esAnulada ? 'ANULADA' : esBlanco ? 'BLANCO' : esCorrecta ? 'ACIERTO' : 'ERROR',
      explicacion: p.explicacion,
      referencia_boe: p.ley_nombre ? `${p.ley_nombre} - ${p.numero_articulo}` : null
    });
  };

  for (const t of titulares) {
    procesarRegistro(t, t.p.anulada ? 'ANULADA' : 'TITULAR');
  }

  for (const r of reservas) {
    if (r.p.anulada) {
      procesarRegistro(r, 'ANULADA');
    } else if (reservasActivadas < anuladasTitulares) {
      reservasActivadas++;
      procesarRegistro(r, 'RESERVA_ACTIVADA');
    } else {
      procesarRegistro(r, 'RESERVA_NO_USADA');
    }
  }

  const puntuacionDirecta = calcularDirecta(aciertos, errores, divisor);
  const notaSobre50 = transformarNotaSobre50(puntuacionDirecta, totalEvaluadas, pctAplicado);
  const minDirecta = Number((totalEvaluadas * pctAplicado).toFixed(2));

  return {
    total_titulares: totalEvaluadas,
    total_evaluadas: totalEvaluadas,
    anuladas_titulares: anuladasTitulares,
    reservas_activadas: reservasActivadas,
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

// ---------------------------------------------------------------------------
// 1. Repaso inteligente FSRS / por tema / aleatorio rápido
// GET /api/simulacros/generar?modo=fsrs|tema|convocatoria&limit=10&temaId=1
// ---------------------------------------------------------------------------
router.get('/generar', (req, res) => {
  const modo = String(req.query.modo || 'fsrs');
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
  const temaId = req.query.temaId ? Number(req.query.temaId) : null;
  const usuarioId = 'local-user';

  let rows: Record<string, any>[] = [];

  if (modo === 'fsrs') {
    rows = db.prepare(`
      SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre,
             COALESCE(f.fallos, 0) AS fallos_previos
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      LEFT JOIN progreso_fsrs f ON f.pregunta_id = p.id AND f.usuario_id = ?
      WHERE t.convocatoria_id = ?
        AND p.anulada = 0
        AND p.estado_normativo != 'DEROGADA'
        AND (f.proxima_revision IS NULL OR f.proxima_revision <= datetime('now'))
      ORDER BY (f.fallos IS NOT NULL) DESC, f.proxima_revision ASC, RANDOM()
      LIMIT ?
    `).all(usuarioId, CONVOCATORIA_ID, limit) as Record<string, any>[];
  } else if (modo === 'tema' && temaId) {
    rows = db.prepare(`
      SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      WHERE p.tema_id = ?
        AND p.anulada = 0
        AND p.estado_normativo != 'DEROGADA'
      ORDER BY RANDOM()
      LIMIT ?
    `).all(temaId, limit) as Record<string, any>[];
  } else {
    rows = db.prepare(`
      SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      WHERE t.convocatoria_id = ?
        AND p.anulada = 0
        AND p.estado_normativo != 'DEROGADA'
      ORDER BY RANDOM()
      LIMIT ?
    `).all(CONVOCATORIA_ID, limit) as Record<string, any>[];
  }

  const preguntas = rows.map((r, idx) => mapPreguntaApi(r, idx + 1));
  res.json({ modo, total: preguntas.length, preguntas });
});

// ---------------------------------------------------------------------------
// 2. Corregir simulacro rápido (-1/3 y FSRS)
// POST /api/simulacros/corregir
// ---------------------------------------------------------------------------
router.post('/corregir', (req, res) => {
  const { respuestas, penalizacion_divisor = 3, corte_directo_pct = 0.3 } = req.body as {
    penalizacion_divisor?: number;
    corte_directo_pct?: number;
    respuestas: ItemRespuesta[];
  };

  if (!Array.isArray(respuestas) || respuestas.length === 0) {
    return res.status(400).json({ error: 'Debes enviar un array de respuestas' });
  }

  const divisor = normalizarDivisor(penalizacion_divisor);
  const pctAplicado = normalizarCortePct(corte_directo_pct);
  const usuarioId = 'local-user';

  const getPregunta = db.prepare(`
    SELECT p.*, a.numero_articulo, l.nombre_corto AS ley_nombre
    FROM preguntas p
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    WHERE p.id = ?
  `);
  const { getFsrs, upsertFsrs } = getStatementsFsrs();

  const ev = db.transaction(() =>
    evaluarParteConReservas(respuestas, getPregunta, getFsrs, upsertFsrs, usuarioId, divisor, pctAplicado)
  )();

  res.json({
    resumen: {
      total: ev.total_evaluadas,
      aciertos: ev.aciertos,
      errores: ev.errores,
      en_blanco: ev.en_blanco,
      penalizacion_aplicada: `1/${divisor}`,
      corte_directo_pct_aplicado: Math.round(pctAplicado * 100),
      puntuacion_directa: ev.puntuacion_directa,
      nota_sobre_50: ev.nota_sobre_50,
      aprobado_corte_25: ev.supera_corte_25
    },
    detalle: ev.detalle
  });
});

// ---------------------------------------------------------------------------
// 3. MODO 1 y 3: Listar exámenes oficiales históricos
// GET /api/simulacros/examenes-oficiales
// ---------------------------------------------------------------------------
router.get('/examenes-oficiales', (_req, res) => {
  const examenes = db.prepare(`
    SELECT e.*
    FROM examenes_oficiales e
    WHERE e.convocatoria_id = ?
    ORDER BY e.anio DESC, e.tipo_prueba DESC, e.id ASC
  `).all(CONVOCATORIA_ID) as Record<string, any>[];

  const stmtTeoria = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN es_reserva = 0 THEN 1 ELSE 0 END) AS titulares,
      SUM(CASE WHEN es_reserva = 1 THEN 1 ELSE 0 END) AS reserva,
      SUM(CASE WHEN anulada = 1 THEN 1 ELSE 0 END) AS anuladas
    FROM preguntas
    WHERE examen_oficial_id = ? AND tipo = 'TEORIA'
  `);

  const stmtSupuestos = db.prepare(`
    SELECT s.id, s.codigo, s.titulo, s.bloques_json, s.estado_normativo,
           COUNT(p.id) AS total_preguntas,
           SUM(CASE WHEN p.es_reserva = 0 THEN 1 ELSE 0 END) AS total_titulares,
           SUM(CASE WHEN p.es_reserva = 1 THEN 1 ELSE 0 END) AS total_reserva,
           SUM(CASE WHEN p.anulada = 1 THEN 1 ELSE 0 END) AS total_anuladas
    FROM supuestos s
    LEFT JOIN preguntas p ON p.supuesto_id = s.id AND p.tipo = 'SUPUESTO'
    WHERE s.examen_oficial_id = ?
    GROUP BY s.id
    ORDER BY s.codigo ASC
  `);

  const resultado = examenes.map((ex) => {
    const t = stmtTeoria.get(ex.id) as Record<string, number | null>;
    const sups = (stmtSupuestos.all(ex.id) as Record<string, any>[]).map((s) => ({
      id: Number(s.id),
      codigo: String(s.codigo),
      titulo: String(s.titulo),
      bloques: parseBloques(String(s.bloques_json)),
      estado_normativo: String(s.estado_normativo || 'VIGENTE'),
      total_preguntas: Number(s.total_preguntas || 0),
      total_titulares: Number(s.total_titulares || 0),
      total_reserva: Number(s.total_reserva || 0),
      total_anuladas: Number(s.total_anuladas || 0)
    }));

    return {
      id: String(ex.id),
      anio: Number(ex.anio),
      turno: String(ex.turno),
      tipo_prueba: String(ex.tipo_prueba),
      fecha_examen: ex.fecha_examen ? String(ex.fecha_examen) : null,
      titulo: String(ex.titulo),
      plantilla_tipo: String(ex.plantilla_tipo),
      duracion_minutos: Number(ex.duracion_minutos || 120),
      penalizacion_divisor: Number(ex.penalizacion_divisor || 3),
      total_teoria: Number(t?.total || 0),
      total_teoria_titulares: Number(t?.titulares || 0),
      total_teoria_reserva: Number(t?.reserva || 0),
      total_teoria_anuladas: Number(t?.anuladas || 0),
      total_supuestos: sups.length,
      supuestos: sups
    };
  });

  res.json(resultado);
});

// ---------------------------------------------------------------------------
// 4. MODO 1: Cargar examen oficial histórico (completo o solo Parte 1)
// GET /api/simulacros/examen-oficial/:id?alcance=completo|parte1|parte2
// ---------------------------------------------------------------------------
router.get('/examen-oficial/:id', (req, res) => {
  const examenId = String(req.params.id || '');
  const alcance = normalizarAlcance(req.query.alcance);

  const examen = db
    .prepare('SELECT * FROM examenes_oficiales WHERE id = ?')
    .get(examenId) as Record<string, any> | undefined;

  if (!examen) {
    return res.status(404).json({ error: 'Examen oficial no encontrado' });
  }

  let parte1: ReturnType<typeof mapPreguntaApi>[] = [];
  if (alcance !== 'parte2') {
    const rawP1 = db.prepare(`
      SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      WHERE p.examen_oficial_id = ? AND p.tipo = 'TEORIA'
      ORDER BY p.es_reserva ASC, p.numero_oficial ASC, p.id ASC
    `).all(examenId) as Record<string, any>[];

    parte1 = rawP1.map((p, idx) => mapPreguntaApi(p, idx + 1));
  }

  let supuestos: Record<string, any>[] = [];
  if (alcance !== 'parte1') {
    const supsRaw = db.prepare(`
      SELECT id, codigo, titulo, bloques_json, enunciado, estado_normativo, origen
      FROM supuestos
      WHERE examen_oficial_id = ?
      ORDER BY codigo ASC
    `).all(examenId) as Record<string, any>[];

    const stmtPregSup = db.prepare(`
      SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
             a.numero_articulo, l.nombre_corto AS ley_nombre
      FROM preguntas p
      JOIN temas t ON t.id = p.tema_id
      LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
      LEFT JOIN leyes l ON l.id = a.ley_id
      WHERE p.supuesto_id = ? AND p.tipo = 'SUPUESTO'
      ORDER BY p.es_reserva ASC, p.numero_oficial ASC, p.id ASC
    `);

    supuestos = supsRaw.map((s) => ({
      id: Number(s.id),
      codigo: String(s.codigo),
      titulo: String(s.titulo),
      bloques: parseBloques(String(s.bloques_json)),
      enunciado: String(s.enunciado),
      estado_normativo: String(s.estado_normativo || 'VIGENTE'),
      origen: String(s.origen || 'OFICIAL'),
      examen_titulo: String(examen.titulo),
      preguntas: (stmtPregSup.all(s.id) as Record<string, any>[]).map((p, idx) =>
        mapPreguntaApi(p, idx + 1)
      )
    }));
  }

  const duracion =
    alcance === 'completo'
      ? Number(examen.duracion_minutos || 120)
      : alcance === 'parte1'
        ? 90
        : 45;

  res.json({
    modo_examen: alcance === 'parte1' ? 'OFICIAL_PARTE1' : alcance === 'parte2' ? 'OFICIAL_PARTE2' : 'OFICIAL_COMPLETO',
    alcance,
    examen_id: String(examen.id),
    convocatoria:
      alcance === 'parte1'
        ? `${examen.titulo} — Solo Parte 1`
        : alcance === 'parte2'
          ? `${examen.titulo} — Solo Parte 2`
          : String(examen.titulo),
    duracion_minutos: duracion,
    penalizacion_divisor: Number(examen.penalizacion_divisor || 3),
    penalizacion_etiqueta: `-1/${Number(examen.penalizacion_divisor || 3)}`,
    corte_directo_min_pct: 30,
    parte1,
    supuestos,
    supuesto_preseleccionado: null
  });
});

// ---------------------------------------------------------------------------
// 5. MODO 2: Parte 1 — Simulacro por Temario y Mixto (Oficiales + Generadas)
// GET /api/simulacros/parte1-mixto?bloque=TODOS&temaId=&ratioOficial=0.4&limit=40&incluirRevisar=true
// ---------------------------------------------------------------------------
router.get('/parte1-mixto', (req, res) => {
  const bloque = String(req.query.bloque || 'TODOS');
  const temaId = req.query.temaId ? Number(req.query.temaId) : null;
  const ratioOficial = Math.min(1, Math.max(0, Number(req.query.ratioOficial ?? 0.4)));
  const limit = Math.min(85, Math.max(1, Number(req.query.limit) || 40));
  const incluirRevisar = String(req.query.incluirRevisar ?? 'true') !== 'false';

  const conds = [
    't.convocatoria_id = ?',
    "p.tipo = 'TEORIA'",
    'p.anulada = 0',
    "p.estado_normativo != 'DEROGADA'"
  ];
  const params: unknown[] = [CONVOCATORIA_ID];

  if (!incluirRevisar) {
    conds.push("p.estado_normativo = 'VIGENTE'");
  }
  if (temaId && Number.isFinite(temaId)) {
    conds.push('p.tema_id = ?');
    params.push(temaId);
  } else if (bloque !== 'TODOS') {
    conds.push('t.bloque = ?');
    params.push(bloque);
  }

  const pool = db.prepare(`
    SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
           a.numero_articulo, l.nombre_corto AS ley_nombre
    FROM preguntas p
    JOIN temas t ON t.id = p.tema_id
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    WHERE ${conds.join(' AND ')}
  `).all(...params) as Record<string, any>[];

  const oficialesPool = shuffle(pool.filter((p) => p.origen === 'OFICIAL'));
  const generadasPool = shuffle(pool.filter((p) => p.origen !== 'OFICIAL'));

  const objOficiales = Math.round(limit * ratioOficial);
  const objGeneradas = limit - objOficiales;

  const selOficiales = oficialesPool.slice(0, objOficiales);
  const selGeneradas = generadasPool.slice(0, objGeneradas);
  const seleccionadosIds = new Set([...selOficiales, ...selGeneradas].map((p) => Number(p.id)));

  // Si falta un origen en el filtro actual, rellena con el otro origen disponible
  const faltan = limit - seleccionadosIds.size;
  const sobrante = shuffle(pool.filter((p) => !seleccionadosIds.has(Number(p.id)))).slice(0, Math.max(0, faltan));

  const combinadas = shuffle([...selOficiales, ...selGeneradas, ...sobrante]);
  const parte1 = combinadas.map((p, idx) => ({
    ...mapPreguntaApi(p, idx + 1),
    es_reserva: false
  }));

  const oficialesIncluidas = parte1.filter((p) => p.origen === 'OFICIAL').length;
  const generadasIncluidas = parte1.length - oficialesIncluidas;

  const etiquetaFiltro = temaId
    ? `Tema seleccionado`
    : bloque === 'TODOS'
      ? 'Todos los bloques'
      : bloque.replace('_', ' ');

  res.json({
    modo_examen: 'PARTE1_MIXTO',
    alcance: 'parte1',
    examen_id: null,
    convocatoria: `Parte 1 — Simulacro ${etiquetaFiltro} (${Math.round(ratioOficial * 100)}% oficiales)`,
    duracion_minutos: Math.max(15, Math.round((parte1.length / 80) * 90)),
    penalizacion_divisor: 3,
    penalizacion_etiqueta: '-1/3',
    corte_directo_min_pct: 30,
    parte1,
    supuestos: [],
    supuesto_preseleccionado: null,
    stats: {
      solicitadas: limit,
      total: parte1.length,
      disponibles_en_banco: pool.length,
      oficiales_incluidas: oficialesIncluidas,
      generadas_incluidas: generadasIncluidas,
      ratio_oficial_objetivo: ratioOficial
    }
  });
});

// ---------------------------------------------------------------------------
// 6. MODO 3 y 4: Listar supuestos disponibles (filtrables por especialidad y origen)
// GET /api/simulacros/supuestos?especialidad=II_III|II_IV|TODAS&origen=TODOS|OFICIAL|GENERADA
// ---------------------------------------------------------------------------
router.get('/supuestos', (req, res) => {
  const especialidad = String(req.query.especialidad || 'TODAS');
  const origenFiltro = String(req.query.origen || 'TODOS');

  const rows = db.prepare(`
    SELECT s.id, s.codigo, s.titulo, s.bloques_json, s.origen, s.examen_oficial_id, s.estado_normativo,
           e.titulo AS examen_titulo, e.anio AS examen_anio,
           COUNT(p.id) AS total_preguntas,
           SUM(CASE WHEN p.es_reserva = 0 THEN 1 ELSE 0 END) AS total_titulares,
           SUM(CASE WHEN p.es_reserva = 1 THEN 1 ELSE 0 END) AS total_reserva,
           SUM(CASE WHEN p.anulada = 1 THEN 1 ELSE 0 END) AS total_anuladas
    FROM supuestos s
    LEFT JOIN examenes_oficiales e ON e.id = s.examen_oficial_id
    LEFT JOIN preguntas p ON p.supuesto_id = s.id AND p.tipo = 'SUPUESTO'
    WHERE s.convocatoria_id = ?
    GROUP BY s.id
    ORDER BY COALESCE(e.anio, 0) DESC, s.origen DESC, s.codigo ASC
  `).all(CONVOCATORIA_ID) as Record<string, any>[];

  const lista = rows
    .map((s) => ({
      id: Number(s.id),
      codigo: String(s.codigo),
      titulo: String(s.titulo),
      bloques: parseBloques(String(s.bloques_json)),
      origen: String(s.origen || 'GENERADA') as 'OFICIAL' | 'GENERADA',
      examen_oficial_id: s.examen_oficial_id ? String(s.examen_oficial_id) : null,
      examen_titulo: s.examen_titulo ? String(s.examen_titulo) : null,
      examen_anio: s.examen_anio != null ? Number(s.examen_anio) : null,
      estado_normativo: String(s.estado_normativo || 'VIGENTE'),
      total_preguntas: Number(s.total_preguntas || 0),
      total_titulares: Number(s.total_titulares || 0),
      total_reserva: Number(s.total_reserva || 0),
      total_anuladas: Number(s.total_anuladas || 0)
    }))
    .filter((s) => coincideEspecialidad(s.bloques, especialidad))
    .filter((s) => (origenFiltro === 'TODOS' ? true : s.origen === origenFiltro));

  res.json(lista);
});

// ---------------------------------------------------------------------------
// 7. MODO 3 y 4: Cargar un supuesto práctico concreto o aleatorio por especialidad
// GET /api/simulacros/supuesto-especialidad?especialidad=II_III|II_IV&origen=MIXTO|OFICIAL|GENERADA&supuestoId=
// ---------------------------------------------------------------------------
router.get('/supuesto-especialidad', (req, res) => {
  const especialidad = String(req.query.especialidad || 'II_III');
  const origenFiltro = String(req.query.origen || 'MIXTO');
  const supuestoIdParam = req.query.supuestoId ? Number(req.query.supuestoId) : null;

  const supsRaw = db.prepare(`
    SELECT s.*, e.titulo AS examen_titulo
    FROM supuestos s
    LEFT JOIN examenes_oficiales e ON e.id = s.examen_oficial_id
    WHERE s.convocatoria_id = ?
  `).all(CONVOCATORIA_ID) as Record<string, any>[];

  const candidatos = supsRaw
    .map((s): Record<string, any> & { bloques: string[] } => ({ ...s, bloques: parseBloques(String(s.bloques_json)) }))
    .filter((s) => {
      if (supuestoIdParam) return Number(s.id) === supuestoIdParam;
      if (!coincideEspecialidad(s.bloques, especialidad)) return false;
      if (origenFiltro === 'OFICIAL' || origenFiltro === 'GENERADA') {
        return (s.origen || 'GENERADA') === origenFiltro;
      }
      return true;
    });

  if (candidatos.length === 0) {
    return res.status(404).json({
      error: 'No hay supuestos disponibles para la especialidad y origen seleccionados.'
    });
  }

  const elegido = shuffle(candidatos)[0];

  const rawPreguntas = db.prepare(`
    SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
           a.numero_articulo, l.nombre_corto AS ley_nombre
    FROM preguntas p
    JOIN temas t ON t.id = p.tema_id
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    WHERE p.supuesto_id = ? AND p.tipo = 'SUPUESTO'
    ORDER BY p.es_reserva ASC, p.numero_oficial ASC, p.id ASC
  `).all(elegido.id) as Record<string, any>[];

  const supuestoObj = {
    id: Number(elegido.id),
    codigo: String(elegido.codigo),
    titulo: String(elegido.titulo),
    bloques: elegido.bloques,
    enunciado: String(elegido.enunciado),
    estado_normativo: String(elegido.estado_normativo || 'VIGENTE'),
    origen: String(elegido.origen || 'GENERADA'),
    examen_titulo: elegido.examen_titulo ? String(elegido.examen_titulo) : null,
    preguntas: rawPreguntas.map((p, idx) => mapPreguntaApi(p, idx + 1))
  };

  res.json({
    modo_examen: supuestoIdParam ? 'OFICIAL_PARTE2' : 'SUPUESTO_ESPECIALIDAD',
    alcance: 'parte2',
    examen_id: elegido.examen_oficial_id ? String(elegido.examen_oficial_id) : null,
    convocatoria: `Parte 2 — ${supuestoObj.titulo}`,
    duracion_minutos: 45,
    penalizacion_divisor: 3,
    penalizacion_etiqueta: '-1/3',
    corte_directo_min_pct: 30,
    parte1: [],
    supuestos: [supuestoObj],
    supuesto_preseleccionado: supuestoObj.codigo
  });
});

// ---------------------------------------------------------------------------
// 8. Simulacro Oficial TAI 1188 Mixto (P1 80+5 + 2 supuestos: 1 de II+III y 1 de II+IV)
// GET /api/simulacros/oficial-1188
// ---------------------------------------------------------------------------
router.get('/oficial-1188', (_req, res) => {
  const rawParte1 = db.prepare(`
    SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
           a.numero_articulo, l.nombre_corto AS ley_nombre
    FROM preguntas p
    JOIN temas t ON t.id = p.tema_id
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    WHERE t.convocatoria_id = ?
      AND p.tipo = 'TEORIA'
      AND p.anulada = 0
      AND p.estado_normativo != 'DEROGADA'
    ORDER BY RANDOM()
    LIMIT 85
  `).all(CONVOCATORIA_ID) as Record<string, any>[];

  const supuestosRaw = db.prepare(`
    SELECT s.*, e.titulo AS examen_titulo
    FROM supuestos s
    LEFT JOIN examenes_oficiales e ON e.id = s.examen_oficial_id
    WHERE s.convocatoria_id = ?
  `).all(CONVOCATORIA_ID) as Record<string, any>[];

  const conBloques = supuestosRaw.map((s): Record<string, any> & { bloques: string[] } => ({ ...s, bloques: parseBloques(String(s.bloques_json)) }));
  const ramaA = shuffle(conBloques.filter((s) => coincideEspecialidad(s.bloques, 'II_III')));
  const ramaB = shuffle(conBloques.filter((s) => coincideEspecialidad(s.bloques, 'II_IV')));

  const elegidos = [ramaA[0], ramaB[0]].filter(Boolean);
  const stmtPregSup = db.prepare(`
    SELECT p.*, t.bloque, t.numero AS tema_numero, t.titulo AS tema_titulo,
           a.numero_articulo, l.nombre_corto AS ley_nombre
    FROM preguntas p
    JOIN temas t ON t.id = p.tema_id
    LEFT JOIN leyes_articulos a ON a.id = p.articulo_id
    LEFT JOIN leyes l ON l.id = a.ley_id
    WHERE p.supuesto_id = ? AND p.tipo = 'SUPUESTO'
    ORDER BY p.es_reserva ASC, p.numero_oficial ASC, p.id ASC
    LIMIT 25
  `);

  const supuestos = elegidos.map((s) => ({
    id: Number(s.id),
    codigo: String(s.codigo),
    titulo: String(s.titulo),
    bloques: s.bloques,
    enunciado: String(s.enunciado),
    estado_normativo: String(s.estado_normativo || 'VIGENTE'),
    origen: String(s.origen || 'GENERADA'),
    examen_titulo: s.examen_titulo ? String(s.examen_titulo) : null,
    preguntas: (stmtPregSup.all(s.id) as Record<string, any>[]).map((p, idx) => ({
      ...mapPreguntaApi(p, idx + 1),
      es_reserva: Boolean(p.es_reserva) || idx >= 20
    }))
  }));

  res.json({
    modo_examen: 'OFICIAL_COMPLETO',
    alcance: 'completo',
    examen_id: null,
    convocatoria: 'Cuerpo de Técnicos Auxiliares de Informática (1188) — Simulacro Completo',
    duracion_minutos: 120,
    penalizacion_divisor: 3,
    penalizacion_etiqueta: '-1/3',
    corte_directo_min_pct: 30,
    parte1: rawParte1.map((p, idx) => ({
      ...mapPreguntaApi(p, idx + 1),
      es_reserva: idx >= 80
    })),
    supuestos,
    supuesto_preseleccionado: null
  });
});

// ---------------------------------------------------------------------------
// 9. Corregir Simulacro Oficial / Mixto / Parte 1 / Parte 2
// POST /api/simulacros/corregir-oficial
// ---------------------------------------------------------------------------
router.post('/corregir-oficial', (req, res) => {
  const {
    alcance: alcanceRaw = 'completo',
    supuesto_elegido = null,
    respuestas_parte1 = [],
    respuestas_parte2 = [],
    penalizacion_divisor = 3,
    corte_directo_pct = 0.3
  } = req.body as {
    alcance?: AlcanceExamen;
    supuesto_elegido: string | null;
    respuestas_parte1: ItemRespuesta[];
    respuestas_parte2: ItemRespuesta[];
    penalizacion_divisor?: number;
    corte_directo_pct?: number;
  };

  const alcance = normalizarAlcance(alcanceRaw);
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

  const { eval1, eval2, parte2AnuladaPorMarca } = db.transaction(() => {
    let e1: ReturnType<typeof evaluarParteConReservas> | null = null;
    let e2: ReturnType<typeof evaluarParteConReservas> | null = null;
    let anuladaMarca = false;

    if (alcance !== 'parte2') {
      e1 = evaluarParteConReservas(
        respuestas_parte1,
        getPregunta,
        getFsrs,
        upsertFsrs,
        usuarioId,
        divisor,
        pctAplicado
      );
    }

    if (alcance === 'parte2') {
      if (!supuesto_elegido || !supuestosValidos.has(supuesto_elegido)) {
        anuladaMarca = true;
      } else {
        e2 = evaluarParteConReservas(
          respuestas_parte2,
          getPregunta,
          getFsrs,
          upsertFsrs,
          usuarioId,
          divisor,
          pctAplicado,
          supuesto_elegido
        );
      }
    } else if (alcance === 'completo' && e1 && e1.supera_corte_25) {
      if (!supuesto_elegido || !supuestosValidos.has(supuesto_elegido)) {
        anuladaMarca = true;
      } else {
        e2 = evaluarParteConReservas(
          respuestas_parte2,
          getPregunta,
          getFsrs,
          upsertFsrs,
          usuarioId,
          divisor,
          pctAplicado,
          supuesto_elegido
        );
      }
    }

    return { eval1: e1, eval2: e2, parte2AnuladaPorMarca: anuladaMarca };
  })();

  let apto = false;
  let notaFinalSobre100 = 0;
  let escalaMax = 100;
  let motivo = '';

  if (alcance === 'parte1' && eval1) {
    apto = eval1.supera_corte_25;
    notaFinalSobre100 = eval1.nota_sobre_50;
    escalaMax = 50;
    motivo = apto
      ? 'APTO en Parte 1 (≥ 25/50).'
      : 'NO APTO en Parte 1 (< 25/50).';
  } else if (alcance === 'parte2') {
    escalaMax = 50;
    if (parte2AnuladaPorMarca || !eval2) {
      apto = false;
      motivo = 'Supuesto no válido o no seleccionado.';
    } else {
      apto = eval2.supera_corte_25;
      notaFinalSobre100 = eval2.nota_sobre_50;
      motivo = apto
        ? 'APTO en el Supuesto Práctico (≥ 25/50).'
        : 'NO APTO en el Supuesto Práctico (< 25/50).';
    }
  } else if (eval1) {
    escalaMax = 100;
    const superaP2 = Boolean(eval2 && eval2.supera_corte_25);
    apto = eval1.supera_corte_25 && superaP2;
    notaFinalSobre100 =
      eval1.supera_corte_25 && eval2
        ? Number((eval1.nota_sobre_50 + eval2.nota_sobre_50).toFixed(2))
        : eval1.nota_sobre_50;

    if (!eval1.supera_corte_25) {
      motivo = 'No supera Primera Parte (< 25/50). Según la convocatoria, la Segunda Parte no se evalúa.';
    } else if (parte2AnuladaPorMarca) {
      motivo = 'Segunda Parte no corregida: no se señaló un supuesto válido (o se marcaron ambos).';
    } else if (!superaP2) {
      motivo = 'Primera Parte superada, pero no supera Segunda Parte (< 25/50).';
    } else {
      motivo = 'APTO en ambas partes del ejercicio único.';
    }
  }

  res.json({
    alcance,
    escala_maxima: escalaMax,
    apto,
    motivo,
    corte_directo_pct_aplicado: Math.round(pctAplicado * 100),
    supuesto_elegido,
    parte2_anulada_por_marca: parte2AnuladaPorMarca,
    nota_final_sobre_100: notaFinalSobre100,
    parte1: eval1,
    parte2: eval2,
    criterios_desempate:
      alcance === 'completo' && eval1
        ? {
            puntuacion_directa_p2: eval2?.puntuacion_directa ?? 0,
            aciertos_p2: eval2?.aciertos ?? 0,
            aciertos_p1: eval1.aciertos,
            errores_p2: eval2?.errores ?? 0,
            errores_p1: eval1.errores
          }
        : null
  });
});

export default router;
