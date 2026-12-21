export type RespuestaLetra = 'A' | 'B' | 'C' | 'D' | null;

const IS_STATIC = import.meta.env.VITE_STATIC_MODE === 'true';
const FSRS_STORAGE_KEY = 'opocore-tai-fsrs-v1';
const APUNTES_STORAGE_KEY = 'opocore-tai-apuntes-v1';

interface StaticTema {
  id: number;
  bloque: string;
  numero: number;
  titulo: string;
}

interface StaticArticulo {
  id: number;
  ley_id: string;
  boe_bloque_id: string;
  nombre_corto: string;
  numero_articulo: string;
  contenido: string;
  url_boe: string;
}

interface StaticSupuesto {
  id: number;
  codigo: string;
  titulo: string;
  bloques: string[];
  enunciado: string;
}

interface StaticPregunta {
  id: number;
  tema_id: number;
  supuesto_id: number | null;
  articulo_id: number | null;
  tipo: 'TEORIA' | 'SUPUESTO';
  enunciado: string;
  opcion_a: string;
  opcion_b: string;
  opcion_c: string;
  opcion_d: string;
  correcta: 'A' | 'B' | 'C' | 'D';
  explicacion: string | null;
}

interface StaticDataset {
  convocatoria: Record<string, unknown>;
  temas: StaticTema[];
  articulos: StaticArticulo[];
  supuestos: StaticSupuesto[];
  preguntas: StaticPregunta[];
}

interface EstadoFSRS {
  estabilidad: number;
  dificultad: number;
  repeticiones: number;
  fallos: number;
  proxima_revision: string;
}

interface ApunteLocal {
  id: number;
  tema_id: number | null;
  titulo: string;
  contenido: string;
  origen_archivo: string | null;
  created_at: string;
}

let staticDataPromise: Promise<StaticDataset> | null = null;

function loadStaticData(): Promise<StaticDataset> {
  if (!staticDataPromise) {
    const url = `${import.meta.env.BASE_URL}data/tai-1188.json`;
    staticDataPromise = fetch(url).then((res) => {
      if (!res.ok) throw new Error('Error cargando datos estáticos TAI 1188');
      return res.json() as Promise<StaticDataset>;
    });
  }
  return staticDataPromise;
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Almacenamiento lleno o bloqueado por el navegador
  }
}

function toSqliteUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

function actualizarFsrsLocal(
  mapa: Record<number, EstadoFSRS>,
  preguntaId: number,
  acierto: boolean
): void {
  const actual: EstadoFSRS = mapa[preguntaId] || {
    estabilidad: 0,
    dificultad: 5,
    repeticiones: 0,
    fallos: 0,
    proxima_revision: toSqliteUtc(Date.now())
  };

  let { estabilidad, dificultad, repeticiones, fallos } = actual;
  if (!acierto) {
    fallos += 1;
    repeticiones = 0;
    estabilidad = 0.5;
    dificultad = Math.min(10, Number((dificultad + 1.2).toFixed(2)));
  } else {
    repeticiones += 1;
    estabilidad =
      repeticiones === 1 ? 2 : Math.max(1, Number((estabilidad * 2.1).toFixed(2)));
    dificultad = Math.min(10, Math.max(1, Number((dificultad - 0.2).toFixed(2))));
  }

  mapa[preguntaId] = {
    estabilidad,
    dificultad,
    repeticiones,
    fallos,
    proxima_revision: toSqliteUtc(Date.now() + estabilidad * 24 * 60 * 60 * 1000)
  };
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function crearExtractoResaltado(contenido: string, query: string): string {
  const limpio = contenido.slice(0, 260);
  const qEscapada = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!qEscapada) return limpio;
  return limpio.replace(new RegExp(qEscapada, 'gi'), (m) => `<mark>${m}</mark>`);
}

function calcularDirecta(aciertos: number, errores: number, divisor = 3): number {
  return Math.max(0, Number((aciertos - errores / divisor).toFixed(4)));
}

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

