import { db, initDb } from '../src/db/database.js';

initDb();

const CONVOCATORIA_ID = 'age-tai-1188-2026';

const getTemaId = (bloque: string, numero: number): number => {
  const row = db
    .prepare('SELECT id FROM temas WHERE convocatoria_id = ? AND bloque = ? AND numero = ?')
    .get(CONVOCATORIA_ID, bloque, numero) as { id: number };
  return row.id;
};

const getArticuloId = (leyId: string, numeroArticulo: string): number | null => {
  const row = db
    .prepare('SELECT id FROM leyes_articulos WHERE ley_id = ? AND numero_articulo LIKE ? LIMIT 1')
    .get(leyId, `%${numeroArticulo}%`) as { id: number } | undefined;
  return row ? row.id : null;
};

const preguntasDemo = [
  {
    tema_id: getTemaId('BLOQUE_I', 1),
    articulo_id: getArticuloId('BOE-A-1978-31229', 'Artículo 14'),
    tipo: 'TEORIA',
    enunciado: 'Según el artículo 14 de la Constitución Española, los españoles son iguales ante la ley, sin que pueda prevalecer discriminación alguna por razón de:',
    opcion_a: 'Nacimiento, raza, sexo, religión, opinión o cualquier otra condición o circunstancia personal o social.',
    opcion_b: 'Únicamente raza, sexo, religión o ideología política.',
    opcion_c: 'Nacimiento, nacionalidad, patrimonio o residencia.',
    opcion_d: 'Sexo, edad, lengua cooficial o estado civil.',
    correcta: 'A',
    explicacion: 'Literalidad del artículo 14 CE.'
  },
  {
    tema_id: getTemaId('BLOQUE_I', 8),
    articulo_id: getArticuloId('BOE-A-2015-10565', 'Artículo 21'),
    tipo: 'TEORIA',
    enunciado: 'Según el art. 21.3 de la Ley 39/2015, cuando las normas reguladoras de un procedimiento no fijen plazo máximo para resolver y notificar, este será de:',
    opcion_a: 'Un mes.',
    opcion_b: 'Tres meses.',
    opcion_c: 'Seis meses.',
    opcion_d: 'Veinte días hábiles.',
    correcta: 'B',
    explicacion: 'Plazo supletorio de tres meses (art. 21.3 Ley 39/2015).'
  },
  {
    tema_id: getTemaId('BLOQUE_II', 3),
    articulo_id: null,
    tipo: 'TEORIA',
    enunciado: '¿Qué estructura de datos sigue una disciplina LIFO (Last In, First Out)?',
    opcion_a: 'Cola (Queue).',
    opcion_b: 'Lista doblemente enlazada.',
    opcion_c: 'Pila (Stack).',
    opcion_d: 'Árbol binario de búsqueda.',
    correcta: 'C',
    explicacion: 'En una pila el último elemento insertado es el primero en salir (LIFO).'
  },
  {
    tema_id: getTemaId('BLOQUE_II', 6),
    articulo_id: null,
    tipo: 'TEORIA',
    enunciado: '¿Cuál es la finalidad principal de un sistema OLTP frente a un sistema OLAP?',
    opcion_a: 'Realizar análisis multidimensionales sobre históricos masivos.',
    opcion_b: 'Gestionar transacciones operativas concurrentes de lectura/escritura rápida.',
    opcion_c: 'Entrenar modelos de lenguaje de gran tamaño.',
    opcion_d: 'Sustituir los sistemas de copia de seguridad incremental.',
    correcta: 'B',
    explicacion: 'OLTP (Online Transaction Processing) optimiza operaciones diarias cortas y consistentes.'
  },
  {
    tema_id: getTemaId('BLOQUE_III', 1),
    articulo_id: null,
    tipo: 'TEORIA',
    enunciado: 'Una relación en Primera Forma Normal (1FN) cumple Segunda Forma Normal (2FN) si:',
    opcion_a: 'No tiene dependencias transitivas entre atributos no clave.',
    opcion_b: 'Todos sus atributos no clave dependen funcionalmente de forma completa de la clave primaria.',
    opcion_c: 'Solo tiene una clave ajena.',
    opcion_d: 'Carece de índices secundarios.',
    correcta: 'B',
    explicacion: 'La 2FN elimina las dependencias funcionales parciales respecto a una clave primaria compuesta.'
  },
  {
    tema_id: getTemaId('BLOQUE_III', 3),
    articulo_id: null,
    tipo: 'TEORIA',
    enunciado: 'En ANSI SQL, ¿qué cláusula filtra grupos generados por GROUP BY?',
    opcion_a: 'WHERE.',
    opcion_b: 'ORDER BY.',
    opcion_c: 'HAVING.',
    opcion_d: 'DISTINCT.',
    correcta: 'C',
    explicacion: 'WHERE filtra filas antes de agrupar; HAVING filtra grupos tras GROUP BY.'
  },
  {
    tema_id: getTemaId('BLOQUE_IV', 7),
    articulo_id: null,
    tipo: 'TEORIA',
    enunciado: '¿A qué capa del modelo OSI corresponden los protocolos TCP y UDP?',
    opcion_a: 'Capa 3 (Red).',
    opcion_b: 'Capa 4 (Transporte).',
    opcion_c: 'Capa 5 (Sesión).',
    opcion_d: 'Capa 7 (Aplicación).',
    correcta: 'B',
    explicacion: 'TCP y UDP operan en la capa de transporte (capa 4).'
  },
  {
    tema_id: getTemaId('BLOQUE_IV', 8),
    articulo_id: null,
    tipo: 'TEORIA',
    enunciado: '¿Qué puerto TCP estándar utiliza el protocolo HTTPS?',
    opcion_a: '80.',
    opcion_b: '22.',
    opcion_c: '443.',
    opcion_d: '53.',
    correcta: 'C',
    explicacion: 'HTTPS (HTTP sobre TLS/SSL) utiliza por defecto el puerto TCP 443.'
  }
];

const insert = db.prepare(`
  INSERT INTO preguntas (tema_id, supuesto_id, articulo_id, tipo, enunciado, opcion_a, opcion_b, opcion_c, opcion_d, correcta, explicacion)
  VALUES (@tema_id, NULL, @articulo_id, @tipo, @enunciado, @opcion_a, @opcion_b, @opcion_c, @opcion_d, @correcta, @explicacion)
`);

db.transaction(() => {
  db.prepare(`
    DELETE FROM preguntas
    WHERE tipo = 'TEORIA'
      AND tema_id IN (SELECT id FROM temas WHERE convocatoria_id = ?)
  `).run(CONVOCATORIA_ID);
  for (const p of preguntasDemo) insert.run(p);
})();

console.log(`✅ ${preguntasDemo.length} preguntas de teoría (Bloques I–IV) cargadas.`);
