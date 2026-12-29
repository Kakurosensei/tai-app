export const IS_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true';

export type RespuestaLetra = 'A' | 'B' | 'C' | 'D' | null;
export type AlcanceExamen = 'completo' | 'parte1' | 'parte2';
export type BloqueCodigo = 'BLOQUE_I' | 'BLOQUE_II' | 'BLOQUE_III' | 'BLOQUE_IV';
export type EstadoCorreccion = 'TITULAR' | 'RESERVA_ACTIVADA' | 'RESERVA_NO_USADA' | 'ANULADA';

export interface TemaItem {
  id: number;
  bloque: string;
  numero: number;
  titulo: string;
}

export interface PreguntaItem {
  id: number;
  tema_id: number;
  supuesto_id: number | null;
  tipo: 'TEORIA' | 'SUPUESTO';
  enunciado: string;
  opcion_a: string;
  opcion_b: string;
  opcion_c: string;
  opcion_d: string;
  bloque: string;
  tema_numero: number;
  tema_titulo: string;
  origen: 'OFICIAL' | 'GENERADA';
  examen_oficial_id: string | null;
  numero_oficial: number | null;
  es_reserva: boolean;
  anulada: boolean;
  estado_normativo: 'VIGENTE' | 'REVISAR' | 'DEROGADA';
  numero_articulo: string | null;
  ley_nombre: string | null;
  fallos_previos: number;
  orden: number;
}

export interface ExamenOficialSupuestoResumen {
  id: number;
  codigo: string;
  titulo: string;
  bloques: string[];
  estado_normativo: string;
  total_preguntas: number;
  total_titulares: number;
  total_reserva: number;
  total_anuladas: number;
}

export interface ExamenOficialResumen {
  id: string;
  anio: number;
  turno: string;
  tipo_prueba: string;
  fecha_examen: string | null;
  titulo: string;
  plantilla_tipo: string;
  duracion_minutos: number;
  penalizacion_divisor: number;
  total_teoria: number;
  total_teoria_titulares: number;
  total_teoria_reserva: number;
  total_teoria_anuladas: number;
  total_supuestos: number;
  supuestos: ExamenOficialSupuestoResumen[];
}

export interface SupuestoResumen {
  id: number;
  codigo: string;
  titulo: string;
  bloques: string[];
  origen: 'OFICIAL' | 'GENERADA';
  examen_oficial_id: string | null;
  examen_titulo: string | null;
  examen_anio: number | null;
  estado_normativo: string;
  total_preguntas: number;
  total_titulares: number;
  total_reserva: number;
  total_anuladas: number;
}

export interface SupuestoEnSimulacro {
  id: number;
  codigo: string;
  titulo: string;
  bloques: string[];
  enunciado: string;
  estado_normativo: string;
  origen: string;
  examen_titulo: string | null;
  preguntas: PreguntaItem[];
}

export interface SimulacroStats {
  solicitadas: number;
  total: number;
  disponibles_en_banco: number;
  oficiales_incluidas: number;
  generadas_incluidas: number;
  ratio_oficial_objetivo: number;
}

export interface SimulacroOficialData {
  modo_examen: string;
  alcance: AlcanceExamen;
  examen_id: string | null;
  convocatoria: string;
  duracion_minutos: number;
  penalizacion_divisor: number;
  penalizacion_etiqueta: string;
  corte_directo_min_pct: number;
  parte1: PreguntaItem[];
  supuestos: SupuestoEnSimulacro[];
  supuesto_preseleccionado: string | null;
  stats?: SimulacroStats;
}

export interface DetalleCorreccion {
  pregunta_id: number;
  numero_oficial: number | null;
  es_reserva: boolean;
  anulada: boolean;
  estado_correccion: EstadoCorreccion;
  origen: 'OFICIAL' | 'GENERADA';
  estado_normativo: 'VIGENTE' | 'REVISAR' | 'DEROGADA';
  enunciado: string;
  tu_respuesta: RespuestaLetra;
  correcta: 'A' | 'B' | 'C' | 'D' | null;
  resultado: 'ACIERTO' | 'ERROR' | 'BLANCO' | 'ANULADA';
  explicacion: string | null;
  referencia_boe: string | null;
}

export interface EvaluacionParteResult {
  total_titulares: number;
  total_evaluadas: number;
  anuladas_titulares: number;
  reservas_activadas: number;
  aciertos: number;
  errores: number;
  en_blanco: number;
  puntuacion_directa: number;
  minimo_directo_exigido: number;
  nota_sobre_50: number;
  supera_corte_25: boolean;
  detalle: DetalleCorreccion[];
}

export interface CorreccionOficialResult {
  alcance: AlcanceExamen;
  escala_maxima: number;
  apto: boolean;
  motivo: string;
  corte_directo_pct_aplicado: number;
  supuesto_elegido: string | null;
  parte2_anulada_por_marca: boolean;
  nota_final_sobre_100: number;
  parte1: EvaluacionParteResult | null;
  parte2: EvaluacionParteResult | null;
  criterios_desempate: {
    puntuacion_directa_p2: number;
    aciertos_p2: number;
    aciertos_p1: number;
    errores_p2: number;
    errores_p1: number;
  } | null;
}