function shuffle<T>(arr: T[]): T[] {
  const copia = [...arr];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export async function getConvocatoria(id = 'age-tai-1188-2026') {
  if (IS_STATIC) {
    const data = await loadStaticData();
    return { ...data.convocatoria, temas: data.temas };
  }
  const res = await fetch(`/api/convocatorias/${id}`);
  if (!res.ok) throw new Error('Error cargando convocatoria');
  return res.json();
}

export async function buscarBOE(q: string) {
  if (IS_STATIC) {
    const data = await loadStaticData();
    const qNorm = normalizar(q.trim());
    const resultados = data.articulos
      .filter((a) => {
        const haystack = normalizar(`${a.nombre_corto} ${a.numero_articulo} ${a.contenido}`);
        return haystack.includes(qNorm);
      })
      .map((a) => ({
        ...a,
        extracto: crearExtractoResaltado(a.contenido, q)
      }));
    return { query: q, total: resultados.length, resultados };
  }
  const res = await fetch(`/api/boe/buscar?q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error('Error buscando en el BOE');
  return res.json();
}

export async function generarSimulacro(modo: 'fsrs' | 'convocatoria' = 'fsrs', limit = 10) {
  if (IS_STATIC) {
    const data = await loadStaticData();
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const temasById = new Map(data.temas.map((t) => [t.id, t]));
    const artById = new Map(data.articulos.map((a) => [a.id, a]));
    const ahora = toSqliteUtc(Date.now());

    let candidatas = [...data.preguntas];
    if (modo === 'fsrs') {
      candidatas = shuffle(candidatas)
        .filter((p) => {
          const estado = fsrsMap[p.id];
          return !estado || estado.proxima_revision <= ahora;
        })
        .sort((a, b) => {
          const fa = fsrsMap[a.id];
          const fb = fsrsMap[b.id];
          if (Boolean(fa) !== Boolean(fb)) return fa ? -1 : 1;
          if (fa && fb) return fa.proxima_revision.localeCompare(fb.proxima_revision);
          return 0;
        });
    } else {
      candidatas = shuffle(candidatas);
    }

    const preguntas = candidatas.slice(0, limit).map((p) => {
      const tema = temasById.get(p.tema_id);
      const art = p.articulo_id ? artById.get(p.articulo_id) : undefined;
      return {
        id: p.id,
        tema_id: p.tema_id,
        tipo: p.tipo,
        enunciado: p.enunciado,
        opcion_a: p.opcion_a,
        opcion_b: p.opcion_b,
        opcion_c: p.opcion_c,
        opcion_d: p.opcion_d,
        bloque: tema?.bloque ?? '',
        tema_numero: tema?.numero ?? 0,
        tema_titulo: tema?.titulo ?? '',
        numero_articulo: art?.numero_articulo ?? null,
        ley_nombre: art?.nombre_corto ?? null,
        fallos_previos: fsrsMap[p.id]?.fallos ?? 0
      };
    });

    return { modo, total: preguntas.length, preguntas };
  }

  const res = await fetch(`/api/simulacros/generar?modo=${modo}&limit=${limit}`);
  if (!res.ok) throw new Error('Error generando simulacro');
  return res.json();
}

export async function corregirSimulacro(
  respuestas: { pregunta_id: number; respuesta: RespuestaLetra }[],
  corteDirectoPct = 0.3
) {
  if (IS_STATIC) {
    const data = await loadStaticData();
    const pregById = new Map(data.preguntas.map((p) => [p.id, p]));
    const artById = new Map(data.articulos.map((a) => [a.id, a]));
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const pct = Math.min(0.99, Math.max(0.3, corteDirectoPct));

    let aciertos = 0;
    let errores = 0;
    let enBlanco = 0;

    const detalle = respuestas
      .map((item) => {
        const p = pregById.get(item.pregunta_id);
        if (!p) return null;
        const art = p.articulo_id ? artById.get(p.articulo_id) : undefined;
        const esBlanco = !item.respuesta;
        const esCorrecta = !esBlanco && item.respuesta === p.correcta;

        if (esBlanco) enBlanco++;
        else if (esCorrecta) aciertos++;
        else errores++;

        if (!esBlanco) {
          actualizarFsrsLocal(fsrsMap, p.id, esCorrecta);
        }

        return {
          pregunta_id: p.id,
          enunciado: p.enunciado,
          tu_respuesta: item.respuesta,
          correcta: p.correcta,
          resultado: esBlanco ? 'BLANCO' : esCorrecta ? 'ACIERTO' : 'ERROR',
          explicacion: p.explicacion,
          referencia_boe: art ? `${art.nombre_corto} - ${art.numero_articulo}` : null
        };
      })
      .filter(Boolean);

    writeJsonStorage(FSRS_STORAGE_KEY, fsrsMap);

    const total = aciertos + errores + enBlanco;
    const puntuacionDirecta = calcularDirecta(aciertos, errores, 3);
    const notaSobre50 = transformarNotaSobre50(puntuacionDirecta, total, pct);

    return {
      resumen: {
        total,
        aciertos,
        errores,
        en_blanco: enBlanco,
        penalizacion_aplicada: '1/3',
        corte_directo_pct_aplicado: Math.round(pct * 100),
        puntuacion_directa: puntuacionDirecta,
        nota_sobre_50: notaSobre50,
        aprobado_corte_25: notaSobre50 >= 25
      },
      detalle
    };
  }

  const res = await fetch('/api/simulacros/corregir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      penalizacion_divisor: 3,
      corte_directo_pct: corteDirectoPct,
      respuestas
    })
  });
  if (!res.ok) throw new Error('Error corrigiendo simulacro');
  return res.json();
}

export async function listarApuntes() {
  if (IS_STATIC) {
    const lista = readJsonStorage<ApunteLocal[]>(APUNTES_STORAGE_KEY, []);
    return lista.map((a) => ({
      ...a,
      extracto: a.contenido.slice(0, 180),
      bloque: null,
      tema_numero: null,
      tema_titulo: null
    }));
  }
  const res = await fetch('/api/apuntes');
  if (!res.ok) throw new Error('Error cargando apuntes');
  return res.json();
}

export async function crearApunte(data: { titulo: string; tema_id?: number | null; contenido: string }) {
  if (IS_STATIC) {
    const lista = readJsonStorage<ApunteLocal[]>(APUNTES_STORAGE_KEY, []);
    const nuevo: ApunteLocal = {
      id: Date.now(),
      tema_id: data.tema_id ?? null,
      titulo: data.titulo.trim(),
      contenido: data.contenido.trim(),
      origen_archivo: null,
      created_at: toSqliteUtc(Date.now())
    };
    writeJsonStorage(APUNTES_STORAGE_KEY, [nuevo, ...lista]);
    return {
      id: nuevo.id,
      titulo: nuevo.titulo,
      tema_id: nuevo.tema_id,
      origen_archivo: null
    };
  }
  const res = await fetch('/api/apuntes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error('Error guardando apunte');
  return res.json();
}

export async function cruzarApunteBOE(id: number) {
  if (IS_STATIC) {
    const lista = readJsonStorage<ApunteLocal[]>(APUNTES_STORAGE_KEY, []);
    const apunte = lista.find((a) => a.id === id);
    if (!apunte) throw new Error('Apunte no encontrado');

    const data = await loadStaticData();
    const regexArticulos = /\bart(?:[íi]culo|\.)?\s*(\d+)/gi;
    const nums = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = regexArticulos.exec(apunte.contenido)) !== null) {
      nums.add(match[1]);
    }

    const relacionados: { id: number; nombre_corto: string; numero_articulo: string; extracto: string }[] = [];
    for (const num of nums) {
      const encontrados = data.articulos
        .filter((a) => a.numero_articulo === `Artículo ${num}` || a.numero_articulo.startsWith(`Artículo ${num}.`))
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          nombre_corto: a.nombre_corto,
          numero_articulo: a.numero_articulo,
          extracto: a.contenido.slice(0, 300)
        }));
      relacionados.push(...encontrados);
    }

    return {
      apunte_id: apunte.id,
      titulo: apunte.titulo,
      referencias_detectadas: Array.from(nums).map((n) => `Artículo ${n}`),
      articulos_boe_relacionados: relacionados
    };
  }
  const res = await fetch(`/api/apuntes/${id}/cruzar-boe`);
  if (!res.ok) throw new Error('Error cruzando apunte con el BOE');
  return res.json();
}

export async function generarCapsulaAudio(limit = 4) {
  if (IS_STATIC) {
    const data = await loadStaticData();
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const artById = new Map(data.articulos.map((a) => [a.id, a]));

    const seleccion = [...data.preguntas]
      .sort((a, b) => (fsrsMap[b.id]?.fallos ?? 0) - (fsrsMap[a.id]?.fallos ?? 0))
      .slice(0, Math.min(15, Math.max(1, limit)));

    const mapaOpciones: Record<'A' | 'B' | 'C' | 'D', 'opcion_a' | 'opcion_b' | 'opcion_c' | 'opcion_d'> = {
      A: 'opcion_a',
      B: 'opcion_b',
      C: 'opcion_c',
      D: 'opcion_d'
    };

    const bloques = seleccion.map((p, idx) => {
      const art = p.articulo_id ? artById.get(p.articulo_id) : undefined;
      const ref = art ? `Referencia oficial: ${art.nombre_corto}, ${art.numero_articulo}.` : '';
      return [
        `Pregunta ${idx + 1}. ${p.enunciado}`,
        `Respuesta correcta: ${p[mapaOpciones[p.correcta]]}`,
        p.explicacion ? `Clave de memoria: ${p.explicacion}` : '',
        ref
      ]
        .filter(Boolean)
        .join(' ');
    });

    const guion = [
      `Cápsula de repaso exprés. Cuerpo de Técnicos Auxiliares de Informática de la Administración del Estado. ${seleccion.length} puntos clave.`,
      ...bloques,
      'Fin del repaso.'
    ].join('\n\n');

    return {
      preguntas_incluidas: seleccion.length,
      archivo_mp3: null,
      guion_texto: guion,
      modo: 'solo_guion',
      aviso: 'Modo estático (GitHub Pages): el guion se genera en el navegador. Para sintetizar MP3 con Piper/FFmpeg ejecuta el backend local.'
    };
  }

  const res = await fetch('/api/audio/capsula-fallos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit })
  });
  if (!res.ok) throw new Error('Error generando cápsula de audio');
  return res.json();
}

export async function generarSimulacroOficial() {
  if (IS_STATIC) {
    const data = await loadStaticData();
    const temasById = new Map(data.temas.map((t) => [t.id, t]));

    const parte1 = shuffle(data.preguntas.filter((p) => p.tipo === 'TEORIA'))
      .slice(0, 85)
      .map((p, idx) => {
        const tema = temasById.get(p.tema_id);
        return {
          id: p.id,
          tema_id: p.tema_id,
          tipo: p.tipo,
          enunciado: p.enunciado,
          opcion_a: p.opcion_a,
          opcion_b: p.opcion_b,
          opcion_c: p.opcion_c,
          opcion_d: p.opcion_d,
          bloque: tema?.bloque ?? '',
          tema_numero: tema?.numero ?? 0,
          tema_titulo: tema?.titulo ?? '',
          orden: idx + 1,
          es_reserva: idx >= 80
        };
      });

    const supuestos = data.supuestos.map((s) => ({
      ...s,
      preguntas: data.preguntas
        .filter((p) => p.tipo === 'SUPUESTO' && p.supuesto_id === s.id)
        .slice(0, 25)
        .map((p, idx) => {
          const tema = temasById.get(p.tema_id);
          return {
            id: p.id,
            tema_id: p.tema_id,
            supuesto_id: p.supuesto_id,
            tipo: p.tipo,
            enunciado: p.enunciado,
            opcion_a: p.opcion_a,
            opcion_b: p.opcion_b,
            opcion_c: p.opcion_c,
            opcion_d: p.opcion_d,
            bloque: tema?.bloque ?? '',
            tema_numero: tema?.numero ?? 0,
            tema_titulo: tema?.titulo ?? '',
            orden: idx + 1,
            es_reserva: idx >= 20
          };
        })
    }));

    return {
      convocatoria: 'Cuerpo de Técnicos Auxiliares de Informática (1188) — Ingreso Libre',
      duracion_minutos: 120,
      penalizacion_divisor: 3,
      penalizacion_etiqueta: '-1/3',
      corte_directo_min_pct: 30,
      parte1,
      supuestos
    };
  }

  const res = await fetch('/api/simulacros/oficial-1188');
  if (!res.ok) throw new Error('Error generando simulacro oficial TAI 1188');
  return res.json();
}

export async function corregirSimulacroOficial(payload: {
  supuesto_elegido: string | null;
  corte_directo_pct?: number;
  respuestas_parte1: { pregunta_id: number; respuesta: RespuestaLetra; es_reserva?: boolean }[];
  respuestas_parte2: { pregunta_id: number; respuesta: RespuestaLetra; es_reserva?: boolean }[];
}) {
  if (IS_STATIC) {
    const data = await loadStaticData();
    const pregById = new Map(data.preguntas.map((p) => [p.id, p]));
    const supById = new Map(data.supuestos.map((s) => [s.id, s]));
    const supCodigos = new Set(data.supuestos.map((s) => s.codigo));
    const artById = new Map(data.articulos.map((a) => [a.id, a]));
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const pct = Math.min(0.99, Math.max(0.3, payload.corte_directo_pct ?? 0.3));

    const evaluarParte = (
      items: { pregunta_id: number; respuesta: RespuestaLetra; es_reserva?: boolean }[],
      codigoSupuestoEsperado?: string
    ) => {
      let aciertos = 0;
      let errores = 0;
      let enBlanco = 0;
      let totalTitulares = 0;
      const detalle: Record<string, unknown>[] = [];

      for (const item of items) {
        const p = pregById.get(item.pregunta_id);
        if (!p) continue;
        if (codigoSupuestoEsperado) {
          const sup = p.supuesto_id ? supById.get(p.supuesto_id) : undefined;
          if (sup?.codigo !== codigoSupuestoEsperado) continue;
        }

        const esBlanco = !item.respuesta;
        const esCorrecta = !esBlanco && item.respuesta === p.correcta;

        if (!item.es_reserva) {
          totalTitulares++;
          if (esBlanco) enBlanco++;
          else if (esCorrecta) aciertos++;
          else errores++;
          if (!esBlanco) {
            actualizarFsrsLocal(fsrsMap, p.id, esCorrecta);
          }
        }

        const art = p.articulo_id ? artById.get(p.articulo_id) : undefined;
        detalle.push({
          pregunta_id: p.id,
          es_reserva: Boolean(item.es_reserva),
          enunciado: p.enunciado,
          tu_respuesta: item.respuesta,
          correcta: p.correcta,
          resultado: esBlanco ? 'BLANCO' : esCorrecta ? 'ACIERTO' : 'ERROR',
          explicacion: p.explicacion,
          referencia_boe: art ? `${art.nombre_corto} - ${art.numero_articulo}` : null
        });
      }

      const puntuacionDirecta = calcularDirecta(aciertos, errores, 3);
      const notaSobre50 = transformarNotaSobre50(puntuacionDirecta, totalTitulares, pct);
      const minDirecta = Number((totalTitulares * pct).toFixed(2));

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
    };

    const eval1 = evaluarParte(payload.respuestas_parte1);
    let eval2: ReturnType<typeof evaluarParte> | null = null;
    let parte2AnuladaPorMarca = false;

    if (eval1.supera_corte_25) {
      if (!payload.supuesto_elegido || !supCodigos.has(payload.supuesto_elegido)) {
        parte2AnuladaPorMarca = true;
      } else {
        eval2 = evaluarParte(payload.respuestas_parte2, payload.supuesto_elegido);
      }
    }

    writeJsonStorage(FSRS_STORAGE_KEY, fsrsMap);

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

    return {
      apto,
      motivo,
      corte_directo_pct_aplicado: Math.round(pct * 100),
      supuesto_elegido: payload.supuesto_elegido,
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
    };
  }

  const res = await fetch('/api/simulacros/corregir-oficial', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, penalizacion_divisor: 3 })
  });
  if (!res.ok) throw new Error('Error corrigiendo simulacro oficial');
  return res.json();
}
