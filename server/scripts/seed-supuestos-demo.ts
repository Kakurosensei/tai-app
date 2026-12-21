import { db, initDb } from '../src/db/database.js';

initDb();

const CONVOCATORIA_ID = 'age-tai-1188-2026';

const getTemaId = (bloque: string, numero: number): number => {
  const row = db
    .prepare('SELECT id FROM temas WHERE convocatoria_id = ? AND bloque = ? AND numero = ?')
    .get(CONVOCATORIA_ID, bloque, numero) as { id: number } | undefined;
  if (!row) {
    throw new Error(`Tema no encontrado: ${bloque} #${numero} para ${CONVOCATORIA_ID}. Ejecuta primero seed-1188.ts.`);
  }
  return row.id;
};

const insertSupuesto = db.prepare(`
  INSERT INTO supuestos (convocatoria_id, codigo, titulo, bloques_json, enunciado)
  VALUES (?, ?, ?, ?, ?)
`);

const insertPregunta = db.prepare(`
  INSERT INTO preguntas (tema_id, supuesto_id, tipo, enunciado, opcion_a, opcion_b, opcion_c, opcion_d, correcta, explicacion)
  VALUES (@tema_id, @supuesto_id, 'SUPUESTO', @enunciado, @opcion_a, @opcion_b, @opcion_c, @opcion_d, @correcta, @explicacion)
`);

db.transaction(() => {
  // ON DELETE CASCADE elimina también las preguntas ligadas a esos supuestos
  db.prepare('DELETE FROM supuestos WHERE convocatoria_id = ?').run(CONVOCATORIA_ID);

  // Opción A: Bloques II y III
  const supA = insertSupuesto.run(
    CONVOCATORIA_ID,
    'OPT_A_II_III',
    'Supuesto A — Bloques II y III (Tecnología básica y Desarrollo)',
    JSON.stringify(['BLOQUE_II', 'BLOQUE_III']),
    'SUPUESTO A: Un organismo público desarrolla una aplicación web de gestión de expedientes con backend REST en arquitectura multicapa, base de datos relacional normalizada y control de versiones en Git con integración continua.'
  );
  const supAId = Number(supA.lastInsertRowid);

  const preguntasA = [
    {
      tema_id: getTemaId('BLOQUE_II', 5),
      supuesto_id: supAId,
      enunciado: 'Para garantizar atomicidad, consistencia, aislamiento y durabilidad (ACID) en la creación de expedientes, ¿qué tipo de SGBD es la opción clásica?',
      opcion_a: 'SGBD relacional.',
      opcion_b: 'Almacén clave-valor exclusivamente en memoria.',
      opcion_c: 'Fichero plano CSV compartido.',
      opcion_d: 'Base de datos orientada a series temporales.',
      correcta: 'A',
      explicacion: 'Los SGBD relacionales implementan nativamente transacciones ACID.'
    },
    {
      tema_id: getTemaId('BLOQUE_III', 6),
      supuesto_id: supAId,
      enunciado: 'En una API RESTful, ¿qué método HTTP es el apropiado para eliminar un recurso concreto identificado por su URI?',
      opcion_a: 'GET.',
      opcion_b: 'POST.',
      opcion_c: 'DELETE.',
      opcion_d: 'HEAD.',
      correcta: 'C',
      explicacion: 'DELETE solicita el borrado del recurso identificado en la URI.'
    },
    {
      tema_id: getTemaId('BLOQUE_III', 9),
      supuesto_id: supAId,
      enunciado: 'En Git, ¿qué comando descarga los cambios del repositorio remoto y los integra automáticamente en la rama local actual?',
      opcion_a: 'git status.',
      opcion_b: 'git pull.',
      opcion_c: 'git init.',
      opcion_d: 'git stash.',
      correcta: 'B',
      explicacion: 'git pull equivale por defecto a git fetch seguido de git merge (o rebase si se configura).'
    }
  ];

  // Opción B: Bloques II y IV
  const supB = insertSupuesto.run(
    CONVOCATORIA_ID,
    'OPT_B_II_IV',
    'Supuesto B — Bloques II y IV (Tecnología básica y Sistemas/Comunicaciones)',
    JSON.stringify(['BLOQUE_II', 'BLOQUE_IV']),
    'SUPUESTO B: Una subdirección renueva su CPD y red local: despliega servidores Linux virtualizados, contenedores en red interna segmentada, copias de seguridad 3-2-1 y acceso remoto seguro mediante VPN.'
  );
  const supBId = Number(supB.lastInsertRowid);

  const preguntasB = [
    {
      tema_id: getTemaId('BLOQUE_II', 4),
      supuesto_id: supBId,
      enunciado: 'En sistemas Linux, ¿qué permisos octales equivalen a lectura, escritura y ejecución para el propietario, y solo lectura y ejecución para grupo y otros?',
      opcion_a: '644.',
      opcion_b: '755.',
      opcion_c: '777.',
      opcion_d: '700.',
      correcta: 'B',
      explicacion: 'rwx=7, r-x=5, r-x=5 → 755.'
    },
    {
      tema_id: getTemaId('BLOQUE_IV', 2),
      supuesto_id: supBId,
      enunciado: '¿Qué tipo de backup copia únicamente los datos modificados desde la última copia completa (full), aunque requiere más espacio que una incremental?',
      opcion_a: 'Copia espejo.',
      opcion_b: 'Copia diferencial.',
      opcion_c: 'Instantánea de memoria RAM.',
      opcion_d: 'Replicación RAID 0.',
      correcta: 'B',
      explicacion: 'El backup diferencial guarda los cambios acumulados desde el último backup completo.'
    },
    {
      tema_id: getTemaId('BLOQUE_IV', 10),
      supuesto_id: supBId,
      enunciado: '¿Qué mecanismo permite aislar lógicamente dominios de difusión dentro de un mismo switch físico?',
      opcion_a: 'NAT.',
      opcion_b: 'DHCP.',
      opcion_c: 'VLAN (IEEE 802.1Q).',
      opcion_d: 'ARP.',
      correcta: 'C',
      explicacion: 'Las VLAN segmentan el tráfico de capa 2 separando dominios de broadcast.'
    }
  ];

  for (const p of [...preguntasA, ...preguntasB]) insertPregunta.run(p);
})();

console.log('✅ 2 supuestos prácticos TAI 1188 (II+III y II+IV) cargados con preguntas demo.');