export interface CorregirOficialPayload {
  alcance?: AlcanceExamen;
  supuesto_elegido: string | null;
  corte_directo_pct?: number;
  respuestas_parte1: { pregunta_id: number; respuesta: RespuestaLetra; es_reserva?: boolean }[];
  respuestas_parte2: { pregunta_id: number; respuesta: RespuestaLetra; es_reserva?: boolean }[];
}

// ---------------------------------------------------------------------------
// Tipos y helpers internos para modo estático (GitHub Pages)
// ---------------------------------------------------------------------------

const FSRS_STORAGE_KEY = 'opocore-tai-fsrs-v1';
const APUNTES_STORAGE_KEY = 'opocore-tai-apuntes-v1';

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
  convocatoria: { codigo: string; nombre: string; [key: string]: unknown };
  temas: TemaItem[];
  articulos: StaticArticulo[];
  supuestos: StaticSupuesto[];
  preguntas: StaticPregunta[];
}

interface StaticIndexEntry {
  id: string;
  anio: number;
  turno: string;
  tipo_prueba: string;
  fecha_examen: string | null;
  titulo: string;
  plantilla_tipo: string;
  duracion_minutos: number;
  archivo: string;
  total_teoria?: number;
  total_supuestos?: number;
}

interface StaticRawPregunta {
  numero_oficial?: number;
  es_reserva?: boolean;
  anulada?: boolean;
  estado_normativo?: 'VIGENTE' | 'REVISAR' | 'DEROGADA';
  bloque: string;
  tema_numero: number;
  enunciado: string;
  opcion_a: string;
  opcion_b: string;
  opcion_c: string;
  opcion_d: string;
  correcta: 'A' | 'B' | 'C' | 'D';
  explicacion?: string | null;
}

interface StaticRawSupuesto {
  codigo: string;
  titulo: string;
  bloques?: string[];
  estado_normativo?: string;
  enunciado: string;
  preguntas?: StaticRawPregunta[];
}

interface StaticRawExamen {
  parte1?: StaticRawPregunta[];
  teoria?: StaticRawPregunta[];
  preguntas_parte1?: StaticRawPregunta[];
  preguntas_teoria?: StaticRawPregunta[];
  supuestos?: StaticRawSupuesto[];
}

interface PreguntaInterna {
  id: number;
  tema_id: number;
  supuesto_id: number | null;
  articulo_id: number | null;
  supuesto_codigo: string | null;
  tipo: 'TEORIA' | 'SUPUESTO';
  enunciado: string;
  opcion_a: string;
  opcion_b: string;
  opcion_c: string;
  opcion_d: string;
  correcta: 'A' | 'B' | 'C' | 'D';
  explicacion: string | null;
  bloque: string;
  tema_numero: number;
  tema_titulo: string;
  origen: 'OFICIAL' | 'GENERADA';
  examen_oficial_id: string | null;
  numero_oficial: number | null;
  es_reserva: boolean;
  anulada: boolean;
  estado_normativo: 'VIGENTE' | 'REVISAR' | 'DEROGADA';
  numero_articulo: string | null;
  ley_nombre: string | null;
}

interface SupuestoInterno {
  id: number;
  codigo: string;
  titulo: string;
  bloques: string[];
  enunciado: string;
  origen: 'OFICIAL' | 'GENERADA';
  examen_oficial_id: string | null;
  examen_titulo: string | null;
  examen_anio: number | null;
  estado_normativo: string;
  preguntas: PreguntaInterna[];
}

