import { useEffect, useState } from 'react';
import {
  IS_STATIC_MODE,
  buscarBOE,
  cargarExamenOficial,
  corregirSimulacro,
  corregirSimulacroOficial,
  crearApunte,
  cruzarApunteBOE,
  generarCapsulaAudio,
  generarParte1Mixto,
  generarSimulacro,
  generarSimulacroOficial,
  generarSupuestoEspecialidad,
  getConvocatoria,
  listarApuntes,
  listarExamenesOficiales,
  listarSupuestos,
  type BloqueCodigo,
  type CorreccionOficialResult,
  type DetalleCorreccion,
  type ExamenOficialResumen,
  type PreguntaItem,
  type RespuestaLetra,
  type SimulacroOficialData,
  type SupuestoResumen,
  type TemaItem
} from './services/api';

type Tab = 'boe' | 'simulacro' | 'apuntes' | 'audio';

function SnippetText({ html }: { html: string }) {
  const partes = (html || '').split(/(<mark>[\s\S]*?<\/mark>)/g);
  return (
    <>
      {partes.map((parte, idx) =>
        parte.startsWith('<mark>') && parte.endsWith('</mark>') ? (
          <mark key={idx}>{parte.slice(6, -7)}</mark>
        ) : (
          <span key={idx}>{parte}</span>
        )
      )}
    </>
  );
}

function etiquetaEstadoCorreccion(estado: DetalleCorreccion['estado_correccion']): string {
  if (estado === 'RESERVA_ACTIVADA') return 'RESERVA ACTIVADA';
  if (estado === 'RESERVA_NO_USADA') return 'RESERVA (no computa)';
  if (estado === 'ANULADA') return 'ANULADA';
  return 'TITULAR';
}

