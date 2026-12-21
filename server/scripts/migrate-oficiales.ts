import { db, initDb } from '../src/db/database.js';

initDb();

db.exec(`
  CREATE TABLE IF NOT EXISTS examenes_oficiales (
    id TEXT PRIMARY KEY,
    convocatoria_id TEXT NOT NULL DEFAULT 'age-tai-1188-2026',
    anio INTEGER NOT NULL,
    turno TEXT NOT NULL DEFAULT 'LIBRE' CHECK (turno IN ('LIBRE', 'PROMOCION_INTERNA')),
    tipo_prueba TEXT NOT NULL DEFAULT 'ORDINARIO' CHECK (tipo_prueba IN ('ORDINARIO', 'EXTRAORDINARIO')),
    fecha_examen TEXT,
    titulo TEXT NOT NULL,
    plantilla_tipo TEXT NOT NULL DEFAULT 'DEFINITIVA' CHECK (plantilla_tipo IN ('DEFINITIVA', 'PROVISIONAL')),
    duracion_minutos INTEGER NOT NULL DEFAULT 120,
    penalizacion_divisor INTEGER NOT NULL DEFAULT 3,
    corte_directo_p1 REAL,
    FOREIGN KEY (convocatoria_id) REFERENCES convocatorias(id) ON DELETE CASCADE
  );
`);

const nuevasColumnas = [
  "ALTER TABLE supuestos ADD COLUMN examen_oficial_id TEXT;",
  "ALTER TABLE supuestos ADD COLUMN origen TEXT NOT NULL DEFAULT 'GENERADA';",
  "ALTER TABLE supuestos ADD COLUMN corte_directo_min REAL;",
  "ALTER TABLE supuestos ADD COLUMN estado_normativo TEXT NOT NULL DEFAULT 'VIGENTE';",
  "ALTER TABLE preguntas ADD COLUMN origen TEXT NOT NULL DEFAULT 'GENERADA';",
  "ALTER TABLE preguntas ADD COLUMN examen_oficial_id TEXT;",
  "ALTER TABLE preguntas ADD COLUMN numero_oficial INTEGER;",
  "ALTER TABLE preguntas ADD COLUMN es_reserva INTEGER NOT NULL DEFAULT 0;",
  "ALTER TABLE preguntas ADD COLUMN anulada INTEGER NOT NULL DEFAULT 0;",
  "ALTER TABLE preguntas ADD COLUMN estado_normativo TEXT NOT NULL DEFAULT 'VIGENTE';"
];

for (const sql of nuevasColumnas) {
  try {
    db.exec(sql);
  } catch {
    // La columna ya existe
  }
}

console.log('✅ Migración TAI 1188 completada: examenes_oficiales, supuestos y preguntas listos.');
