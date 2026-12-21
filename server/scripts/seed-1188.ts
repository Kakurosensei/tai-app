import { db, initDb } from '../src/db/database.js';

initDb();

const CONVOCATORIA_ID = 'age-tai-1188-2026';

const configTurnos = {
  libre: {
    plazas_total: 1103,
    plazas_discapacidad: 183,
    duracion_minutos: 120,
    penalizacion_divisor: 3,
    corte_directo_min_pct: 30,
    parte1: {
      preguntas: 80,
      reserva: 5,
      bloques: ['BLOQUE_I', 'BLOQUE_II', 'BLOQUE_III', 'BLOQUE_IV'],
      min_puntos: 25,
      max_puntos: 50
    },
    parte2: {
      preguntas: 20,
      reserva: 5,
      supuestos_propuestos: 2,
      supuestos_elegibles: 1,
      opciones_bloques: [
        ['BLOQUE_II', 'BLOQUE_III'],
        ['BLOQUE_II', 'BLOQUE_IV']
      ],
      min_puntos: 25,
      max_puntos: 50,
      tipo: 'SUPUESTO'
    }
  }
};

const temasBloqueI: string[] = [
  'La Constitución Española de 1978. Derechos y deberes fundamentales. Su garantía y suspensión. La Corona: funciones constitucionales del Rey.',
  'Las Cortes Generales: atribuciones del Congreso de los Diputados y del Senado. El Tribunal Constitucional: composición y atribuciones. El Defensor del Pueblo.',
  'El Gobierno: composición, nombramiento y cese. Las funciones del Gobierno. Relaciones entre el Gobierno y las Cortes Generales.',
  'El texto refundido del Estatuto Básico del Empleado Público y demás normativa de aplicación: derechos y deberes, formas de provisión de puestos, promoción interna y carrera profesional; situaciones administrativas, incompatibilidades y régimen sancionador. La Ley 19/2013, de 9 de diciembre, de transparencia, acceso a la información pública y buen gobierno. La Agenda 2030 y los Objetivos de Desarrollo Sostenible.',
  'Políticas de igualdad y contra la violencia de género. Políticas de igualdad de trato y no discriminación de las personas LGTBI. Discapacidad y dependencia: régimen jurídico.',
  'La sociedad de la información. Identidad y firma electrónica: régimen jurídico. El DNI electrónico. La Agenda Digital para España.',
  'La protección de datos personales y su régimen jurídico: principios, derechos y obligaciones. Derechos digitales. Reglamento europeo de inteligencia artificial y su adaptación al ordenamiento jurídico español.',
  'Acceso electrónico de los ciudadanos a los servicios públicos y normativa de desarrollo. La gestión electrónica de los procedimientos administrativos: registros, notificaciones y uso de medios electrónicos. Esquema Nacional de Seguridad y de Interoperabilidad. Guías CCN-STIC 800. Normas técnicas de Interoperabilidad.',
  'Instrumentos para el acceso electrónico a las Administraciones públicas: sedes electrónicas, canales y puntos de acceso, identificación y autenticación. Infraestructuras y servicios comunes en materia de administración electrónica.'
];

const temasBloqueII: string[] = [
  'Informática básica. Representación y comunicación de la información: elementos constitutivos de un sistema de información. Características y funciones. Arquitectura de ordenadores. Componentes internos de los equipos microinformáticos.',
  'Periféricos: conectividad y administración. Elementos de impresión. Elementos de almacenamiento. Elementos de visualización y digitalización. Elementos de videoconferencia.',
  'Tipos abstractos y estructuras de datos. Organizaciones de ficheros. Algoritmos. Formatos de información y ficheros.',
  'Sistemas operativos. Características y elementos constitutivos. Sistemas Windows. Sistemas Unix y Linux. Sistemas operativos para dispositivos móviles.',
  'Sistemas de gestión de bases de datos relacionales, orientados a objetos y NoSQL: características y componentes.',
  'Fundamentos de inteligencia artificial, tecnologías asociadas y áreas de aplicación. Uso responsable y riesgos. Inteligencia de negocio y cuadros de mando. OLTP y OLAP.'
];

