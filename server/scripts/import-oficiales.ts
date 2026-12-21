import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDb } from '../src/db/database.js';

initDb();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIR_JSON = path.resolve(__dirname, '../../client/public/data/examenes');

type Bloque = 'BLOQUE_I' | 'BLOQUE_II' | 'BLOQUE_III' | 'BLOQUE_IV';
type Letra = 'A' | 'B' | 'C' | 'D';

interface PreguntaJSON {
  numero_oficial: number;
  es_reserva?: boolean;
  anulada?: boolean;
  estado_normativo?: 'VIGENTE' | 'REVISAR' | 'DEROGADA';
  bloque?: Bloque;
  tema_numero?: number;
  enunciado: string;
  opcion_a: string;
  opcion_b: string;
  opcion_c: string;
  opcion_d: string;
  correcta: Letra | null;
  explicacion?: string;
}

interface SupuestoJSON {
  codigo: string;
  titulo: string;
  bloques: Bloque[];
  corte_directo_min?: number | null;
  estado_normativo?: 'VIGENTE' | 'REVISAR' | 'DEROGADA';
  enunciado: string;
  preguntas: PreguntaJSON[];
}

interface ExamenJSON {
  id: string;
  convocatoria_id?: string;
  anio: number;
  turno?: 'LIBRE' | 'PROMOCION_INTERNA';
  tipo_prueba?: 'ORDINARIO' | 'EXTRAORDINARIO';
  fecha_examen?: string | null;
  titulo: string;
  plantilla_tipo?: 'DEFINITIVA' | 'PROVISIONAL';
  duracion_minutos?: number;
  penalizacion_divisor?: number;
  corte_directo_p1?: number | null;
  preguntas_parte1: PreguntaJSON[];
  supuestos: SupuestoJSON[];
}

if (!fs.existsSync(DIR_JSON)) {
  fs.mkdirSync(DIR_JSON, { recursive: true });
  console.log(`📁 Carpeta creada: ${DIR_JSON}`);
  process.exit(0);
}

const getTemaExacto = db.prepare(`
  SELECT id FROM temas WHERE convocatoria_id = ? AND bloque = ? AND numero = ?
`);
const getTemaFallback = db.prepare(`
  SELECT id FROM temas WHERE convocatoria_id = ? AND bloque = ? ORDER BY numero ASC LIMIT 1
`);

function resolverTemaId(convId: string, bloquePreferido: Bloque | undefined, temaNum: number | undefined, fallbackBloque: Bloque): number {
  const b = bloquePreferido ?? fallbackBloque;
  if (temaNum) {
    const exacto = getTemaExacto.get(convId, b, temaNum) as { id: number } | undefined;
    if (exacto) return exacto.id;
  }
  const fb = (getTemaFallback.get(convId, b) || getTemaFallback.get(convId, fallbackBloque)) as { id: number } | undefined;
  if (!fb) {
    throw new Error(`No existen temas cargados para ${convId}. Ejecuta antes seed-1188.ts.`);
  }
  return fb.id;
}

function validarCorrecta(p: PreguntaJSON, contexto: string): Letra {
  if (p.anulada) return p.correcta ?? 'A'; // Placeholder; el evaluador ignora anulada = 1
  if (p.correcta && ['A', 'B', 'C', 'D'].includes(p.correcta)) return p.correcta;
  throw new Error(`Pregunta no anulada sin respuesta válida en ${contexto} (#${p.numero_oficial}).`);
}

const upsertExamen = db.prepare(`
  INSERT OR REPLACE INTO examenes_oficiales
    (id, convocatoria_id, anio, turno, tipo_prueba, fecha_examen, titulo, plantilla_tipo, duracion_minutos, penalizacion_divisor, corte_directo_p1)
  VALUES
    (@id, @convocatoria_id, @anio, @turno, @tipo_prueba, @fecha_examen, @titulo, @plantilla_tipo, @duracion_minutos, @penalizacion_divisor, @corte_directo_p1)
`);

const deleteSupuestosExamen = db.prepare(`DELETE FROM supuestos WHERE examen_oficial_id = ?`);
const deletePreguntasExamen = db.prepare(`DELETE FROM preguntas WHERE examen_oficial_id = ?`);

const insertSupuesto = db.prepare(`
  INSERT INTO supuestos
    (convocatoria_id, codigo, titulo, bloques_json, enunciado, examen_oficial_id, origen, corte_directo_min, estado_normativo)
  VALUES
    (@convocatoria_id, @codigo, @titulo, @bloques_json, @enunciado, @examen_oficial_id, 'OFICIAL', @corte_directo_min, @estado_normativo)
`);

const insertPregunta = db.prepare(`
  INSERT INTO preguntas
    (tema_id, supuesto_id, tipo, enunciado, opcion_a, opcion_b, opcion_c, opcion_d, correcta, explicacion,
     origen, examen_oficial_id, numero_oficial, es_reserva, anulada, estado_normativo)
  VALUES
    (@tema_id, @supuesto_id, @tipo, @enunciado, @opcion_a, @opcion_b, @opcion_c, @opcion_d, @correcta, @explicacion,
     'OFICIAL', @examen_oficial_id, @numero_oficial, @es_reserva, @anulada, @estado_normativo)
`);

