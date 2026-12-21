import { XMLParser } from 'fast-xml-parser';
import { db, initDb } from '../src/db/database.js';

initDb();

try {
  db.exec('ALTER TABLE leyes_articulos ADD COLUMN boe_bloque_id TEXT;');
} catch {
  // La columna ya existe
}

const LEYES_OBJETIVO = [
  // --- BLOQUE I: LEYES YA VERIFICADAS EN TU REPO ---
  {
    id: 'BOE-A-1978-31229',
    corto: 'Constitución Española',
    completo: 'Constitución Española de 1978'
  },
  {
    id: 'BOE-A-2015-10565',
    corto: 'Ley 39/2015 (LPACAP)',
    completo: 'Ley 39/2015, de 1 de octubre, del Procedimiento Administrativo Común de las Administraciones Públicas'
  },
  {
    id: 'BOE-A-2015-10566',
    corto: 'Ley 40/2015 (LRJSP)',
    completo: 'Ley 40/2015, de 1 de octubre, de Régimen Jurídico del Sector Público'
  },
  {
    id: 'BOE-A-2015-11719',
    corto: 'TREBEP (RDL 5/2015)',
    completo: 'Real Decreto Legislativo 5/2015, de 30 de octubre, Estatuto Básico del Empleado Público'
  },
  {
    id: 'BOE-A-2007-6115',
    corto: 'LO 3/2007 (Igualdad)',
    completo: 'Ley Orgánica 3/2007, de 22 de marzo, para la igualdad efectiva de mujeres y hombres'
  },
  {
    id: 'BOE-A-2006-21990',
    corto: 'Ley 39/2006 (Dependencia)',
    completo: 'Ley 39/2006, de 14 de diciembre, de Promoción de la Autonomía Personal y Atención a las personas en situación de dependencia'
  },
  {
    id: 'BOE-A-2023-5366',
    corto: 'Ley 4/2023 (Trans y LGTBI)',
    completo: 'Ley 4/2023, de 28 de febrero, para la igualdad real y efectiva de las personas trans y garantía de los derechos LGTBI'
  },
  {
    id: 'BOE-A-2018-16673',
    corto: 'LO 3/2018 (LOPDGDD)',
    completo: 'Ley Orgánica 3/2018, de 5 de diciembre, de Protección de Datos Personales y garantía de los derechos digitales'
  },
  {
    id: 'BOE-A-2021-5032',
    corto: 'RD 203/2021 (Sector Público Electrónico)',
    completo: 'Real Decreto 203/2021, de 30 de marzo, Reglamento de actuación y funcionamiento del sector público por medios electrónicos'
  }

  /*
   * Otras normas del Bloque I (comprobar su id BOE-A-XXXX-XXXXX en boe.es/datosabiertos):
   * - Ley 19/2013 (Transparencia, acceso a la información pública y buen gobierno) — Tema I.4
   * - Ley 50/1997 (del Gobierno) — Tema I.3
   * - LO 1/2004 (Medidas de protección integral contra la violencia de género) — Tema I.5
   * - RDL 1/2013 (Ley General de derechos de las personas con discapacidad) — Tema I.5
   * - Ley 6/2020 (Servicios electrónicos de confianza) y normativa DNIe — Tema I.6
   * - RD 311/2022 (Esquema Nacional de Seguridad - ENS) — Tema I.8
   * - RD 4/2010 (Esquema Nacional de Interoperabilidad - ENI) — Tema I.8
   * - Fuentes no-BOE (para cargar como apuntes privados o tabla aparte):
   *   RGPD, Reglamento europeo de IA, Guías CCN-STIC 800, NTI y Agenda 2030/Digital.
   */
];



const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  isArray: (name) => ['bloque', 'version', 'p'].includes(name)
});

function extraerTexto(nodo: any): string {
  if (!nodo) return '';
  if (typeof nodo === 'string' || typeof nodo === 'number') return String(nodo);
  if (Array.isArray(nodo)) return nodo.map(extraerTexto).filter(Boolean).join('\n');
  if (typeof nodo === 'object') {
    const partes: string[] = [];
    if (nodo['#text']) partes.push(String(nodo['#text']));
    for (const [clave, valor] of Object.entries(nodo)) {
      if (!clave.startsWith('@_') && clave !== '#text') {
        partes.push(extraerTexto(valor));
      }
    }
    return partes.filter(Boolean).join('\n');
  }
  return '';
}

async function ingestarLey(ley: { id: string; corto: string; completo: string }) {
  const url = `https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/${ley.id}/texto`;
  console.log(`⏳ Descargando ${ley.corto} (${ley.id})...`);

  const res = await fetch(url, {
    headers: { Accept: 'application/xml' }
  });

  if (!res.ok) {
    throw new Error(`Error HTTP ${res.status} al descargar ${ley.id}`);
  }

  const xml = await res.text();
  const parsed = parser.parse(xml);
  const bloques = parsed?.response?.data?.texto?.bloque ?? [];

  const articulos: { numero: string; titulo: string; contenido: string; boe_bloque_id: string }[] = [];

  for (const bloque of bloques) {
    if (bloque['@_tipo'] !== 'precepto') continue;

    const versiones = bloque.version ?? [];
    if (versiones.length === 0) continue;

    // Tomamos la versión más reciente (última del array)
    const ultimaVersion = versiones[versiones.length - 1];
    const textoLimpio = extraerTexto(ultimaVersion)
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!textoLimpio) continue;

    const tituloBloque = String(bloque['@_titulo'] || '').trim();
    articulos.push({
      numero: tituloBloque || String(bloque['@_id'] || 'Sin número'),
      titulo: tituloBloque,
      contenido: textoLimpio,
      boe_bloque_id: String(bloque['@_id'] || '')
    });
  }

  const guardar = db.transaction(() => {
    db.prepare(`
      INSERT OR REPLACE INTO leyes (id, nombre_corto, nombre_completo, fecha_consolidacion)
      VALUES (?, ?, ?, ?)
    `).run(ley.id, ley.corto, ley.completo, new Date().toISOString().slice(0, 10));

    db.prepare('DELETE FROM leyes_articulos WHERE ley_id = ?').run(ley.id);

    const insertArt = db.prepare(`
      INSERT INTO leyes_articulos (ley_id, numero_articulo, titulo, contenido, boe_bloque_id)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const art of articulos) {
      insertArt.run(ley.id, art.numero, art.titulo, art.contenido, art.boe_bloque_id);
    }
  });

  guardar();
  console.log(`✅ ${ley.corto}: ${articulos.length} artículos indexados.`);
}

async function main() {
  for (const ley of LEYES_OBJETIVO) {
    await ingestarLey(ley);
  }

  // Reconstruir el índice FTS5 para búsquedas instantáneas
  db.exec(`INSERT INTO leyes_articulos_fts(leyes_articulos_fts) VALUES('rebuild');`);

  // Prueba rápida de búsqueda FTS5
  const prueba = db.prepare(`
    SELECT l.nombre_corto, a.numero_articulo, substr(a.contenido, 1, 120) AS extracto
    FROM leyes_articulos_fts fts
    JOIN leyes_articulos a ON a.id = fts.rowid
    JOIN leyes l ON l.id = a.ley_id
    WHERE leyes_articulos_fts MATCH 'silencio administrativo'
    LIMIT 3
  `).all();

  console.log('\n🔎 Prueba FTS5 ("silencio administrativo"):');
  console.table(prueba);
}

main().catch((err) => {
  console.error('❌ Error en la ingesta:', err);
  process.exit(1);
});
