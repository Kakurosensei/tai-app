PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- 1. CONVOCATORIAS (Plantillas configurables)
CREATE TABLE IF NOT EXISTS convocatorias (
    id TEXT PRIMARY KEY,              -- ej: 'age-tai-1188-2026'
    codigo TEXT NOT NULL,             -- ej: '1188'
    nombre TEXT NOT NULL,
    organismo TEXT NOT NULL,
    boe_cve TEXT,                     -- CVE del BOE cuando esté disponible
    penalizacion_error REAL DEFAULT 0.3333333333333333,
    config_turnos_json TEXT NOT NULL, -- Reglas del turno libre
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. TEMAS DE CADA CONVOCATORIA
CREATE TABLE IF NOT EXISTS temas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    convocatoria_id TEXT NOT NULL,
    bloque TEXT NOT NULL,             -- 'BLOQUE_I' | 'BLOQUE_II' | 'BLOQUE_III' | 'BLOQUE_IV'
    numero INTEGER NOT NULL,
    titulo TEXT NOT NULL,
    FOREIGN KEY (convocatoria_id) REFERENCES convocatorias(id) ON DELETE CASCADE
);

-- 3. SUPUESTOS PRÁCTICOS (Permite elegir 1 entre varios, p.ej. II+III vs II+IV)
CREATE TABLE IF NOT EXISTS supuestos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    convocatoria_id TEXT NOT NULL,
    codigo TEXT NOT NULL,             -- ej: 'OPT_A_II_III' | 'OPT_B_II_IV'
    titulo TEXT NOT NULL,
    bloques_json TEXT NOT NULL,       -- ej: '["BLOQUE_II","BLOQUE_III"]'
    enunciado TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(convocatoria_id, codigo),
    FOREIGN KEY (convocatoria_id) REFERENCES convocatorias(id) ON DELETE CASCADE
);

-- 4. BIBLIOTECA GLOBAL BOE
CREATE TABLE IF NOT EXISTS leyes (
    id TEXT PRIMARY KEY,
    nombre_corto TEXT NOT NULL,
    nombre_completo TEXT NOT NULL,
    fecha_consolidacion TEXT
);

CREATE TABLE IF NOT EXISTS leyes_articulos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ley_id TEXT NOT NULL,
    numero_articulo TEXT NOT NULL,
    titulo TEXT,
    contenido TEXT NOT NULL,
    boe_bloque_id TEXT,
    FOREIGN KEY (ley_id) REFERENCES leyes(id) ON DELETE CASCADE
);

CREATE VIRTUAL TABLE IF NOT EXISTS leyes_articulos_fts USING fts5(
    numero_articulo,
    titulo,
    contenido,
    content='leyes_articulos',
    content_rowid='id'
);

CREATE TABLE IF NOT EXISTS tema_articulos (
    tema_id INTEGER NOT NULL,
    articulo_id INTEGER NOT NULL,
    PRIMARY KEY (tema_id, articulo_id),
    FOREIGN KEY (tema_id) REFERENCES temas(id) ON DELETE CASCADE,
    FOREIGN KEY (articulo_id) REFERENCES leyes_articulos(id) ON DELETE CASCADE
);

-- 5. CAPA PRIVADA DEL USUARIO (Apuntes + triggers FTS5 en O(1))
CREATE TABLE IF NOT EXISTS apuntes_usuario (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id TEXT NOT NULL DEFAULT 'local-user',
    tema_id INTEGER,
    titulo TEXT NOT NULL,
    contenido TEXT NOT NULL,
    origen_archivo TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tema_id) REFERENCES temas(id) ON DELETE SET NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS apuntes_usuario_fts USING fts5(
    titulo,
    contenido,
    content='apuntes_usuario',
    content_rowid='id'
);

CREATE TRIGGER IF NOT EXISTS apuntes_ai AFTER INSERT ON apuntes_usuario BEGIN
  INSERT INTO apuntes_usuario_fts(rowid, titulo, contenido)
  VALUES (new.id, new.titulo, new.contenido);
END;

CREATE TRIGGER IF NOT EXISTS apuntes_ad AFTER DELETE ON apuntes_usuario BEGIN
  INSERT INTO apuntes_usuario_fts(apuntes_usuario_fts, rowid, titulo, contenido)
  VALUES ('delete', old.id, old.titulo, old.contenido);
END;

CREATE TRIGGER IF NOT EXISTS apuntes_au AFTER UPDATE ON apuntes_usuario BEGIN
  INSERT INTO apuntes_usuario_fts(apuntes_usuario_fts, rowid, titulo, contenido)
  VALUES ('delete', old.id, old.titulo, old.contenido);
  INSERT INTO apuntes_usuario_fts(rowid, titulo, contenido)
  VALUES (new.id, new.titulo, new.contenido);
END;

-- 6. BANCO DE PREGUNTAS Y REPETICIÓN ESPACIADA (FSRS)
CREATE TABLE IF NOT EXISTS preguntas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tema_id INTEGER NOT NULL,
    supuesto_id INTEGER,              -- NULL si tipo = 'TEORIA'
    articulo_id INTEGER,
    apunte_id INTEGER,
    tipo TEXT NOT NULL DEFAULT 'TEORIA' CHECK (tipo IN ('TEORIA', 'SUPUESTO')),
    enunciado TEXT NOT NULL,
    opcion_a TEXT NOT NULL,
    opcion_b TEXT NOT NULL,
    opcion_c TEXT NOT NULL,
    opcion_d TEXT NOT NULL,
    correcta TEXT NOT NULL CHECK (correcta IN ('A', 'B', 'C', 'D')),
    explicacion TEXT,
    FOREIGN KEY (tema_id) REFERENCES temas(id) ON DELETE CASCADE,
    FOREIGN KEY (supuesto_id) REFERENCES supuestos(id) ON DELETE CASCADE,
    FOREIGN KEY (articulo_id) REFERENCES leyes_articulos(id) ON DELETE SET NULL,
    FOREIGN KEY (apunte_id) REFERENCES apuntes_usuario(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS progreso_fsrs (
    usuario_id TEXT NOT NULL DEFAULT 'local-user',
    pregunta_id INTEGER NOT NULL,
    estabilidad REAL DEFAULT 0,
    dificultad REAL DEFAULT 5,
    repeticiones INTEGER DEFAULT 0,
    fallos INTEGER DEFAULT 0,
    proxima_revision DATETIME DEFAULT CURRENT_TIMESTAMP,
    ultima_revision DATETIME,
    PRIMARY KEY (usuario_id, pregunta_id),
    FOREIGN KEY (pregunta_id) REFERENCES preguntas(id) ON DELETE CASCADE
);