const archivos = fs
  .readdirSync(DIR_JSON)
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .sort();

const manifiesto: Record<string, unknown>[] = [];

for (const archivo of archivos) {
  const data = JSON.parse(fs.readFileSync(path.join(DIR_JSON, archivo), 'utf-8')) as ExamenJSON;
  const convId = data.convocatoria_id || 'age-tai-1188-2026';

  db.transaction(() => {
    upsertExamen.run({
      id: data.id,
      convocatoria_id: convId,
      anio: data.anio,
      turno: data.turno ?? 'LIBRE',
      tipo_prueba: data.tipo_prueba ?? 'ORDINARIO',
      fecha_examen: data.fecha_examen ?? null,
      titulo: data.titulo,
      plantilla_tipo: data.plantilla_tipo ?? 'DEFINITIVA',
      duracion_minutos: data.duracion_minutos ?? 120,
      penalizacion_divisor: data.penalizacion_divisor ?? 3,
      corte_directo_p1: data.corte_directo_p1 ?? null
    });

    // Aviso: borrar y reinsertar preguntas reinicia progreso_fsrs ligado a esas filas (ON DELETE CASCADE)
    deletePreguntasExamen.run(data.id);
    deleteSupuestosExamen.run(data.id);

    for (const p of data.preguntas_parte1) {
      const correcta = validarCorrecta(p, `${archivo} P1`);
      insertPregunta.run({
        tema_id: resolverTemaId(convId, p.bloque, p.tema_numero, 'BLOQUE_I'),
        supuesto_id: null,
        tipo: 'TEORIA',
        enunciado: p.enunciado,
        opcion_a: p.opcion_a,
        opcion_b: p.opcion_b,
        opcion_c: p.opcion_c,
        opcion_d: p.opcion_d,
        correcta,
        explicacion: p.explicacion ?? `Pregunta oficial (${data.titulo})`,
        examen_oficial_id: data.id,
        numero_oficial: p.numero_oficial,
        es_reserva: p.es_reserva ? 1 : 0,
        anulada: p.anulada ? 1 : 0,
        estado_normativo: p.estado_normativo ?? (data.anio <= 2022 ? 'REVISAR' : 'VIGENTE')
      });
    }

    for (const s of data.supuestos) {
      const supRes = insertSupuesto.run({
        convocatoria_id: convId,
        codigo: `${data.id}__${s.codigo}`,
        titulo: s.titulo,
        bloques_json: JSON.stringify(s.bloques),
        enunciado: s.enunciado,
        examen_oficial_id: data.id,
        corte_directo_min: s.corte_directo_min ?? null,
        estado_normativo: s.estado_normativo ?? (data.anio <= 2022 ? 'REVISAR' : 'VIGENTE')
      });
      const supuestoId = Number(supRes.lastInsertRowid);
      const fallbackBloque: Bloque = s.bloques[0] ?? 'BLOQUE_II';

      for (const p of s.preguntas) {
        const correcta = validarCorrecta(p, `${archivo} ${s.codigo}`);
        insertPregunta.run({
          tema_id: resolverTemaId(convId, p.bloque, p.tema_numero, fallbackBloque),
          supuesto_id: supuestoId,
          tipo: 'SUPUESTO',
          enunciado: p.enunciado,
          opcion_a: p.opcion_a,
          opcion_b: p.opcion_b,
          opcion_c: p.opcion_c,
          opcion_d: p.opcion_d,
          correcta,
          explicacion: p.explicacion ?? `Supuesto oficial (${s.titulo} — ${data.titulo})`,
          examen_oficial_id: data.id,
          numero_oficial: p.numero_oficial,
          es_reserva: p.es_reserva ? 1 : 0,
          anulada: p.anulada ? 1 : 0,
          estado_normativo: p.estado_normativo ?? s.estado_normativo ?? (data.anio <= 2022 ? 'REVISAR' : 'VIGENTE')
        });
      }
    }
  })();

  manifiesto.push({
    id: data.id,
    anio: data.anio,
    turno: data.turno ?? 'LIBRE',
    tipo_prueba: data.tipo_prueba ?? 'ORDINARIO',
    fecha_examen: data.fecha_examen ?? null,
    titulo: data.titulo,
    plantilla_tipo: data.plantilla_tipo ?? 'DEFINITIVA',
    duracion_minutos: data.duracion_minutos ?? 120,
    archivo,
    total_teoria: data.preguntas_parte1.length,
    total_supuestos: data.supuestos.length
  });

  const totalP2 = data.supuestos.reduce((acc, s) => acc + s.preguntas.length, 0);
  console.log(`✅ ${data.titulo}: ${data.preguntas_parte1.length} teoría + ${data.supuestos.length} supuestos (${totalP2} preg.).`);
}

fs.writeFileSync(path.join(DIR_JSON, 'index.json'), JSON.stringify(manifiesto, null, 2), 'utf-8');
console.log(`✅ Manifiesto index.json actualizado (${manifiesto.length} exámenes).`);
