import { useEffect, useState } from 'react';
import {
  buscarBOE,
  corregirSimulacro,
  corregirSimulacroOficial,
  crearApunte,
  cruzarApunteBOE,
  generarCapsulaAudio,
  generarSimulacro,
  generarSimulacroOficial,
  getConvocatoria,
  listarApuntes,
  type RespuestaLetra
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

export default function App() {
  const [tab, setTab] = useState<Tab>('boe');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('opocore-theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('opocore-theme', theme);
  }, [theme]);

  const [conv, setConv] = useState<any>(null);
  const [errorUI, setErrorUI] = useState<string | null>(null);

  // Estado Buscador BOE
  const [queryBOE, setQueryBOE] = useState('silencio administrativo');
  const [resBOE, setResBOE] = useState<any[]>([]);
  const [loadingBOE, setLoadingBOE] = useState(false);
  const [articuloAbierto, setArticuloAbierto] = useState<number | null>(null);

  // Estado Simulacro normal (FSRS / Aleatorio)
  const [preguntas, setPreguntas] = useState<any[]>([]);
  const [respuestas, setRespuestas] = useState<Record<number, RespuestaLetra>>({});
  const [correccion, setCorreccion] = useState<any>(null);

  // Estado Simulacro Oficial TAI 1188 (Parte 1 + Parte 2 elegible + 120 min)
  const [oficial, setOficial] = useState<any>(null);
  const [parteActiva, setParteActiva] = useState<1 | 2>(1);
  const [supuestoElegido, setSupuestoElegido] = useState<string | null>(null);
  const [cortePct, setCortePct] = useState<number>(30);
  const [respOficialP1, setRespOficialP1] = useState<Record<number, RespuestaLetra>>({});
  const [respOficialP2, setRespOficialP2] = useState<Record<number, RespuestaLetra>>({});
  const [correccionOficial, setCorreccionOficial] = useState<any>(null);
  const [segundosRestantes, setSegundosRestantes] = useState<number>(0);

  // Estado Apuntes
  const [apuntes, setApuntes] = useState<any[]>([]);
  const [tituloApunte, setTituloApunte] = useState('');
  const [contenidoApunte, setContenidoApunte] = useState('');
  const [cruceBOE, setCruceBOE] = useState<any>(null);

  // Estado Audio
  const [audioData, setAudioData] = useState<any>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);

  useEffect(() => {
    getConvocatoria()
      .then(setConv)
      .catch(() => setErrorUI('No se pudo cargar la convocatoria 1188.'));
    listarApuntes()
      .then(setApuntes)
      .catch(() => setErrorUI('No se pudieron cargar los apuntes.'));
  }, []);

  // Cronómetro en vivo para el Simulacro Oficial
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

  async function handleBuscarBOE(e: React.FormEvent) {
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

  async function handleIniciarSimulacro(modo: 'fsrs' | 'convocatoria') {
    setErrorUI(null);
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

  async function handleIniciarOficial() {
    setErrorUI(null);
    setPreguntas([]);
    setCorreccion(null);
    setCorreccionOficial(null);
    setRespOficialP1({});
    setRespOficialP2({});
    setSupuestoElegido(null);
    setParteActiva(1);
    try {
      const data = await generarSimulacroOficial();
      setOficial(data);
      setSegundosRestantes((data.duracion_minutos || 120) * 60);
    } catch (err: any) {
      setErrorUI(err.message || 'Error cargando el simulacro oficial TAI 1188.');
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
      const supObj = (oficial.supuestos || []).find((s: any) => s.codigo === supuestoElegido);
      const preguntasP2 = supObj ? supObj.preguntas : [];

      const payload = {
        supuesto_elegido: supuestoElegido,
        corte_directo_pct: cortePct / 100,
        respuestas_parte1: oficial.parte1.map((p: any) => ({
          pregunta_id: p.id,
          respuesta: respOficialP1[p.id] ?? null,
          es_reserva: p.es_reserva
        })),
        respuestas_parte2: preguntasP2.map((p: any) => ({
          pregunta_id: p.id,
          respuesta: respOficialP2[p.id] ?? null,
          es_reserva: p.es_reserva
        }))
      };
      const res = await corregirSimulacroOficial(payload);
      setCorreccionOficial(res);
    } catch (err: any) {
      setErrorUI(err.message || 'Error corrigiendo el ejercicio oficial.');
    }
  }

  async function handleGuardarApunte(e: React.FormEvent) {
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

  const supuestoActivoObj =
    oficial?.supuestos?.find((s: any) => s.codigo === supuestoElegido) || null;

  return (
    <div className="app-shell">
      <header className="header">
        <div>
          <h1>OpoCore — {conv ? `Cuerpo ${conv.codigo}` : 'Cargando...'}</h1>
          <span>
            {conv?.nombre || 'Cuerpo de Técnicos Auxiliares de Informática de la Administración del Estado'}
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

      {/* TAB 2: SIMULACRO Y FSRS */}
      {tab === 'simulacro' && (
        <div>
          <div className="card row" style={{ justifyContent: 'space-between' }}>
            <div className="row">
              <button className="btn" onClick={handleIniciarOficial}>
                Simulacro Oficial TAI 1188 (120 min)
              </button>
              <button className="btn btn-secondary" onClick={() => handleIniciarSimulacro('fsrs')}>
                Repaso Inteligente (FSRS)
              </button>
              <button className="btn btn-secondary" onClick={() => handleIniciarSimulacro('convocatoria')}>
                Simulacro Aleatorio
              </button>
            </div>
            <label className="row muted" style={{ fontSize: '0.85rem' }}>
              Corte CPS (≥ 30%):
              <input
                type="number"
                min={30}
                max={80}
                value={cortePct}
                onChange={(e) =>
                  setCortePct(Math.max(30, Math.min(80, Number(e.target.value) || 30)))
                }
                className="input"
                style={{ width: '70px', marginBottom: 0, padding: '0.35rem 0.5rem' }}
              />
              %
            </label>
          </div>

          {/* MODO SIMULACRO OFICIAL TAI 1188 */}
          {oficial && !correccionOficial && (
            <div>
              <div className="card row" style={{ justifyContent: 'space-between' }}>
                <div className="row">
                  <button
                    className={parteActiva === 1 ? 'btn' : 'btn btn-secondary'}
                    onClick={() => setParteActiva(1)}
                  >
                    Parte 1: Cuestionario ({oficial.parte1.length})
                  </button>
                  <button
                    className={parteActiva === 2 ? 'btn' : 'btn btn-secondary'}
                    onClick={() => setParteActiva(2)}
                  >
                    Parte 2: Supuesto ({supuestoActivoObj ? supuestoActivoObj.preguntas.length : 'Sin elegir'})
                  </button>
                </div>
                <span className={`badge ${segundosRestantes === 0 ? 'err' : ''}`}>
                  {segundosRestantes === 0
                    ? 'TIEMPO AGOTADO'
                    : formatearTiempo(segundosRestantes)}
                </span>
              </div>

              {parteActiva === 1 &&
                oficial.parte1.map((p: any) => (
                  <div key={p.id} className="card">
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <strong>
                        Pregunta {p.orden} {p.es_reserva ? '(RESERVA)' : ''}
                      </strong>
                      <span className="badge">{p.bloque} · Tema {p.tema_numero}</span>
                    </div>
                    <p style={{ marginBottom: '0.75rem' }}>{p.enunciado}</p>
                    {(['A', 'B', 'C', 'D'] as const).map((letra) => (
                      <label key={letra} className="option-label">
                        <input
                          type="radio"
                          name={`of-p1-${p.id}`}
                          checked={respOficialP1[p.id] === letra}
                          onChange={() => setRespOficialP1((prev) => ({ ...prev, [p.id]: letra }))}
                        />
                        <span>
                          <strong>{letra})</strong> {p[`opcion_${letra.toLowerCase()}`]}
                        </span>
                      </label>
                    ))}
                    {respOficialP1[p.id] && (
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

              {parteActiva === 2 && (
                <div>
                  <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
                    <h2>Elige un único supuesto práctico</h2>
                    <p className="muted" style={{ marginBottom: '0.75rem' }}>
                      Si no seleccionas ningún supuesto al entregar, la Segunda Parte no se corregirá.
                    </p>
                    <div className="row">
                      {(oficial.supuestos || []).map((s: any) => (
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

                  {supuestoActivoObj && (
                    <div>
                      <div className="card">
                        <h2>{supuestoActivoObj.titulo}</h2>
                        <p>{supuestoActivoObj.enunciado}</p>
                      </div>
                      {supuestoActivoObj.preguntas.map((p: any) => (
                        <div key={p.id} className="card">
                          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <strong>
                              Pregunta {p.orden} {p.es_reserva ? '(RESERVA)' : ''}
                            </strong>
                            <span className="badge">{p.bloque} · Tema {p.tema_numero}</span>
                          </div>
                          <p style={{ marginBottom: '0.75rem' }}>{p.enunciado}</p>
                          {(['A', 'B', 'C', 'D'] as const).map((letra) => (
                            <label key={letra} className="option-label">
                              <input
                                type="radio"
                                name={`of-p2-${p.id}`}
                                checked={respOficialP2[p.id] === letra}
                                onChange={() => setRespOficialP2((prev) => ({ ...prev, [p.id]: letra }))}
                              />
                              <span>
                                <strong>{letra})</strong> {p[`opcion_${letra.toLowerCase()}`]}
                              </span>
                            </label>
                          ))}
                          {respOficialP2[p.id] && (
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

              <button className="btn" onClick={handleCorregirOficial}>
                Entregar Ejercicio Único (Corregir Parte 1 y Parte 2)
              </button>
            </div>
          )}

          {/* RESULTADO SIMULACRO OFICIAL */}
          {correccionOficial && (
            <div className="card">
              <h2>Acta de Corrección — Simulacro Oficial TAI 1188</h2>
              <p style={{ marginBottom: '0.75rem' }}>
                <span className={`badge ${correccionOficial.apto ? 'ok' : 'err'}`}>
                  {correccionOficial.apto ? 'APTO' : 'NO APTO'}
                </span>{' '}
                <strong>{correccionOficial.motivo}</strong>
              </p>
              <div className="row" style={{ marginBottom: '0.75rem' }}>
                <span className="badge">Nota Final: {correccionOficial.nota_final_sobre_100} / 100</span>
                <span className={`badge ${correccionOficial.parte1.supera_corte_25 ? 'ok' : 'err'}`}>
                  P1: {correccionOficial.parte1.nota_sobre_50} / 50 (directa:{' '}
                  {correccionOficial.parte1.puntuacion_directa} / mín.{' '}
                  {correccionOficial.parte1.minimo_directo_exigido})
                </span>
                {correccionOficial.parte2 && (
                  <span className={`badge ${correccionOficial.parte2.supera_corte_25 ? 'ok' : 'err'}`}>
                    P2: {correccionOficial.parte2.nota_sobre_50} / 50 (directa:{' '}
                    {correccionOficial.parte2.puntuacion_directa} / mín.{' '}
                    {correccionOficial.parte2.minimo_directo_exigido})
                  </span>
                )}
              </div>

              {correccionOficial.criterios_desempate && (
                <p className="muted" style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
                  Datos de desempate — 1.º directa P2:{' '}
                  <strong>{correccionOficial.criterios_desempate.puntuacion_directa_p2}</strong> · 2.º aciertos P2:{' '}
                  <strong>{correccionOficial.criterios_desempate.aciertos_p2}</strong> · 3.º aciertos P1:{' '}
                  <strong>{correccionOficial.criterios_desempate.aciertos_p1}</strong> · 4.º errores P2:{' '}
                  <strong>{correccionOficial.criterios_desempate.errores_p2}</strong> · 5.º errores P1:{' '}
                  <strong>{correccionOficial.criterios_desempate.errores_p1}</strong>
                </p>
              )}

              <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>
                Detalle Parte 1 (corte aplicado: {correccionOficial.corte_directo_pct_aplicado}%)
              </h3>
              {correccionOficial.parte1.detalle.map((d: any) => (
                <div key={`p1-${d.pregunta_id}`} style={{ padding: '0.6rem 0', borderTop: '1px solid var(--border)' }}>
                  <strong>
                    {d.enunciado} {d.es_reserva ? '(RESERVA)' : ''}
                  </strong>
                  <p className="muted">
                    Tu respuesta: <strong>{d.tu_respuesta || 'Blanco'}</strong> | Correcta:{' '}
                    <strong>{d.correcta}</strong> ({d.resultado})
                  </p>
                  {d.explicacion && <p className="muted">{d.explicacion}</p>}
                  {d.referencia_boe && <span className="badge">{d.referencia_boe}</span>}
                </div>
              ))}

              {correccionOficial.parte2 && (
                <>
                  <h3 style={{ fontSize: '1rem', marginTop: '1rem', marginBottom: '0.5rem' }}>
                    Detalle Parte 2 ({correccionOficial.supuesto_elegido})
                  </h3>
                  {correccionOficial.parte2.detalle.map((d: any) => (
                    <div key={`p2-${d.pregunta_id}`} style={{ padding: '0.6rem 0', borderTop: '1px solid var(--border)' }}>
                      <strong>
                        {d.enunciado} {d.es_reserva ? '(RESERVA)' : ''}
                      </strong>
                      <p className="muted">
                        Tu respuesta: <strong>{d.tu_respuesta || 'Blanco'}</strong> | Correcta:{' '}
                        <strong>{d.correcta}</strong> ({d.resultado})
                      </p>
                      {d.explicacion && <p className="muted">{d.explicacion}</p>}
                      {d.referencia_boe && <span className="badge">{d.referencia_boe}</span>}
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {/* MODO NORMAL (FSRS / ALEATORIO) */}
          {correccion && (
            <div className="card">
              <h2>Resultado del simulacro (-1/3)</h2>
              <div className="row" style={{ marginBottom: '0.75rem' }}>
                <span className={`badge ${correccion.resumen.aprobado_corte_25 ? 'ok' : 'err'}`}>
                  Nota: {correccion.resumen.nota_sobre_50} / 50 (directa:{' '}
                  {correccion.resumen.puntuacion_directa})
                </span>
                <span className="badge ok">Aciertos: {correccion.resumen.aciertos}</span>
                <span className="badge err">
                  Errores: {correccion.resumen.errores} (-{correccion.resumen.penalizacion_aplicada})
                </span>
                <span className="badge">En blanco: {correccion.resumen.en_blanco}</span>
              </div>
              {correccion.detalle.map((d: any) => (
                <div key={d.pregunta_id} style={{ padding: '0.6rem 0', borderTop: '1px solid var(--border)' }}>
                  <strong>{d.enunciado}</strong>
                  <p className="muted">
                    Tu respuesta: <strong>{d.tu_respuesta || 'Blanco'}</strong> | Correcta:{' '}
                    <strong>{d.correcta}</strong> ({d.resultado})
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
                    <span className="badge">{p.bloque} · Tema {p.tema_numero}</span>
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
                        <strong>{letra})</strong> {p[`opcion_${letra.toLowerCase()}`]}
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
              <button className="btn" onClick={handleCorregir}>
                Corregir y actualizar FSRS
              </button>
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