const temasBloqueIII: string[] = [
  'Modelado de datos, metodologías y reglas. Entidades, atributos y relaciones. Diseño de bases de datos. Diseño lógico y físico. El modelo lógico relacional. Normalización.',
  'Lenguajes de programación. Representación de tipos de datos. Operadores. Instrucciones condicionales. Bucles y recursividad. Procedimientos, funciones y parámetros. Vectores y registros. Estructura de un programa.',
  'Lenguajes de interrogación de bases de datos. Estándar ANSI SQL. Procedimientos almacenados. Eventos y disparadores.',
  'Diseño y programación orientada a objetos. Elementos y componentes software: objetos, clases, herencia, métodos, sobrecarga. Ventajas e inconvenientes. Patrones de diseño y lenguaje de modelado unificado (UML).',
  'Arquitectura Java EE/Jakarta EE y plataforma .NET: componentes, persistencia y seguridad. Características, elementos, lenguajes y funciones en ambos entornos. Desarrollo de interfaces.',
  'Arquitectura de sistemas cliente/servidor y multicapas: componentes y operación. Arquitecturas de servicios web y protocolos asociados.',
  'Aplicaciones web. Desarrollo web front-end y en servidor, multiplataforma y multidispositivo. Lenguajes: HTML, XML y sus derivaciones. Navegadores y lenguajes de programación web. Lenguajes de script.',
  'Accesibilidad, diseño universal y usabilidad. Acceso y usabilidad de las tecnologías, productos y servicios relacionados con la sociedad de la información. Confidencialidad y disponibilidad de la información en puestos de usuario final. Conceptos de seguridad en el desarrollo de los sistemas.',
  'Repositorios: estructura y actualización. Generación de código y documentación. Metodologías de desarrollo de aplicaciones: enfoques clásicos y ágiles. Modelos de integración continua: herramientas y aplicaciones. Pruebas. Programas para control de versiones. Plataformas de desarrollo colaborativo de software.'
];

const temasBloqueIV: string[] = [
  'Administración del sistema operativo y software de base. Actualización, mantenimiento y reparación del sistema operativo.',
  'Administración de bases de datos. Sistemas de almacenamiento y su virtualización. Políticas, sistemas y procedimientos de backup y su recuperación. Backup de sistemas físicos y virtuales. Virtualización de sistemas y virtualización de puestos de usuario.',
  'Administración de servidores de correo electrónico y sus protocolos. Administración de contenedores y microservicios. Cloud Computing. IaaS, PaaS, SaaS. Nubes privadas, públicas e híbridas.',
  'Administración de redes de área local. Gestión de usuarios. Gestión de dispositivos. Monitorización y control de tráfico.',
  'Conceptos de seguridad de los sistemas de información. Seguridad física. Seguridad lógica. Amenazas y vulnerabilidades. Técnicas criptográficas y protocolos seguros. Mecanismos de firma digital. Infraestructura física de un CPD: acondicionamiento y equipamiento. Sistemas de gestión de incidencias. Control remoto de puestos de usuario.',
  'Comunicaciones. Medios de transmisión. Modos de comunicación. Equipos terminales y equipos de interconexión y conmutación. Redes de comunicaciones. Redes de conmutación y redes de difusión. Comunicaciones móviles e inalámbricas.',
  'El modelo TCP/IP y el modelo de referencia de interconexión de sistemas abiertos (OSI) de ISO. Protocolos TCP/IP.',
  'Internet: arquitectura de red. Origen, evolución y estado actual. Principales servicios. Protocolos HTTP, HTTPS y SSL/TLS.',
  'Seguridad y protección en redes de comunicaciones. Seguridad perimetral. Acceso remoto seguro a redes. Redes privadas virtuales (VPN). Seguridad en el puesto del usuario.',
  'Redes locales. Tipología. Técnicas de transmisión. Métodos de acceso. Dispositivos de interconexión.'
];

const seed = db.transaction(() => {
  db.prepare(`
    INSERT OR REPLACE INTO convocatorias (
      id, codigo, nombre, organismo, boe_cve, penalizacion_error, config_turnos_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    CONVOCATORIA_ID,
    '1188',
    'Cuerpo de Técnicos Auxiliares de Informática de la Administración del Estado',
    'Ministerio para la Transformación Digital y de la Función Pública — SEFP',
    null,
    1 / 3,
    JSON.stringify(configTurnos)
  );

  db.prepare('DELETE FROM temas WHERE convocatoria_id = ?').run(CONVOCATORIA_ID);

  const insertTema = db.prepare(`
    INSERT INTO temas (convocatoria_id, bloque, numero, titulo)
    VALUES (?, ?, ?, ?)
  `);

  temasBloqueI.forEach((t, i) => insertTema.run(CONVOCATORIA_ID, 'BLOQUE_I', i + 1, t));
  temasBloqueII.forEach((t, i) => insertTema.run(CONVOCATORIA_ID, 'BLOQUE_II', i + 1, t));
  temasBloqueIII.forEach((t, i) => insertTema.run(CONVOCATORIA_ID, 'BLOQUE_III', i + 1, t));
  temasBloqueIV.forEach((t, i) => insertTema.run(CONVOCATORIA_ID, 'BLOQUE_IV', i + 1, t));
});

seed();

const count = db
  .prepare('SELECT COUNT(*) as total FROM temas WHERE convocatoria_id = ?')
  .get(CONVOCATORIA_ID) as { total: number };

console.log(`✅ Convocatoria TAI 1188 cargada (${count.total} temas en SQLite).`);
