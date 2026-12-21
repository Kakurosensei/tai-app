export interface EstadoFSRS {
  estabilidad: number;   // Días estimados hasta bajar del 90% de retención
  dificultad: number;    // Escala 1 (fácil) a 10 (muy difícil)
  repeticiones: number;
  fallos: number;
}

export interface ResultadoFSRS extends EstadoFSRS {
  proxima_revision: string; // 'YYYY-MM-DD HH:MM:SS' (UTC, formato nativo SQLite)
}

function toSqliteUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Calificación:
 * 1 = Fallo (Otra vez)
 * 2 = Difícil
 * 3 = Bien (Acierto normal)
 * 4 = Fácil
 */
export function calcularSiguienteRevision(
  actual: EstadoFSRS,
  calificacion: 1 | 2 | 3 | 4
): ResultadoFSRS {
  let { estabilidad, dificultad, repeticiones, fallos } = actual;

  if (calificacion === 1) {
    // Fallo: reinicia estabilidad y sube dificultad
    fallos += 1;
    repeticiones = 0;
    estabilidad = 0.5; // Repasar en 12 horas
    dificultad = Math.min(10, Number((dificultad + 1.2).toFixed(2)));
  } else {
    repeticiones += 1;
    if (repeticiones === 1) {
      estabilidad = calificacion === 2 ? 1 : calificacion === 3 ? 2 : 4;
    } else {
      const multiplicador = calificacion === 2 ? 1.3 : calificacion === 3 ? 2.1 : 2.8;
      estabilidad = Math.max(1, Number((estabilidad * multiplicador).toFixed(2)));
    }
    const deltaDif = calificacion === 2 ? 0.3 : calificacion === 3 ? -0.2 : -0.6;
    dificultad = Math.min(10, Math.max(1, Number((dificultad + deltaDif).toFixed(2))));
  }

  const msSumar = estabilidad * 24 * 60 * 60 * 1000;

  return {
    estabilidad,
    dificultad,
    repeticiones,
    fallos,
    proxima_revision: toSqliteUtc(Date.now() + msSumar)
  };
}