export default function App() {
  const [tab, setTab] = useState<Tab>('simulacro');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('opocore-theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('opocore-theme', theme);
  }, [theme]);

  const [conv, setConv] = useState<{ codigo: string; nombre: string; temas?: TemaItem[] } | null>(null);
  const [errorUI, setErrorUI] = useState<string | null>(null);
  const [infoUI, setInfoUI] = useState<string | null>(null);

  // Buscador BOE
  const [queryBOE, setQueryBOE] = useState('silencio administrativo');
  const [resBOE, setResBOE] = useState<any[]>([]);
  const [loadingBOE, setLoadingBOE] = useState(false);
  const [articuloAbierto, setArticuloAbierto] = useState<number | null>(null);

  // Catálogo para los 4 modos
  const [examenesOficiales, setExamenesOficiales] = useState<ExamenOficialResumen[]>([]);
  const [supuestosCatalogo, setSupuestosCatalogo] = useState<SupuestoResumen[]>([]);
  const [examenSelId, setExamenSelId] = useState<string>('');
  const [supuestoSelId, setSupuestoSelId] = useState<number | ''>('');

  // Configuración Modo 2 (Parte 1 Temario / Mixto)
  const [bloqueFiltro, setBloqueFiltro] = useState<'TODOS' | BloqueCodigo>('TODOS');
  const [temaFiltroId, setTemaFiltroId] = useState<number | ''>('');
  const [limitMixto, setLimitMixto] = useState<number>(40);
  const [ratioOficial, setRatioOficial] = useState<number>(40);
  const [incluirRevisar, setIncluirRevisar] = useState<boolean>(true);

  // Configuración Modo 4 (Parte 2 Especialidad)
  const [origenSupuesto, setOrigenSupuesto] = useState<'MIXTO' | 'OFICIAL' | 'GENERADA'>('MIXTO');

  // Corte CPS (mín. 30%)
  const [cortePct, setCortePct] = useState<number>(30);

  // Simulacro rápido (FSRS / Test 10)
  const [preguntas, setPreguntas] = useState<PreguntaItem[]>([]);
  const [respuestas, setRespuestas] = useState<Record<number, RespuestaLetra>>({});
  const [correccion, setCorreccion] = useState<any>(null);

  // Simulacro estructurado (Modos 1, 2, 3, 4 y Completo)
  const [oficial, setOficial] = useState<SimulacroOficialData | null>(null);
  const [parteActiva, setParteActiva] = useState<1 | 2>(1);
  const [supuestoElegido, setSupuestoElegido] = useState<string | null>(null);
  const [respOficialP1, setRespOficialP1] = useState<Record<number, RespuestaLetra>>({});
  const [respOficialP2, setRespOficialP2] = useState<Record<number, RespuestaLetra>>({});
  const [correccionOficial, setCorreccionOficial] = useState<CorreccionOficialResult | null>(null);
  const [segundosRestantes, setSegundosRestantes] = useState<number>(0);

  // Apuntes
  const [apuntes, setApuntes] = useState<any[]>([]);
  const [tituloApunte, setTituloApunte] = useState('');
  const [contenidoApunte, setContenidoApunte] = useState('');
  const [cruceBOE, setCruceBOE] = useState<any>(null);

  // Audio
  const [audioData, setAudioData] = useState<any>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);

  useEffect(() => {
    getConvocatoria()
      .then(setConv)
      .catch(() => setErrorUI('No se pudo cargar la convocatoria 1188.'));
    listarApuntes()
      .then(setApuntes)
      .catch(() => setErrorUI('No se pudieron cargar los apuntes.'));
    listarExamenesOficiales()
      .then((lista) => {
        setExamenesOficiales(lista);
        if (lista.length > 0) setExamenSelId(lista[0].id);
      })
      .catch(console.error);
    listarSupuestos()
      .then((lista) => {
        setSupuestosCatalogo(lista);
        const primeroOficial = lista.find((s) => s.origen === 'OFICIAL') || lista[0];
        if (primeroOficial) setSupuestoSelId(primeroOficial.id);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!oficial || correccionOficial || segundosRestantes <= 0) return;
    const timer = setInterval(() => {
      setSegundosRestantes((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [oficial, correccionOficial, segundosRestantes]);

  function formatearTiempo(seg: number) {
    const m = Math.floor(seg / 60);
    const s = seg % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function iniciarSesion(data: SimulacroOficialData, mensajeInfo: string | null = null) {
    setErrorUI(null);
    setInfoUI(mensajeInfo);
    setPreguntas([]);
    setCorreccion(null);
    setCorreccionOficial(null);
    setRespOficialP1({});
    setRespOficialP2({});
    setSupuestoElegido(data.supuesto_preseleccionado);
    setParteActiva(data.alcance === 'parte2' ? 2 : 1);
    setOficial(data);
    setSegundosRestantes((data.duracion_minutos || 120) * 60);
  }

  function cerrarSesion() {
    setOficial(null);
    setCorreccionOficial(null);
    setPreguntas([]);
    setCorreccion(null);
    setErrorUI(null);
    setInfoUI(null);
  }

  async function handleBuscarBOE(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!queryBOE.trim()) return;
    setErrorUI(null);
    setLoadingBOE(true);
    try {
      const data = await buscarBOE(queryBOE);
      setResBOE(data.resultados || []);
    } catch (err: any) {
      setErrorUI(err.message || 'Error buscando en el BOE.');
    } finally {
      setLoadingBOE(false);
    }
  }

  // Modo 1: Examen Oficial (Completo o Solo Parte 1)
  async function handleCargarOficial(alcance: 'completo' | 'parte1') {
    if (!examenSelId) return;
    setErrorUI(null);
    try {
      const data = await cargarExamenOficial(examenSelId, alcance);
      iniciarSesion(data);
    } catch (err: any) {
      setErrorUI(err.message || 'Error cargando el examen oficial.');
    }
  }

  // Modo 2: Parte 1 Temario / Mixto
  async function handleIniciarParte1Mixto() {
    setErrorUI(null);
    try {
      const data = await generarParte1Mixto({
        bloque: bloqueFiltro,
        temaId: temaFiltroId ? Number(temaFiltroId) : null,
        ratioOficial: ratioOficial / 100,
        limit: limitMixto,
        incluirRevisar
      });
      if (data.parte1.length === 0) {
        setErrorUI('No hay preguntas en el banco para ese filtro de bloque/tema.');
        return;
      }
      const st = data.stats;
      const aviso = st
        ? `Cargadas ${st.total} de ${st.solicitadas} solicitadas (${st.oficiales_incluidas} oficiales + ${st.generadas_incluidas} propias/demo; ${st.disponibles_en_banco} disponibles en este filtro).`
        : null;
      iniciarSesion(data, aviso);
    } catch (err: any) {
      setErrorUI(err.message || 'Error generando el simulacro mixto.');
    }
  }

  // Modo 3: Supuesto Práctico Oficial concreto
  async function handleIniciarSupuestoOficial() {
    if (!supuestoSelId) return;
    setErrorUI(null);
    try {
      const data = await generarSupuestoEspecialidad({ supuestoId: Number(supuestoSelId) });
      iniciarSesion(data);
    } catch (err: any) {
      setErrorUI(err.message || 'Error cargando el supuesto práctico.');
    }
  }

  // Modo 4: Simulacro de Supuesto por Especialidad (II+III o II+IV)
  async function handleIniciarEspecialidad(especialidad: 'II_III' | 'II_IV') {
    setErrorUI(null);
    try {
      const data = await generarSupuestoEspecialidad({
        especialidad,
        origen: origenSupuesto
      });
      iniciarSesion(data);
    } catch (err: any) {
      setErrorUI(err.message || 'Error cargando supuesto para esa especialidad.');
    }
  }

  // Extra: Simulacro Completo Mixto (aleatorio)
  async function handleIniciarOficialMixto() {
    setErrorUI(null);
    try {
      const data = await generarSimulacroOficial();
      iniciarSesion(data);
    } catch (err: any) {
      setErrorUI(err.message || 'Error cargando el simulacro completo.');
    }
  }

  // Extra: FSRS / Test Rápido (10)
  async function handleIniciarSimulacro(modo: 'fsrs' | 'convocatoria') {
    setErrorUI(null);
    setInfoUI(null);
    setOficial(null);
    setCorreccionOficial(null);
    setCorreccion(null);
    setRespuestas({});
    try {
      const data = await generarSimulacro(modo, 10);
      setPreguntas(data.preguntas || []);
    } catch (err: any) {
      setErrorUI(err.message || 'Error generando el simulacro.');
    }
  }

  async function handleCorregir() {
    setErrorUI(null);
    try {
      const payload = preguntas.map((p) => ({
        pregunta_id: p.id,
        respuesta: respuestas[p.id] ?? null
      }));
      const res = await corregirSimulacro(payload, cortePct / 100);
      setCorreccion(res);
    } catch (err: any) {
      setErrorUI(err.message || 'Error corrigiendo el simulacro.');
    }
  }

  async function handleCorregirOficial() {
    if (!oficial) return;
    setErrorUI(null);
    try {
      const supObj = oficial.supuestos.find((s) => s.codigo === supuestoElegido);
      const preguntasP2 = supObj ? supObj.preguntas : [];

      const res = await corregirSimulacroOficial({
        alcance: oficial.alcance,
        supuesto_elegido: supuestoElegido,
        corte_directo_pct: cortePct / 100,
        respuestas_parte1: oficial.parte1.map((p) => ({
          pregunta_id: p.id,
          respuesta: respOficialP1[p.id] ?? null
        })),
        respuestas_parte2: preguntasP2.map((p) => ({
          pregunta_id: p.id,
          respuesta: respOficialP2[p.id] ?? null
        }))
      });
      setCorreccionOficial(res);
    } catch (err: any) {
      setErrorUI(err.message || 'Error corrigiendo el ejercicio.');
    }
  }

  async function handleGuardarApunte(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tituloApunte.trim() || !contenidoApunte.trim()) return;
    setErrorUI(null);
    try {
      await crearApunte({ titulo: tituloApunte, contenido: contenidoApunte });
      setTituloApunte('');
      setContenidoApunte('');
      const lista = await listarApuntes();
      setApuntes(lista);
    } catch (err: any) {
      setErrorUI(err.message || 'Error guardando el apunte.');
    }
  }

  async function handleCruzar(id: number) {
    setErrorUI(null);
    try {
      const data = await cruzarApunteBOE(id);
      setCruceBOE(data);
    } catch (err: any) {
      setErrorUI(err.message || 'Error cruzando el apunte con el BOE.');
    }
  }

  async function handleGenerarAudio() {
    setErrorUI(null);
    setLoadingAudio(true);
    try {
      const data = await generarCapsulaAudio(4);
      setAudioData(data);
    } catch (err: any) {
      setErrorUI(err.message || 'Error generando la cápsula de audio.');
    } finally {
      setLoadingAudio(false);
    }
  }

  const temasDisponibles = (conv?.temas || []).filter((t) =>
    bloqueFiltro === 'TODOS' ? true : t.bloque === bloqueFiltro
  );
  const supuestoActivoObj = oficial?.supuestos.find((s) => s.codigo === supuestoElegido) || null;
  const respondidasP1 = oficial ? oficial.parte1.filter((p) => !p.anulada && respOficialP1[p.id]).length : 0;
  const respondidasP2 = supuestoActivoObj
    ? supuestoActivoObj.preguntas.filter((p) => !p.anulada && respOficialP2[p.id]).length
    : 0;
  const haySesionActiva = Boolean(oficial || correccionOficial || preguntas.length > 0 || correccion);

  return (
    <div className="app-shell">
      <header className="header">
        <div>
          <h1>OpoCore — {conv ? `Cuerpo ${conv.codigo}` : 'Cargando...'}</h1>
          <span>
            {conv?.nombre || 'Cuerpo de Técnicos Auxiliares de Informática de la Administración del Estado'}
            {IS_STATIC_MODE ? ' · Modo estático (GitHub Pages)' : ''}
          </span>
        </div>
        <nav className="nav">
          <button className={tab === 'boe' ? 'active' : ''} onClick={() => setTab('boe')}>
            Buscador BOE
          </button>
          <button className={tab === 'simulacro' ? 'active' : ''} onClick={() => setTab('simulacro')}>
            Simulacro (-1/3)
          </button>
          <button className={tab === 'apuntes' ? 'active' : ''} onClick={() => setTab('apuntes')}>
            Mis Apuntes
          </button>
          <button className={tab === 'audio' ? 'active' : ''} onClick={() => setTab('audio')}>
            Audio-Repaso
          </button>
          <button
            className="theme-toggle"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
            aria-label={theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
          >
            {theme === 'light' ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            )}
          </button>
        </nav>
      </header>

      {errorUI && (
        <div className="card" style={{ borderLeft: '4px solid var(--danger)' }}>
          <span className="badge err">Error</span>{' '}
          <span style={{ marginLeft: '0.4rem' }}>{errorUI}</span>
        </div>
      )}

      {infoUI && !errorUI && (
        <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <span className="badge">Info</span>{' '}
          <span className="muted" style={{ marginLeft: '0.4rem' }}>{infoUI}</span>
        </div>
      )}

      {/* TAB 1: BUSCADOR BOE */}
      {tab === 'boe' && (
        <div>
          <div className="card">
            <h2>Buscador oficial BOE (FTS5)</h2>
            <form onSubmit={handleBuscarBOE} className="row">
              <input
                className="input"
                style={{ marginBottom: 0, flex: 1 }}
                value={queryBOE}
                onChange={(e) => setQueryBOE(e.target.value)}
                placeholder="Ej: silencio administrativo, empleado público, artículo 14..."
              />
              <button className="btn" type="submit" disabled={loadingBOE}>
                {loadingBOE ? 'Buscando...' : 'Buscar'}
              </button>
            </form>
          </div>

          {resBOE.map((art) => {
            const estaAbierto = articuloAbierto === art.id;
            return (
              <div key={art.id} className="card">
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <strong>{art.numero_articulo}</strong>
                  <div className="row">
                    <span className="badge">{art.nombre_corto}</span>
                    <a
                      href={art.url_boe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary"
                      style={{ textDecoration: 'none', fontSize: '0.8rem', padding: '0.3rem 0.65rem' }}
                    >
                      Abrir en BOE ↗
                    </a>
                  </div>
                </div>

                {estaAbierto ? (
                  <pre className="guion" style={{ marginBottom: '0.6rem' }}>{art.contenido}</pre>
                ) : (
                  <p className="muted" style={{ marginBottom: '0.6rem' }}>
                    <SnippetText html={art.extracto} />
                  </p>
                )}

                <button
                  className="btn btn-secondary"
                  style={{ fontSize: '0.8rem', padding: '0.3rem 0.65rem' }}
                  onClick={() => setArticuloAbierto(estaAbierto ? null : art.id)}
                >
                  {estaAbierto ? 'Ocultar texto completo' : 'Leer artículo completo aquí'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: SIMULACRO (4 MODOS + FSRS) */}
      {tab === 'simulacro' && (
        <div>
          {!haySesionActiva && (
            <>
              <div className="grid-2" style={{ marginBottom: '1rem' }}>
                {/* BLOQUE PARTE 1: MODOS 1 Y 2 */}
                <div className="card" style={{ marginBottom: 0 }}>
                  <h2>Parte 1 — Cuestionario (80 + 5)</h2>

                  <p className="muted" style={{ marginBottom: '0.4rem', fontWeight: 600 }}>
                    Modo 1: Examen oficial histórico
                  </p>
                  {examenesOficiales.length > 0 ? (
                    <div style={{ marginBottom: '1rem' }}>
                      <select
                        className="input"
                        value={examenSelId}
                        onChange={(e) => setExamenSelId(e.target.value)}
                      >
                        {examenesOficiales.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.titulo} ({ex.total_teoria_titulares}+{ex.total_teoria_reserva} P1 · {ex.total_supuestos} sup.)
                          </option>
                        ))}
                      </select>
                      <div className="row">
                        <button className="btn" onClick={() => handleCargarOficial('completo')}>
                          Examen completo (120 min)
                        </button>
                        <button className="btn btn-secondary" onClick={() => handleCargarOficial('parte1')}>
                          Solo Parte 1
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="muted" style={{ marginBottom: '1rem' }}>
                      No se han encontrado exámenes oficiales en <code>data/examenes/index.json</code>.
                    </p>
                  )}

                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.9rem' }}>
                    <p className="muted" style={{ marginBottom: '0.5rem', fontWeight: 600 }}>
                      Modo 2: Simulacro por temario / mixto
                    </p>
                    <select
                      className="input"
                      value={bloqueFiltro}
                      onChange={(e) => {
                        setBloqueFiltro(e.target.value as 'TODOS' | BloqueCodigo);
                        setTemaFiltroId('');
                      }}
                    >
                      <option value="TODOS">Todos los bloques (I–IV)</option>
                      <option value="BLOQUE_I">Bloque I — Organización del Estado y Adm. Electrónica</option>
                      <option value="BLOQUE_II">Bloque II — Tecnología básica</option>
                      <option value="BLOQUE_III">Bloque III — Desarrollo de sistemas</option>
                      <option value="BLOQUE_IV">Bloque IV — Sistemas y comunicaciones</option>
                    </select>

                    <select
                      className="input"
                      value={temaFiltroId}
                      onChange={(e) => setTemaFiltroId(e.target.value ? Number(e.target.value) : '')}
                    >
                      <option value="">Todos los temas del bloque</option>
                      {temasDisponibles.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.bloque.replace('_', ' ')} · Tema {t.numero}: {t.titulo.slice(0, 75)}
                        </option>
                      ))}
                    </select>

                    <div className="row" style={{ marginBottom: '0.6rem' }}>
                      <label className="muted" style={{ fontSize: '0.85rem' }}>
                        N.º:{' '}
                        <select
                          className="input"
                          style={{ display: 'inline-block', width: '78px', marginBottom: 0, padding: '0.35rem' }}
                          value={limitMixto}
                          onChange={(e) => setLimitMixto(Number(e.target.value))}
                        >
                          <option value={10}>10</option>
                          <option value={20}>20</option>
                          <option value={40}>40</option>
                          <option value={80}>80</option>
                        </select>
                      </label>

                      <label className="muted" style={{ fontSize: '0.85rem' }}>
                        Oficiales:{' '}
                        <select
                          className="input"
                          style={{ display: 'inline-block', width: '90px', marginBottom: 0, padding: '0.35rem' }}
                          value={ratioOficial}
                          onChange={(e) => setRatioOficial(Number(e.target.value))}
                        >
                          <option value={0}>0 %</option>
                          <option value={40}>40 %</option>
                          <option value={60}>60 %</option>
                          <option value={100}>100 %</option>
                        </select>
                      </label>

                      <label className="row muted" style={{ fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={incluirRevisar}
                          onChange={(e) => setIncluirRevisar(e.target.checked)}
                        />
                        Incluir «Revisar»
                      </label>
                    </div>

                    <button className="btn" onClick={handleIniciarParte1Mixto}>
                      Iniciar simulacro Parte 1
                    </button>
                  </div>
                </div>

                {/* BLOQUE PARTE 2: MODOS 3 Y 4 */}
                <div className="card" style={{ marginBottom: 0 }}>
                  <h2>Parte 2 — Supuesto Práctico (20 + 5)</h2>

                  <p className="muted" style={{ marginBottom: '0.4rem', fontWeight: 600 }}>
                    Modo 3: Supuesto práctico oficial
                  </p>
                  {supuestosCatalogo.length > 0 ? (
                    <div style={{ marginBottom: '1rem' }}>
                      <select
                        className="input"
                        value={supuestoSelId}
                        onChange={(e) => setSupuestoSelId(e.target.value ? Number(e.target.value) : '')}
                      >
                        {supuestosCatalogo.map((s) => (
                          <option key={s.id} value={s.id}>
                            [{s.origen === 'OFICIAL' ? `Oficial ${s.examen_anio ?? ''}`.trim() : 'Demo'}]{' '}
                            {s.titulo} ({s.total_titulares}+{s.total_reserva})
                          </option>
                        ))}
                      </select>
                      <button className="btn" onClick={handleIniciarSupuestoOficial}>
                        Hacer supuesto seleccionado
                      </button>
                    </div>
                  ) : (
                    <p className="muted" style={{ marginBottom: '1rem' }}>
                      No hay supuestos cargados todavía.
                    </p>
                  )}

                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.9rem' }}>
                    <p className="muted" style={{ marginBottom: '0.5rem', fontWeight: 600 }}>
                      Modo 4: Simulacro por especialidad (aleatorio)
                    </p>
                    <label className="muted" style={{ display: 'block', marginBottom: '0.6rem', fontSize: '0.85rem' }}>
                      Origen del supuesto:{' '}
                      <select
                        className="input"
                        style={{ display: 'inline-block', width: '165px', marginBottom: 0, padding: '0.35rem' }}
                        value={origenSupuesto}
                        onChange={(e) => setOrigenSupuesto(e.target.value as 'MIXTO' | 'OFICIAL' | 'GENERADA')}
                      >
                        <option value="MIXTO">Mixto (oficiales + demo)</option>
                        <option value="OFICIAL">Solo oficiales</option>
                        <option value="GENERADA">Solo propios / demo</option>
                      </select>
                    </label>
                    <div className="row">
                      <button className="btn btn-secondary" onClick={() => handleIniciarEspecialidad('II_III')}>
                        Bloques II + III (Desarrollo)
                      </button>
                      <button className="btn btn-secondary" onClick={() => handleIniciarEspecialidad('II_IV')}>
                        Bloques II + IV (Sistemas)
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* BARRA INFERIOR: UTILIDADES Y CORTE */}
              <div className="card row" style={{ justifyContent: 'space-between' }}>
                <div className="row">
                  <button className="btn btn-secondary" onClick={handleIniciarOficialMixto}>
                    Completo aleatorio (P1 + P2)
                  </button>
                  <button className="btn btn-secondary" onClick={() => handleIniciarSimulacro('fsrs')}>
                    Repaso inteligente (FSRS)
                  </button>
                  <button className="btn btn-secondary" onClick={() => handleIniciarSimulacro('convocatoria')}>
                    Test rápido (10)
                  </button>
                </div>
                <label className="row muted" style={{ fontSize: '0.85rem' }}>
                  Penalización <strong>-1/3</strong> · Corte CPS (≥ 30%):
                  <input
                    type="number"
                    min={30}
                    max={80}
                    value={cortePct}
                    onChange={(e) => setCortePct(Math.max(30, Math.min(80, Number(e.target.value) || 30)))}
                    className="input"
                    style={{ width: '68px', marginBottom: 0, padding: '0.35rem 0.5rem' }}
                  />
                  %
                </label>
              </div>
            </>
          )}

          {/* SESIÓN ACTIVA: MODOS 1, 2, 3, 4 Y COMPLETO */}
          {oficial && !correccionOficial && (
            <div>
              <div className="card">
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                  <strong>{oficial.convocatoria}</strong>
                  <div className="row">
                    <span className={`badge ${segundosRestantes === 0 ? 'err' : ''}`}>
                      {segundosRestantes === 0 ? 'TIEMPO AGOTADO' : formatearTiempo(segundosRestantes)}
                    </span>
                    <button
                      className="btn btn-secondary"
                      style={{ fontSize: '0.8rem', padding: '0.3rem 0.65rem' }}
                      onClick={cerrarSesion}
                    >
                      Salir
                    </button>
                  </div>
                </div>

                {oficial.alcance === 'completo' ? (
                  <div className="row">
                    <button
                      className={parteActiva === 1 ? 'btn' : 'btn btn-secondary'}
                      onClick={() => setParteActiva(1)}
                    >
                      Parte 1: Cuestionario ({respondidasP1}/{oficial.parte1.length})
                    </button>
                    <button
                      className={parteActiva === 2 ? 'btn' : 'btn btn-secondary'}
                      onClick={() => setParteActiva(2)}
                    >
                      Parte 2: Supuesto ({supuestoActivoObj ? `${respondidasP2}/${supuestoActivoObj.preguntas.length}` : 'Sin elegir'})
                    </button>
                  </div>
                ) : (
                  <span className="muted" style={{ fontSize: '0.85rem' }}>
                    {oficial.alcance === 'parte1'
                      ? `${respondidasP1} de ${oficial.parte1.filter((p) => !p.anulada).length} contestadas · Penalización ${oficial.penalizacion_etiqueta}`
                      : `${respondidasP2} de ${(supuestoActivoObj?.preguntas || []).filter((p) => !p.anulada).length} contestadas · Penalización ${oficial.penalizacion_etiqueta}`}
                  </span>
                )}
              </div>

              {oficial.alcance !== 'parte2' && parteActiva === 1 &&
                oficial.parte1.map((p) => (
                  <div key={p.id} className="card" style={p.anulada ? { opacity: 0.65 } : undefined}>
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <strong>
                        Pregunta {p.numero_oficial ?? p.orden} {p.es_reserva ? '(RESERVA)' : ''}
                      </strong>
                      <div className="row">
                        <span className="badge">{p.origen === 'OFICIAL' ? 'Oficial' : 'Propia/Demo'}</span>
                        {p.estado_normativo === 'REVISAR' && <span className="badge err">Revisar</span>}
                        {p.anulada && <span className="badge err">ANULADA</span>}
                        <span className="badge">{p.bloque.replace('_', ' ')} · T{p.tema_numero}</span>
                      </div>
                    </div>
                    <p style={{ marginBottom: '0.75rem', whiteSpace: 'pre-line' }}>{p.enunciado}</p>
                    {(['A', 'B', 'C', 'D'] as const).map((letra) => (
                      <label key={letra} className="option-label">
                        <input
                          type="radio"
                          disabled={p.anulada}
                          name={`of-p1-${p.id}`}
                          checked={respOficialP1[p.id] === letra}
                          onChange={() => setRespOficialP1((prev) => ({ ...prev, [p.id]: letra }))}
                        />
                        <span>
                          <strong>{letra})</strong> {p[`opcion_${letra.toLowerCase()}` as 'opcion_a' | 'opcion_b' | 'opcion_c' | 'opcion_d']}
                        </span>
                      </label>
                    ))}
                    {respOficialP1[p.id] && !p.anulada && (
                      <button
                        className="btn btn-secondary"
                        style={{ marginTop: '0.4rem', fontSize: '0.8rem', padding: '0.3rem 0.6rem' }}
                        onClick={() => setRespOficialP1((prev) => ({ ...prev, [p.id]: null }))}
                      >
                        Dejar en blanco
                      </button>
                    )}
                  </div>
                ))}

              {oficial.alcance !== 'parte1' && parteActiva === 2 && (
                <div>
                  {oficial.alcance === 'completo' && (
                    <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
                      <h2>Elige un único supuesto práctico</h2>
                      <p className="muted" style={{ marginBottom: '0.75rem' }}>
                        Si no seleccionas ningún supuesto al entregar, la Segunda Parte no se corregirá.
                      </p>
                      <div className="row">
                        {oficial.supuestos.map((s) => (
                          <button
                            key={s.codigo}
                            className={supuestoElegido === s.codigo ? 'btn' : 'btn btn-secondary'}
                            onClick={() => setSupuestoElegido(s.codigo)}
                          >
                            {s.titulo}
                          </button>
                        ))}
                        {supuestoElegido && (
                          <button className="btn btn-secondary" onClick={() => setSupuestoElegido(null)}>
                            Quitar selección
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {supuestoActivoObj && (
                    <div>
                      <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
                        <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                          <h2 style={{ marginBottom: 0 }}>{supuestoActivoObj.titulo}</h2>
                          <span className="badge">{supuestoActivoObj.bloques.map((b) => b.replace('BLOQUE_', 'Bloque ')).join(' + ')}</span>
                        </div>
                        <p style={{ whiteSpace: 'pre-line' }}>{supuestoActivoObj.enunciado}</p>
                      </div>

                      {supuestoActivoObj.preguntas.map((p) => (
                        <div key={p.id} className="card" style={p.anulada ? { opacity: 0.65 } : undefined}>
                          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <strong>
                              Pregunta {p.numero_oficial ?? p.orden} {p.es_reserva ? '(RESERVA)' : ''}
                            </strong>
                            <div className="row">
                              <span className="badge">{p.origen === 'OFICIAL' ? 'Oficial' : 'Propia/Demo'}</span>
                              {p.estado_normativo === 'REVISAR' && <span className="badge err">Revisar</span>}
                              {p.anulada && <span className="badge err">ANULADA</span>}
                              <span className="badge">{p.bloque.replace('_', ' ')} · T{p.tema_numero}</span>
                            </div>
                          </div>
                          <p style={{ marginBottom: '0.75rem', whiteSpace: 'pre-line' }}>{p.enunciado}</p>
                          {(['A', 'B', 'C', 'D'] as const).map((letra) => (
                            <label key={letra} className="option-label">
                              <input
                                type="radio"
                                disabled={p.anulada}
                                name={`of-p2-${p.id}`}
                                checked={respOficialP2[p.id] === letra}
                                onChange={() => setRespOficialP2((prev) => ({ ...prev, [p.id]: letra }))}
                              />
                              <span>
                                <strong>{letra})</strong> {p[`opcion_${letra.toLowerCase()}` as 'opcion_a' | 'opcion_b' | 'opcion_c' | 'opcion_d']}
                              </span>
                            </label>
                          ))}
                          {respOficialP2[p.id] && !p.anulada && (
                            <button
                              className="btn btn-secondary"
                              style={{ marginTop: '0.4rem', fontSize: '0.8rem', padding: '0.3rem 0.6rem' }}
                              onClick={() => setRespOficialP2((prev) => ({ ...prev, [p.id]: null }))}
                            >
                              Dejar en blanco
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="row">
                <button className="btn" onClick={handleCorregirOficial}>
                  {oficial.alcance === 'completo'
                    ? 'Entregar Ejercicio Único (Corregir Parte 1 y Parte 2)'
                    : oficial.alcance === 'parte1'
                      ? 'Corregir Parte 1'
                      : 'Corregir Supuesto Práctico'}
                </button>
                <button className="btn btn-secondary" onClick={cerrarSesion}>
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* ACTA DE CORRECCIÓN (MODOS 1, 2, 3, 4 Y COMPLETO) */}
          {correccionOficial && (
            <div className="card">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <h2 style={{ marginBottom: 0 }}>Acta de Corrección — {oficial?.convocatoria}</h2>
                <button className="btn btn-secondary" onClick={cerrarSesion}>
                  Nuevo simulacro
                </button>
              </div>

              <p style={{ marginBottom: '0.75rem' }}>
                <span className={`badge ${correccionOficial.apto ? 'ok' : 'err'}`}>
                  {correccionOficial.apto ? 'APTO' : 'NO APTO'}
                </span>{' '}
                <strong>{correccionOficial.motivo}</strong>
              </p>

              <div className="row" style={{ marginBottom: '0.75rem' }}>
                <span className="badge">
                  Nota Final: {correccionOficial.nota_final_sobre_100} / {correccionOficial.escala_maxima}
                </span>
                {correccionOficial.parte1 && (
                  <span className={`badge ${correccionOficial.parte1.supera_corte_25 ? 'ok' : 'err'}`}>
                    P1: {correccionOficial.parte1.nota_sobre_50} / 50 (dir. {correccionOficial.parte1.puntuacion_directa} / mín. {correccionOficial.parte1.minimo_directo_exigido})
                    {correccionOficial.parte1.reservas_activadas > 0
                      ? ` · +${correccionOficial.parte1.reservas_activadas} reserva activada`
                      : ''}
                  </span>
                )}
                {correccionOficial.parte2 && (
                  <span className={`badge ${correccionOficial.parte2.supera_corte_25 ? 'ok' : 'err'}`}>
                    P2: {correccionOficial.parte2.nota_sobre_50} / 50 (dir. {correccionOficial.parte2.puntuacion_directa} / mín. {correccionOficial.parte2.minimo_directo_exigido})
                    {correccionOficial.parte2.reservas_activadas > 0
                      ? ` · +${correccionOficial.parte2.reservas_activadas} reserva activada`
                      : ''}
                  </span>
                )}
              </div>

              {correccionOficial.criterios_desempate && (
                <p className="muted" style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
                  Desempate — 1.º dir. P2: <strong>{correccionOficial.criterios_desempate.puntuacion_directa_p2}</strong> · 2.º aciertos P2:{' '}
                  <strong>{correccionOficial.criterios_desempate.aciertos_p2}</strong> · 3.º aciertos P1:{' '}
                  <strong>{correccionOficial.criterios_desempate.aciertos_p1}</strong> · 4.º errores P2:{' '}
                  <strong>{correccionOficial.criterios_desempate.errores_p2}</strong> · 5.º errores P1:{' '}
                  <strong>{correccionOficial.criterios_desempate.errores_p1}</strong>
                </p>
              )}

              {correccionOficial.parte1 && (
                <>
                  <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>
                    Detalle Parte 1 (corte: {correccionOficial.corte_directo_pct_aplicado}% · {correccionOficial.parte1.aciertos} aciertos, {correccionOficial.parte1.errores} errores, {correccionOficial.parte1.en_blanco} blanco)
                  </h3>
                  {correccionOficial.parte1.detalle.map((d) => (
                    <div key={`p1-${d.pregunta_id}`} style={{ padding: '0.6rem 0', borderTop: '1px solid var(--border)' }}>
                      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                        <strong>
                          {d.numero_oficial ? `#${d.numero_oficial} ` : ''}
                          {d.enunciado}
                        </strong>
                        <div className="row">
                          <span className="badge">{etiquetaEstadoCorreccion(d.estado_correccion)}</span>
                          <span className={`badge ${d.resultado === 'ACIERTO' ? 'ok' : d.resultado === 'ERROR' || d.resultado === 'ANULADA' ? 'err' : ''}`}>
                            {d.resultado}
                          </span>
                        </div>
                      </div>
                      <p className="muted">
                        Tu respuesta: <strong>{d.tu_respuesta || 'Blanco'}</strong>
                        {!d.anulada && (
                          <>
                            {' '}| Correcta: <strong>{d.correcta}</strong>
                          </>
                        )}
                      </p>
                      {d.explicacion && <p className="muted">{d.explicacion}</p>}
                      {d.referencia_boe && <span className="badge">{d.referencia_boe}</span>}
                    </div>
                  ))}
                </>
              )}

              {correccionOficial.parte2 && (
                <>
                  <h3 style={{ fontSize: '1rem', marginTop: '1rem', marginBottom: '0.5rem' }}>
                    Detalle Parte 2 (corte: {correccionOficial.corte_directo_pct_aplicado}% · {correccionOficial.parte2.aciertos} aciertos, {correccionOficial.parte2.errores} errores, {correccionOficial.parte2.en_blanco} blanco)
                  </h3>
                  {correccionOficial.parte2.detalle.map((d) => (
                    <div key={`p2-${d.pregunta_id}`} style={{ padding: '0.6rem 0', borderTop: '1px solid var(--border)' }}>
                      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                        <strong>
                          {d.numero_oficial ? `#${d.numero_oficial} ` : ''}
                          {d.enunciado}
                        </strong>
                        <div className="row">
                          <span className="badge">{etiquetaEstadoCorreccion(d.estado_correccion)}</span>
                          <span className={`badge ${d.resultado === 'ACIERTO' ? 'ok' : d.resultado === 'ERROR' || d.resultado === 'ANULADA' ? 'err' : ''}`}>
                            {d.resultado}
                          </span>
                        </div>
                      </div>
                      <p className="muted">
                        Tu respuesta: <strong>{d.tu_respuesta || 'Blanco'}</strong>
                        {!d.anulada && (
                          <>
                            {' '}| Correcta: <strong>{d.correcta}</strong>
                          </>
                        )}
                      </p>
                      {d.explicacion && <p className="muted">{d.explicacion}</p>}
                      {d.referencia_boe && <span className="badge">{d.referencia_boe}</span>}
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {/* MODO RÁPIDO (FSRS / TEST 10) */}
          {correccion && (
            <div className="card">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <h2 style={{ marginBottom: 0 }}>Resultado del repaso (-1/3)</h2>
                <button className="btn btn-secondary" onClick={cerrarSesion}>
                  Volver
                </button>
              </div>
              <div className="row" style={{ marginBottom: '0.75rem' }}>
                <span className={`badge ${correccion.resumen.aprobado_corte_25 ? 'ok' : 'err'}`}>
                  Nota: {correccion.resumen.nota_sobre_50} / 50 (dir. {correccion.resumen.puntuacion_directa})
                </span>
                <span className="badge ok">Aciertos: {correccion.resumen.aciertos}</span>
                <span className="badge err">Errores: {correccion.resumen.errores} (-{correccion.resumen.penalizacion_aplicada})</span>
                <span className="badge">En blanco: {correccion.resumen.en_blanco}</span>
              </div>
              {correccion.detalle.map((d: DetalleCorreccion) => (
                <div key={d.pregunta_id} style={{ padding: '0.6rem 0', borderTop: '1px solid var(--border)' }}>
                  <strong>{d.enunciado}</strong>
                  <p className="muted">
                    Tu respuesta: <strong>{d.tu_respuesta || 'Blanco'}</strong> | Correcta: <strong>{d.correcta}</strong> ({d.resultado})
                  </p>
                  {d.explicacion && <p className="muted">{d.explicacion}</p>}
                  {d.referencia_boe && <span className="badge">{d.referencia_boe}</span>}
                </div>
              ))}
            </div>
          )}

          {!oficial && !correccion && preguntas.length > 0 && (
            <div>
              {preguntas.map((p, idx) => (
                <div key={p.id} className="card">
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <strong>Pregunta {idx + 1}</strong>
                    <div className="row">
                      <span className="badge">{p.origen === 'OFICIAL' ? 'Oficial' : 'Propia/Demo'}</span>
                      <span className="badge">{p.bloque.replace('_', ' ')} · T{p.tema_numero}</span>
                    </div>
                  </div>
                  <p style={{ marginBottom: '0.75rem' }}>{p.enunciado}</p>
                  {(['A', 'B', 'C', 'D'] as const).map((letra) => (
                    <label key={letra} className="option-label">
                      <input
                        type="radio"
                        name={`q-${p.id}`}
                        checked={respuestas[p.id] === letra}
                        onChange={() => setRespuestas((prev) => ({ ...prev, [p.id]: letra }))}
                      />
                      <span>
                        <strong>{letra})</strong> {p[`opcion_${letra.toLowerCase()}` as 'opcion_a' | 'opcion_b' | 'opcion_c' | 'opcion_d']}
                      </span>
                    </label>
                  ))}
                  {respuestas[p.id] && (
                    <button
                      className="btn btn-secondary"
                      style={{ marginTop: '0.4rem', fontSize: '0.8rem', padding: '0.3rem 0.6rem' }}
                      onClick={() => setRespuestas((prev) => ({ ...prev, [p.id]: null }))}
                    >
                      Dejar en blanco
                    </button>
                  )}
                </div>
              ))}
              <div className="row">
                <button className="btn" onClick={handleCorregir}>
                  Corregir y actualizar FSRS
                </button>
                <button className="btn btn-secondary" onClick={cerrarSesion}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MIS APUNTES + CRUCE BOE */}
      {tab === 'apuntes' && (
        <div className="grid-2">
          <div className="card">
            <h2>Nuevo apunte privado</h2>
            <form onSubmit={handleGuardarApunte}>
              <input
                className="input"
                placeholder="Título (ej: Resumen CCN-STIC 800 / ENS)"
                value={tituloApunte}
                onChange={(e) => setTituloApunte(e.target.value)}
              />
              <textarea
                className="textarea"
                placeholder="Escribe o pega tus apuntes. Menciona artículos (ej: art. 21, artículo 14) para cruzarlos con el BOE..."
                value={contenidoApunte}
                onChange={(e) => setContenidoApunte(e.target.value)}
              />
              <button className="btn" type="submit">Guardar apunte</button>
            </form>
          </div>

          <div>
            {apuntes.map((a) => (
              <div key={a.id} className="card">
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <strong>{a.titulo}</strong>
                  <button className="btn btn-secondary" onClick={() => handleCruzar(a.id)}>
                    Cruzar con BOE
                  </button>
                </div>
                <p className="muted">{a.extracto}...</p>
              </div>
            ))}

            {cruceBOE && (
              <div className="card">
                <h2>Cruce BOE: {cruceBOE.titulo}</h2>
                <p className="muted" style={{ marginBottom: '0.6rem' }}>
                  Referencias detectadas: {cruceBOE.referencias_detectadas.join(', ') || 'Ninguna'}
                </p>
                {cruceBOE.articulos_boe_relacionados.map((art: any) => (
                  <div key={art.id} style={{ padding: '0.5rem 0', borderTop: '1px solid var(--border)' }}>
                    <span className="badge">{art.nombre_corto} — {art.numero_articulo}</span>
                    <p className="muted" style={{ marginTop: '0.3rem' }}>{art.extracto}...</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AUDIO-REPASO */}
      {tab === 'audio' && (
        <div className="card">
          <h2>Cápsula de Audio-Repaso (Fallos FSRS)</h2>
          <p className="muted" style={{ marginBottom: '1rem' }}>
            Genera un guion y un audio MP3 local centrado en las preguntas que más fallas o que te toca repasar hoy.
          </p>
          <button className="btn" onClick={handleGenerarAudio} disabled={loadingAudio}>
            {loadingAudio ? 'Generando cápsula...' : 'Generar cápsula de hoy'}
          </button>

          {audioData && (
            <div style={{ marginTop: '1.25rem' }}>
              <div className="row" style={{ marginBottom: '0.75rem' }}>
                <span className="badge">Modo: {audioData.modo}</span>
                <span className="badge">{audioData.preguntas_incluidas} preguntas</span>
              </div>
              {audioData.aviso && (
                <p className="muted" style={{ marginBottom: '0.75rem' }}>{audioData.aviso}</p>
              )}
              {audioData.archivo_mp3 && (
                <audio controls src={audioData.archivo_mp3} style={{ width: '100%', marginBottom: '1rem' }} />
              )}
              <pre className="guion">{audioData.guion_texto}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