interface BancoStatic {
  convocatoria: { codigo: string; nombre: string; [key: string]: unknown };
  temas: TemaItem[];
  articulos: StaticArticulo[];
  examenesIndex: StaticIndexEntry[];
  preguntas: PreguntaInterna[];
  supuestos: SupuestoInterno[];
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

let bancoStaticPromise: Promise<BancoStatic> | null = null;

function cargarBancoStatic(): Promise<BancoStatic> {
  if (!bancoStaticPromise) {
    bancoStaticPromise = (async (): Promise<BancoStatic> => {
      const base = import.meta.env.BASE_URL;
      const resBase = await fetch(`${base}data/tai-1188.json`);
      if (!resBase.ok) throw new Error('Error cargando datos estáticos TAI 1188');
      const data = (await resBase.json()) as StaticDataset;

      const temasById = new Map<number, TemaItem>(data.temas.map((t) => [t.id, t]));
      const temaByKey = new Map<string, TemaItem>(
        data.temas.map((t) => [`${t.bloque}::${t.numero}`, t])
      );
      const artById = new Map<number, StaticArticulo>(data.articulos.map((a) => [a.id, a]));
      const supDemoById = new Map<number, StaticSupuesto>(data.supuestos.map((s) => [s.id, s]));

      const preguntas: PreguntaInterna[] = data.preguntas.map((p) => {
        const tema = temasById.get(p.tema_id);
        const art = p.articulo_id != null ? artById.get(p.articulo_id) : undefined;
        const sup = p.supuesto_id != null ? supDemoById.get(p.supuesto_id) : undefined;
        return {
          id: p.id,
          tema_id: p.tema_id,
          supuesto_id: p.supuesto_id,
          articulo_id: p.articulo_id,
          supuesto_codigo: sup?.codigo ?? null,
          tipo: p.tipo,
          enunciado: p.enunciado,
          opcion_a: p.opcion_a,
          opcion_b: p.opcion_b,
          opcion_c: p.opcion_c,
          opcion_d: p.opcion_d,
          correcta: p.correcta,
          explicacion: p.explicacion,
          bloque: tema?.bloque ?? '',
          tema_numero: tema?.numero ?? 0,
          tema_titulo: tema?.titulo ?? '',
          origen: 'GENERADA',
          examen_oficial_id: null,
          numero_oficial: null,
          es_reserva: false,
          anulada: false,
          estado_normativo: 'VIGENTE',
          numero_articulo: art?.numero_articulo ?? null,
          ley_nombre: art?.nombre_corto ?? null
        };
      });

      const supuestos: SupuestoInterno[] = data.supuestos.map((s) => ({
        id: s.id,
        codigo: s.codigo,
        titulo: s.titulo,
        bloques: Array.isArray(s.bloques) ? s.bloques.map(String) : [],
        enunciado: s.enunciado,
        origen: 'GENERADA',
        examen_oficial_id: null,
        examen_titulo: null,
        examen_anio: null,
        estado_normativo: 'VIGENTE',
        preguntas: preguntas.filter((p) => p.tipo === 'SUPUESTO' && p.supuesto_id === s.id)
      }));

      let examenesIndex: StaticIndexEntry[] = [];
      try {
        const resIdx = await fetch(`${base}data/examenes/index.json`);
        if (resIdx.ok) {
          examenesIndex = (await resIdx.json()) as StaticIndexEntry[];
        }
      } catch {
        examenesIndex = [];
      }

      for (let exIdx = 0; exIdx < examenesIndex.length; exIdx++) {
        const entry = examenesIndex[exIdx];
        try {
          const resEx = await fetch(`${base}data/examenes/${entry.archivo}`);
          if (!resEx.ok) continue;
          const rawEx = (await resEx.json()) as StaticRawExamen;
          const rawP1 =
            rawEx.parte1 ?? rawEx.teoria ?? rawEx.preguntas_parte1 ?? rawEx.preguntas_teoria ?? [];

          rawP1.forEach((rp, idx) => {
            const tema = temaByKey.get(`${rp.bloque}::${rp.tema_numero}`);
            preguntas.push({
              id: 1_000_000 + exIdx * 10_000 + idx + 1,
              tema_id: tema?.id ?? 0,
              supuesto_id: null,
              articulo_id: null,
              supuesto_codigo: null,
              tipo: 'TEORIA',
              enunciado: rp.enunciado,
              opcion_a: rp.opcion_a,
              opcion_b: rp.opcion_b,
              opcion_c: rp.opcion_c,
              opcion_d: rp.opcion_d,
              correcta: rp.correcta,
              explicacion: rp.explicacion ?? null,
              bloque: rp.bloque,
              tema_numero: rp.tema_numero,
              tema_titulo: tema?.titulo ?? '',
              origen: 'OFICIAL',
              examen_oficial_id: entry.id,
              numero_oficial: rp.numero_oficial ?? idx + 1,
              es_reserva: Boolean(rp.es_reserva),
              anulada: Boolean(rp.anulada),
              estado_normativo: rp.estado_normativo ?? 'VIGENTE',
              numero_articulo: null,
              ley_nombre: null
            });
          });

          (rawEx.supuestos ?? []).forEach((rs, sIdx) => {
            const supId = 1_000 + exIdx * 100 + sIdx + 1;
            const pregSup: PreguntaInterna[] = (rs.preguntas ?? []).map((rp, idx) => {
              const tema = temaByKey.get(`${rp.bloque}::${rp.tema_numero}`);
              const pi: PreguntaInterna = {
                id: 2_000_000 + exIdx * 10_000 + sIdx * 100 + idx + 1,
                tema_id: tema?.id ?? 0,
                supuesto_id: supId,
                articulo_id: null,
                supuesto_codigo: rs.codigo,
                tipo: 'SUPUESTO',
                enunciado: rp.enunciado,
                opcion_a: rp.opcion_a,
                opcion_b: rp.opcion_b,
                opcion_c: rp.opcion_c,
                opcion_d: rp.opcion_d,
                correcta: rp.correcta,
                explicacion: rp.explicacion ?? null,
                bloque: rp.bloque,
                tema_numero: rp.tema_numero,
                tema_titulo: tema?.titulo ?? '',
                origen: 'OFICIAL',
                examen_oficial_id: entry.id,
                numero_oficial: rp.numero_oficial ?? idx + 1,
                es_reserva: Boolean(rp.es_reserva),
                anulada: Boolean(rp.anulada),
                estado_normativo: rp.estado_normativo ?? 'VIGENTE',
                numero_articulo: null,
                ley_nombre: null
              };
              preguntas.push(pi);
              return pi;
            });

            supuestos.push({
              id: supId,
              codigo: rs.codigo,
              titulo: rs.titulo,
              bloques: Array.isArray(rs.bloques) ? rs.bloques.map(String) : [],
              enunciado: rs.enunciado,
              origen: 'OFICIAL',
              examen_oficial_id: entry.id,
              examen_titulo: entry.titulo,
              examen_anio: entry.anio,
              estado_normativo: rs.estado_normativo ?? 'VIGENTE',
              preguntas: pregSup
            });
          });
        } catch {
          // Continuar con el resto de exámenes si uno falla al leer
        }
      }

      return {
        convocatoria: data.convocatoria,
        temas: data.temas,
        articulos: data.articulos,
        examenesIndex,
        preguntas,
        supuestos
      };
    })();
  }
  return bancoStaticPromise;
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

function coincideEspecialidad(bloques: string[], especialidad: string): boolean {
  if (especialidad === 'II_III') return bloques.includes('BLOQUE_III');
  if (especialidad === 'II_IV') return bloques.includes('BLOQUE_IV');
  return true;
}

function toPreguntaItem(
  p: PreguntaInterna,
  orden: number,
  fallosPrevios = 0,
  esReservaOverride?: boolean
): PreguntaItem {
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
    bloque: p.bloque,
    tema_numero: p.tema_numero,
    tema_titulo: p.tema_titulo,
    origen: p.origen,
    examen_oficial_id: p.examen_oficial_id,
    numero_oficial: p.numero_oficial,
    es_reserva: esReservaOverride !== undefined ? esReservaOverride : p.es_reserva,
    anulada: p.anulada,
    estado_normativo: p.estado_normativo,
    numero_articulo: p.numero_articulo,
    ley_nombre: p.ley_nombre,
    fallos_previos: fallosPrevios,
    orden
  };
}

function evaluarParteStatic(
  items: { pregunta_id: number; respuesta: RespuestaLetra; es_reserva?: boolean }[],
  pregById: Map<number, PreguntaInterna>,
  fsrsMap: Record<number, EstadoFSRS>,
  divisor: number,
  pctAplicado: number,
  codigoSupuestoEsperado?: string
): EvaluacionParteResult {
  const resueltos: {
    item: { pregunta_id: number; respuesta: RespuestaLetra; es_reserva?: boolean };
    p: PreguntaInterna;
    idx: number;
    esReserva: boolean;
  }[] = [];

  items.forEach((item, idx) => {
    const p = pregById.get(item.pregunta_id);
    if (!p) return;
    if (codigoSupuestoEsperado && p.supuesto_codigo !== codigoSupuestoEsperado) return;
    resueltos.push({ item, p, idx, esReserva: Boolean(item.es_reserva ?? p.es_reserva) });
  });

  const ordenNum = (
    a: { p: PreguntaInterna; idx: number },
    b: { p: PreguntaInterna; idx: number }
  ) => (a.p.numero_oficial ?? a.idx + 1) - (b.p.numero_oficial ?? b.idx + 1);

  const titulares = resueltos.filter((r) => !r.esReserva).sort(ordenNum);
  const reservas = resueltos.filter((r) => r.esReserva).sort(ordenNum);

  const anuladasTitulares = titulares.filter((r) => r.p.anulada).length;
  let reservasActivadas = 0;
  let aciertos = 0;
  let errores = 0;
  let enBlanco = 0;
  let totalEvaluadas = 0;
  const detalle: DetalleCorreccion[] = [];

  const procesar = (
    entry: {
      item: { pregunta_id: number; respuesta: RespuestaLetra };
      p: PreguntaInterna;
      esReserva: boolean;
    },
    estadoCorreccion: EstadoCorreccion
  ) => {
    const { item, p, esReserva } = entry;
    const esAnulada = p.anulada;
    const esBlanco = !item.respuesta;
    const esCorrecta = !esAnulada && !esBlanco && item.respuesta === p.correcta;
    const computa = estadoCorreccion === 'TITULAR' || estadoCorreccion === 'RESERVA_ACTIVADA';

    if (computa) {
      totalEvaluadas++;
      if (esBlanco) enBlanco++;
      else if (esCorrecta) aciertos++;
      else errores++;
    }

    if (!esAnulada && !esBlanco) {
      actualizarFsrsLocal(fsrsMap, p.id, esCorrecta);
    }

    detalle.push({
      pregunta_id: p.id,
      numero_oficial: p.numero_oficial,
      es_reserva: esReserva,
      anulada: esAnulada,
      estado_correccion: estadoCorreccion,
      origen: p.origen,
      estado_normativo: p.estado_normativo,
      enunciado: p.enunciado,
      tu_respuesta: item.respuesta,
      correcta: esAnulada ? null : p.correcta,
      resultado: esAnulada ? 'ANULADA' : esBlanco ? 'BLANCO' : esCorrecta ? 'ACIERTO' : 'ERROR',
      explicacion: p.explicacion,
      referencia_boe: p.ley_nombre ? `${p.ley_nombre} - ${p.numero_articulo}` : null
    });
  };

  for (const t of titulares) {
    procesar(t, t.p.anulada ? 'ANULADA' : 'TITULAR');
  }
  for (const r of reservas) {
    if (r.p.anulada) {
      procesar(r, 'ANULADA');
    } else if (reservasActivadas < anuladasTitulares) {
      reservasActivadas++;
      procesar(r, 'RESERVA_ACTIVADA');
    } else {
      procesar(r, 'RESERVA_NO_USADA');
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
// API pública
// ---------------------------------------------------------------------------

export async function getConvocatoria(id = 'age-tai-1188-2026'): Promise<{
  codigo: string;
  nombre: string;
  temas?: TemaItem[];
  [key: string]: unknown;
}> {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    return { ...banco.convocatoria, temas: banco.temas };
  }
  const res = await fetch(`/api/convocatorias/${id}`);
  if (!res.ok) throw new Error('Error cargando convocatoria');
  return res.json() as Promise<{
    codigo: string;
    nombre: string;
    temas?: TemaItem[];
    [key: string]: unknown;
  }>;
}

export async function buscarBOE(q: string) {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const qNorm = normalizar(q.trim());
    const resultados = banco.articulos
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

export async function generarSimulacro(
  modo: 'fsrs' | 'tema' | 'convocatoria' = 'fsrs',
  limit = 10,
  temaId?: number | null
) {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const ahora = toSqliteUtc(Date.now());

    let candidatas = banco.preguntas.filter(
      (p) => !p.anulada && p.estado_normativo !== 'DEROGADA'
    );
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
    } else if (modo === 'tema' && temaId) {
      candidatas = shuffle(candidatas.filter((p) => p.tema_id === temaId));
    } else {
      candidatas = shuffle(candidatas);
    }

    const preguntas = candidatas
      .slice(0, limit)
      .map((p, idx) => toPreguntaItem(p, idx + 1, fsrsMap[p.id]?.fallos ?? 0));

    return { modo, total: preguntas.length, preguntas };
  }

  const qs = new URLSearchParams({ modo, limit: String(limit) });
  if (temaId != null) qs.set('temaId', String(temaId));
  const res = await fetch(`/api/simulacros/generar?${qs.toString()}`);
  if (!res.ok) throw new Error('Error generando simulacro');
  return res.json();
}

export async function corregirSimulacro(
  respuestas: { pregunta_id: number; respuesta: RespuestaLetra }[],
  corteDirectoPct = 0.3
) {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const pregById = new Map<number, PreguntaInterna>(banco.preguntas.map((p) => [p.id, p]));
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const pct = Math.min(0.99, Math.max(0.3, corteDirectoPct));

    const ev = evaluarParteStatic(respuestas, pregById, fsrsMap, 3, pct);
    writeJsonStorage(FSRS_STORAGE_KEY, fsrsMap);

    return {
      resumen: {
        total: ev.total_evaluadas,
        aciertos: ev.aciertos,
        errores: ev.errores,
        en_blanco: ev.en_blanco,
        penalizacion_aplicada: '1/3',
        corte_directo_pct_aplicado: Math.round(pct * 100),
        puntuacion_directa: ev.puntuacion_directa,
        nota_sobre_50: ev.nota_sobre_50,
        aprobado_corte_25: ev.supera_corte_25
      },
      detalle: ev.detalle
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
  if (IS_STATIC_MODE) {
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
  if (IS_STATIC_MODE) {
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
  if (IS_STATIC_MODE) {
    const lista = readJsonStorage<ApunteLocal[]>(APUNTES_STORAGE_KEY, []);
    const apunte = lista.find((a) => a.id === id);
    if (!apunte) throw new Error('Apunte no encontrado');

    const banco = await cargarBancoStatic();
    const regexArticulos = /\bart(?:[íi]culo|\.)?\s*(\d+)/gi;
    const nums = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = regexArticulos.exec(apunte.contenido)) !== null) {
      nums.add(match[1]);
    }

    const relacionados: { id: number; nombre_corto: string; numero_articulo: string; extracto: string }[] = [];
    for (const num of nums) {
      const encontrados = banco.articulos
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
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const seleccion = [...banco.preguntas]
      .sort((a, b) => (fsrsMap[b.id]?.fallos ?? 0) - (fsrsMap[a.id]?.fallos ?? 0))
      .slice(0, Math.min(15, Math.max(1, limit)));

    const mapaOpciones: Record<'A' | 'B' | 'C' | 'D', 'opcion_a' | 'opcion_b' | 'opcion_c' | 'opcion_d'> = {
      A: 'opcion_a',
      B: 'opcion_b',
      C: 'opcion_c',
      D: 'opcion_d'
    };

    const bloques = seleccion.map((p, idx) => {
      const ref = p.ley_nombre && p.numero_articulo
        ? `Referencia oficial: ${p.ley_nombre}, ${p.numero_articulo}.`
        : '';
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
      aviso: 'Modo estático (GitHub Pages): el guion se genera en el navegador. Para sintetizar MP3 con Piper/FFmpeg usa el servidor backend.'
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

export async function listarExamenesOficiales(): Promise<ExamenOficialResumen[]> {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    return [...banco.examenesIndex]
      .sort((a, b) => b.anio - a.anio || b.tipo_prueba.localeCompare(a.tipo_prueba) || a.id.localeCompare(b.id))
      .map((ex) => {
        const pTeoria = banco.preguntas.filter((p) => p.examen_oficial_id === ex.id && p.tipo === 'TEORIA');
        const sups: ExamenOficialSupuestoResumen[] = banco.supuestos
          .filter((s) => s.examen_oficial_id === ex.id)
          .sort((a, b) => a.codigo.localeCompare(b.codigo))
          .map((s) => ({
            id: s.id,
            codigo: s.codigo,
            titulo: s.titulo,
            bloques: s.bloques,
            estado_normativo: s.estado_normativo,
            total_preguntas: s.preguntas.length,
            total_titulares: s.preguntas.filter((p) => !p.es_reserva).length,
            total_reserva: s.preguntas.filter((p) => p.es_reserva).length,
            total_anuladas: s.preguntas.filter((p) => p.anulada).length
          }));

        return {
          id: ex.id,
          anio: ex.anio,
          turno: ex.turno,
          tipo_prueba: ex.tipo_prueba,
          fecha_examen: ex.fecha_examen,
          titulo: ex.titulo,
          plantilla_tipo: ex.plantilla_tipo,
          duracion_minutos: ex.duracion_minutos || 120,
          penalizacion_divisor: 3,
          total_teoria: pTeoria.length,
          total_teoria_titulares: pTeoria.filter((p) => !p.es_reserva).length,
          total_teoria_reserva: pTeoria.filter((p) => p.es_reserva).length,
          total_teoria_anuladas: pTeoria.filter((p) => p.anulada).length,
          total_supuestos: sups.length,
          supuestos: sups
        };
      });
  }

  const res = await fetch('/api/simulacros/examenes-oficiales');
  if (!res.ok) throw new Error('Error listando exámenes oficiales');
  return res.json() as Promise<ExamenOficialResumen[]>;
}

export async function cargarExamenOficial(
  examenId: string,
  alcance: AlcanceExamen = 'completo'
): Promise<SimulacroOficialData> {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const examen = banco.examenesIndex.find((e) => e.id === examenId);
    if (!examen) throw new Error('Examen oficial no encontrado');

    const parte1: PreguntaItem[] =
      alcance === 'parte2'
        ? []
        : banco.preguntas
            .filter((p) => p.examen_oficial_id === examenId && p.tipo === 'TEORIA')
            .sort(
              (a, b) =>
                Number(a.es_reserva) - Number(b.es_reserva) ||
                (a.numero_oficial ?? 0) - (b.numero_oficial ?? 0) ||
                a.id - b.id
            )
            .map((p, idx) => toPreguntaItem(p, idx + 1));

    const supuestos: SupuestoEnSimulacro[] =
      alcance === 'parte1'
        ? []
        : banco.supuestos
            .filter((s) => s.examen_oficial_id === examenId)
            .sort((a, b) => a.codigo.localeCompare(b.codigo))
            .map((s) => ({
              id: s.id,
              codigo: s.codigo,
              titulo: s.titulo,
              bloques: s.bloques,
              enunciado: s.enunciado,
              estado_normativo: s.estado_normativo,
              origen: s.origen,
              examen_titulo: examen.titulo,
              preguntas: [...s.preguntas]
                .sort(
                  (a, b) =>
                    Number(a.es_reserva) - Number(b.es_reserva) ||
                    (a.numero_oficial ?? 0) - (b.numero_oficial ?? 0) ||
                    a.id - b.id
                )
                .map((p, idx) => toPreguntaItem(p, idx + 1))
            }));

    const duracion =
      alcance === 'completo' ? examen.duracion_minutos || 120 : alcance === 'parte1' ? 90 : 45;

    return {
      modo_examen:
        alcance === 'parte1'
          ? 'OFICIAL_PARTE1'
          : alcance === 'parte2'
            ? 'OFICIAL_PARTE2'
            : 'OFICIAL_COMPLETO',
      alcance,
      examen_id: examen.id,
      convocatoria:
        alcance === 'parte1'
          ? `${examen.titulo} — Solo Parte 1`
          : alcance === 'parte2'
            ? `${examen.titulo} — Solo Parte 2`
            : examen.titulo,
      duracion_minutos: duracion,
      penalizacion_divisor: 3,
      penalizacion_etiqueta: '-1/3',
      corte_directo_min_pct: 30,
      parte1,
      supuestos,
      supuesto_preseleccionado: null
    };
  }

  const res = await fetch(
    `/api/simulacros/examen-oficial/${encodeURIComponent(examenId)}?alcance=${encodeURIComponent(alcance)}`
  );
  if (!res.ok) throw new Error('Error cargando el examen oficial');
  return res.json() as Promise<SimulacroOficialData>;
}

export async function generarParte1Mixto(opts: {
  bloque?: 'TODOS' | BloqueCodigo;
  temaId?: number | null;
  ratioOficial?: number;
  limit?: number;
  incluirRevisar?: boolean;
} = {}): Promise<SimulacroOficialData> {
  const bloque = opts.bloque ?? 'TODOS';
  const temaId = opts.temaId ?? null;
  const ratioOficial = Math.min(1, Math.max(0, opts.ratioOficial ?? 0.4));
  const limit = Math.min(85, Math.max(1, opts.limit ?? 40));
  const incluirRevisar = opts.incluirRevisar ?? true;

  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const pool = banco.preguntas.filter((p) => {
      if (p.tipo !== 'TEORIA' || p.anulada || p.estado_normativo === 'DEROGADA') return false;
      if (!incluirRevisar && p.estado_normativo !== 'VIGENTE') return false;
      if (temaId != null) return p.tema_id === temaId;
      if (bloque !== 'TODOS') return p.bloque === bloque;
      return true;
    });

    const oficiales = shuffle(pool.filter((p) => p.origen === 'OFICIAL'));
    const generadas = shuffle(pool.filter((p) => p.origen !== 'OFICIAL'));
    const objOficiales = Math.round(limit * ratioOficial);
    const objGeneradas = limit - objOficiales;

    const selOficiales = oficiales.slice(0, objOficiales);
    const selGeneradas = generadas.slice(0, objGeneradas);
    const idsSel = new Set([...selOficiales, ...selGeneradas].map((p) => p.id));
    const faltan = Math.max(0, limit - idsSel.size);
    const sobrante = shuffle(pool.filter((p) => !idsSel.has(p.id))).slice(0, faltan);

    const combinadas = shuffle([...selOficiales, ...selGeneradas, ...sobrante]);
    const parte1 = combinadas.map((p, idx) => toPreguntaItem(p, idx + 1, 0, false));
    const oficialesIncluidas = parte1.filter((p) => p.origen === 'OFICIAL').length;

    const etiquetaFiltro =
      temaId != null
        ? 'Tema seleccionado'
        : bloque === 'TODOS'
          ? 'Todos los bloques'
          : bloque.replace('_', ' ');

    return {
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
        generadas_incluidas: parte1.length - oficialesIncluidas,
        ratio_oficial_objetivo: ratioOficial
      }
    };
  }

  const qs = new URLSearchParams({
    bloque,
    ratioOficial: String(ratioOficial),
    limit: String(limit),
    incluirRevisar: String(incluirRevisar)
  });
  if (temaId != null) qs.set('temaId', String(temaId));

  const res = await fetch(`/api/simulacros/parte1-mixto?${qs.toString()}`);
  if (!res.ok) throw new Error('Error generando el simulacro mixto');
  return res.json() as Promise<SimulacroOficialData>;
}

export async function listarSupuestos(filtros: {
  especialidad?: 'II_III' | 'II_IV' | 'TODAS';
  origen?: 'TODOS' | 'OFICIAL' | 'GENERADA';
} = {}): Promise<SupuestoResumen[]> {
  const especialidad = filtros.especialidad ?? 'TODAS';
  const origenFiltro = filtros.origen ?? 'TODOS';

  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    return banco.supuestos
      .filter((s) => coincideEspecialidad(s.bloques, especialidad))
      .filter((s) => (origenFiltro === 'TODOS' ? true : s.origen === origenFiltro))
      .sort(
        (a, b) =>
          (b.examen_anio ?? 0) - (a.examen_anio ?? 0) ||
          b.origen.localeCompare(a.origen) ||
          a.codigo.localeCompare(b.codigo)
      )
      .map((s) => ({
        id: s.id,
        codigo: s.codigo,
        titulo: s.titulo,
        bloques: s.bloques,
        origen: s.origen,
        examen_oficial_id: s.examen_oficial_id,
        examen_titulo: s.examen_titulo,
        examen_anio: s.examen_anio,
        estado_normativo: s.estado_normativo,
        total_preguntas: s.preguntas.length,
        total_titulares: s.preguntas.filter((p) => !p.es_reserva).length,
        total_reserva: s.preguntas.filter((p) => p.es_reserva).length,
        total_anuladas: s.preguntas.filter((p) => p.anulada).length
      }));
  }

  const qs = new URLSearchParams({ especialidad, origen: origenFiltro });
  const res = await fetch(`/api/simulacros/supuestos?${qs.toString()}`);
  if (!res.ok) throw new Error('Error listando supuestos prácticos');
  return res.json() as Promise<SupuestoResumen[]>;
}

export async function generarSupuestoEspecialidad(opts: {
  supuestoId?: number | null;
  especialidad?: 'II_III' | 'II_IV';
  origen?: 'MIXTO' | 'OFICIAL' | 'GENERADA';
}): Promise<SimulacroOficialData> {
  const especialidad = opts.especialidad ?? 'II_III';
  const origenFiltro = opts.origen ?? 'MIXTO';
  const supuestoId = opts.supuestoId ?? null;

  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const candidatos = banco.supuestos.filter((s) => {
      if (supuestoId != null) return s.id === supuestoId;
      if (!coincideEspecialidad(s.bloques, especialidad)) return false;
      if (origenFiltro === 'OFICIAL' || origenFiltro === 'GENERADA') {
        return s.origen === origenFiltro;
      }
      return true;
    });

    if (candidatos.length === 0) {
      throw new Error('No hay supuestos disponibles para la especialidad y origen seleccionados.');
    }

    const elegido = shuffle(candidatos)[0];
    const supuestoObj: SupuestoEnSimulacro = {
      id: elegido.id,
      codigo: elegido.codigo,
      titulo: elegido.titulo,
      bloques: elegido.bloques,
      enunciado: elegido.enunciado,
      estado_normativo: elegido.estado_normativo,
      origen: elegido.origen,
      examen_titulo: elegido.examen_titulo,
      preguntas: [...elegido.preguntas]
        .sort(
          (a, b) =>
            Number(a.es_reserva) - Number(b.es_reserva) ||
            (a.numero_oficial ?? 0) - (b.numero_oficial ?? 0) ||
            a.id - b.id
        )
        .map((p, idx) => toPreguntaItem(p, idx + 1))
    };

    return {
      modo_examen: supuestoId != null ? 'OFICIAL_PARTE2' : 'SUPUESTO_ESPECIALIDAD',
      alcance: 'parte2',
      examen_id: elegido.examen_oficial_id,
      convocatoria: `Parte 2 — ${supuestoObj.titulo}`,
      duracion_minutos: 45,
      penalizacion_divisor: 3,
      penalizacion_etiqueta: '-1/3',
      corte_directo_min_pct: 30,
      parte1: [],
      supuestos: [supuestoObj],
      supuesto_preseleccionado: supuestoObj.codigo
    };
  }

  const qs = new URLSearchParams();
  if (supuestoId != null) {
    qs.set('supuestoId', String(supuestoId));
  } else {
    qs.set('especialidad', especialidad);
    qs.set('origen', origenFiltro);
  }
  const res = await fetch(`/api/simulacros/supuesto-especialidad?${qs.toString()}`);
  if (!res.ok) throw new Error('Error cargando supuesto práctico');
  return res.json() as Promise<SimulacroOficialData>;
}

export async function generarSimulacroOficial(): Promise<SimulacroOficialData> {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const parte1 = shuffle(
      banco.preguntas.filter((p) => p.tipo === 'TEORIA' && !p.anulada && p.estado_normativo !== 'DEROGADA')
    )
      .slice(0, 85)
      .map((p, idx) => toPreguntaItem(p, idx + 1, 0, idx >= 80));

    const ramaA = shuffle(banco.supuestos.filter((s) => coincideEspecialidad(s.bloques, 'II_III')));
    const ramaB = shuffle(banco.supuestos.filter((s) => coincideEspecialidad(s.bloques, 'II_IV')));
    const elegidos = [ramaA[0], ramaB[0]].filter((s): s is SupuestoInterno => Boolean(s));

    const supuestos: SupuestoEnSimulacro[] = elegidos.map((s) => ({
      id: s.id,
      codigo: s.codigo,
      titulo: s.titulo,
      bloques: s.bloques,
      enunciado: s.enunciado,
      estado_normativo: s.estado_normativo,
      origen: s.origen,
      examen_titulo: s.examen_titulo,
      preguntas: [...s.preguntas]
        .sort(
          (a, b) =>
            Number(a.es_reserva) - Number(b.es_reserva) ||
            (a.numero_oficial ?? 0) - (b.numero_oficial ?? 0) ||
            a.id - b.id
        )
        .slice(0, 25)
        .map((p, idx) => toPreguntaItem(p, idx + 1, 0, p.es_reserva || idx >= 20))
    }));

    return {
      modo_examen: 'OFICIAL_COMPLETO',
      alcance: 'completo',
      examen_id: null,
      convocatoria: 'Cuerpo de Técnicos Auxiliares de Informática (1188) — Simulacro Completo',
      duracion_minutos: 120,
      penalizacion_divisor: 3,
      penalizacion_etiqueta: '-1/3',
      corte_directo_min_pct: 30,
      parte1,
      supuestos,
      supuesto_preseleccionado: null
    };
  }

  const res = await fetch('/api/simulacros/oficial-1188');
  if (!res.ok) throw new Error('Error generando simulacro oficial TAI 1188');
  return res.json() as Promise<SimulacroOficialData>;
}

export async function corregirSimulacroOficial(
  payload: CorregirOficialPayload
): Promise<CorreccionOficialResult> {
  if (IS_STATIC_MODE) {
    const banco = await cargarBancoStatic();
    const pregById = new Map<number, PreguntaInterna>(banco.preguntas.map((p) => [p.id, p]));
    const supCodigos = new Set(banco.supuestos.map((s) => s.codigo));
    const fsrsMap = readJsonStorage<Record<number, EstadoFSRS>>(FSRS_STORAGE_KEY, {});
    const alcance: AlcanceExamen = payload.alcance ?? 'completo';
    const pct = Math.min(0.99, Math.max(0.3, payload.corte_directo_pct ?? 0.3));

    let eval1: EvaluacionParteResult | null = null;
    let eval2: EvaluacionParteResult | null = null;
    let parte2AnuladaPorMarca = false;

    if (alcance !== 'parte2') {
      eval1 = evaluarParteStatic(payload.respuestas_parte1, pregById, fsrsMap, 3, pct);
    }

    if (alcance === 'parte2') {
      if (!payload.supuesto_elegido || !supCodigos.has(payload.supuesto_elegido)) {
        parte2AnuladaPorMarca = true;
      } else {
        eval2 = evaluarParteStatic(
          payload.respuestas_parte2,
          pregById,
          fsrsMap,
          3,
          pct,
          payload.supuesto_elegido
        );
      }
    } else if (alcance === 'completo' && eval1 && eval1.supera_corte_25) {
      if (!payload.supuesto_elegido || !supCodigos.has(payload.supuesto_elegido)) {
        parte2AnuladaPorMarca = true;
      } else {
        eval2 = evaluarParteStatic(
          payload.respuestas_parte2,
          pregById,
          fsrsMap,
          3,
          pct,
          payload.supuesto_elegido
        );
      }
    }

    writeJsonStorage(FSRS_STORAGE_KEY, fsrsMap);

    let apto = false;
    let notaFinalSobre100 = 0;
    let escalaMax = 100;
    let motivo = '';

    if (alcance === 'parte1' && eval1) {
      apto = eval1.supera_corte_25;
      notaFinalSobre100 = eval1.nota_sobre_50;
      escalaMax = 50;
      motivo = apto ? 'APTO en Parte 1 (≥ 25/50).' : 'NO APTO en Parte 1 (< 25/50).';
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

    return {
      alcance,
      escala_maxima: escalaMax,
      apto,
      motivo,
      corte_directo_pct_aplicado: Math.round(pct * 100),
      supuesto_elegido: payload.supuesto_elegido,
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
    };
  }

  const res = await fetch('/api/simulacros/corregir-oficial', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, penalizacion_divisor: 3 })
  });
  if (!res.ok) throw new Error('Error corrigiendo simulacro oficial');
  return res.json() as Promise<CorreccionOficialResult>;
}