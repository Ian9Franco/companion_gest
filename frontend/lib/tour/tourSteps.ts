/**
 * Definición declarativa del tour guiado interactivo de Companion Gest.
 * Cada paso usa segmentos tipados (`{ text, bold?: true }`) para resaltar
 * conceptos clave con negrita real sin usar `dangerouslySetInnerHTML`.
 */

export type TourSegment = {
  text: string;
  bold?: boolean;
};

export type TourCursorAction = "point" | "hover" | "click";

export type TourStep = {
  id: string;
  section: string;
  title: string;
  /** Ruta a la que navega automáticamente el tour si el usuario no está ahí. */
  route: string;
  /** Selector CSS prioritario (admite varios separados por coma). */
  selector: string;
  /** Acción visual que simula el cursor secundario (nunca destructiva). */
  cursorAction: TourCursorAction;
  /** Segmentos del texto descriptivo que se escriben progresivamente. */
  body: TourSegment[];
  /** Posición preferida del tooltip respecto al foco en desktop. */
  preferredPlacement?: "right" | "left" | "bottom" | "top";
};

export const TOUR_START_EVENT = "companion:start-tour";

export function startCompanionTour(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TOUR_START_EVENT));
}

export const COMPANION_TOUR_STEPS: TourStep[] = [
  {
    id: "sidebar-nav",
    section: "Navegación",
    title: "Barra lateral flotante",
    route: "/",
    selector: 'aside, nav[aria-label="Secciones"]',
    cursorAction: "hover",
    preferredPlacement: "right",
    body: [
      { text: "Desde acá te movés por toda la app: " },
      { text: "Dashboard, Planificador, Clientes, Tareas, Recursos, Equipo y Comisiones", bold: true },
      { text: ". Los íconos de " },
      { text: "Recursos y Clientes rotan suavemente", bold: true },
      { text: " mostrando sus integraciones. Abajo encontrás la versión, " },
      { text: "Privacidad", bold: true },
      { text: " y el selector de clima/estaciones." },
    ],
  },
  {
    id: "dynamic-island",
    section: "Navegación",
    title: "Dynamic Island",
    route: "/",
    selector: '[data-island-direct-trigger], header',
    cursorAction: "click",
    preferredPlacement: "bottom",
    body: [
      { text: "Tu centro de control siempre flotando: " },
      { text: "agenda del día, ícono animado del clima de Buenos Aires, Spotify, tema horario, historial y notificaciones", bold: true },
      { text: ". Al expandirla también abrís " },
      { text: "Buscar (⌘K), Tarea rápida y el acceso directo a Pinterest", bold: true },
      { text: "." },
    ],
  },
  {
    id: "season-weather",
    section: "Ambientación",
    title: "Estaciones y clima real",
    route: "/",
    selector: '[aria-label*="Animaciones de temporada"]',
    cursorAction: "click",
    preferredPlacement: "right",
    body: [
      { text: "Companion combina las " },
      { text: "4 estaciones de Argentina", bold: true },
      { text: " (con acumulación abajo) y el " },
      { text: "clima real de Buenos Aires vía OpenWeather", bold: true },
      { text: " sin pedir tu ubicación. Desde este botón podés probar " },
      { text: "Nublado, Llovizna, Lluvia y Tormenta con relámpagos", bold: true },
      { text: " tanto en la sidebar como en la Dynamic Island." },
    ],
  },
  {
    id: "dashboard-filters",
    section: "Dashboard",
    title: "Foco del día y clientes recientes",
    route: "/",
    selector: 'main h1, main',
    cursorAction: "point",
    preferredPlacement: "bottom",
    body: [
      { text: "Arrancás la jornada acá: " },
      { text: "saludo dinámico, toggle «Todo el equipo / Mis tareas»", bold: true },
      { text: " y las píldoras con los " },
      { text: "últimos 4 clientes visitados", bold: true },
      { text: ". El selector desplegable cambia solo al hacer clic para que no saltes de cuenta por accidente." },
    ],
  },
  {
    id: "dashboard-kpis",
    section: "Dashboard",
    title: "KPIs, presencia y mini-calendario",
    route: "/",
    selector: "main",
    cursorAction: "hover",
    preferredPlacement: "bottom",
    body: [
      { text: "Las tarjetas resumen muestran el " },
      { text: "estado real de producción y carga por integrante", bold: true },
      { text: ". El calendario derecho te deja ver qué vence hoy y " },
      { text: "crear eventos rápidos", bold: true },
      { text: " ligados a la fecha elegida sin salir del inicio." },
    ],
  },
  {
    id: "planner-views",
    section: "Planificador",
    title: "3 vistas sincronizadas",
    route: "/planner",
    selector: "main",
    cursorAction: "click",
    preferredPlacement: "bottom",
    body: [
      { text: "Trabajá sobre el calendario real en tres modos: " },
      { text: "Agenda Visual (01–31), Semana Drag & Drop y Mes Drag & Drop", bold: true },
      { text: ". Todo se actualiza en tiempo real y podés arrastrar entregas para reprogramarlas en segundos." },
    ],
  },
  {
    id: "planner-pdf",
    section: "Planificador",
    title: "Entregables, plataformas y PDF A4",
    route: "/planner",
    selector: "main",
    cursorAction: "point",
    preferredPlacement: "bottom",
    body: [
      { text: "Cada pieza registra " },
      { text: "plataforma (IG, IH, FB, TT, LI, YT, EM, X), conteos PUB / DIS / VID", bold: true },
      { text: " y archivos vinculados de Drive. A fin de mes generás el " },
      { text: "Informe Mensual PDF A4", bold: true },
      { text: " listo para enviar con la identidad visual de tu agencia." },
    ],
  },
  {
    id: "clients-directory",
    section: "Clientes 360°",
    title: "Directorio de cuentas y rubros",
    route: "/clients",
    selector: "main",
    cursorAction: "click",
    preferredPlacement: "bottom",
    body: [
      { text: "Alterná entre " },
      { text: "Activos y Archivados", bold: true },
      { text: ", filtrá por búsqueda instantánea y organizá las cuentas por " },
      { text: "rubros personalizados", bold: true },
      { text: ". Los integrantes sin permiso completo pueden " },
      { text: "solicitar acceso granular", bold: true },
      { text: " por cliente o plataforma." },
    ],
  },
  {
    id: "clients-radar",
    section: "Clientes 360°",
    title: "Resumen & Radar + credenciales colgantes",
    route: "/clients",
    selector: "main",
    cursorAction: "hover",
    preferredPlacement: "bottom",
    body: [
      { text: "Al abrir una ficha (/clients/[id]), en " },
      { text: "Resumen & Radar", bold: true },
      { text: " ves contactos copiables en 1 clic, protocolo, brief, " },
      { text: "Instagram orgánico (con historias bajo demanda) y hasta 3 competidores a la vez", bold: true },
      { text: ". Al tocar un post o historia cae una " },
      { text: "credencial colgante con física de péndulo", bold: true },
      { text: ", carrusel, video y botón para compartir directo al chat." },
    ],
  },
  {
    id: "clients-ads-web",
    section: "Clientes 360°",
    title: "Meta Ads, Tiendanube e Historial Git",
    route: "/clients",
    selector: "main",
    cursorAction: "point",
    preferredPlacement: "bottom",
    body: [
      { text: "Dentro de la misma ficha tenés " },
      { text: "Marketing & Ads (Meta Ads cacheado con gráficos área/línea)", bold: true },
      { text: ", la solapa " },
      { text: "Sitio web (Tiendanube OAuth con tabla de ventas colapsable)", bold: true },
      { text: " y un " },
      { text: "Historial tipo Git", bold: true },
      { text: ". Cada agencia conecta su propio portfolio en " },
      { text: "Conectar Meta Ads (token ads_read cifrado AES-256-GCM en BD)", bold: true },
      { text: " y vincula sus cuentas con " },
      { text: "Importar desde Meta", bold: true },
      { text: "." },
    ],
  },
  {
    id: "tasks-board",
    section: "Tareas",
    title: "Tablero Liquid Glass 3D Flip",
    route: "/tasks",
    selector: "main",
    cursorAction: "click",
    preferredPlacement: "bottom",
    body: [
      { text: "Siete estados operativos con " },
      { text: "tarjetas 3D de vidrio líquido", bold: true },
      { text: ": hacé clic en cualquier parte de la tarjeta (que no sea un botón) para " },
      { text: "girarla", bold: true },
      { text: " y ver detalles, subtareas, recibos de lectura e hilo en vivo. Si nadie la tomó, aparece " },
      { text: "Tomar tarea", bold: true },
      { text: "." },
    ],
  },
  {
    id: "tasks-list-links",
    section: "Tareas",
    title: "Vista Lista, Drive y Pines de Pinterest",
    route: "/tasks",
    selector: "main",
    cursorAction: "hover",
    preferredPlacement: "bottom",
    body: [
      { text: "En modo " },
      { text: "Lista (acordeón con EdgeLight)", bold: true },
      { text: " ordenás por " },
      { text: "cliente o antigüedad", bold: true },
      { text: ". Dentro de cada tarea podés vincular " },
      { text: "carpetas/archivos de Google Drive y Pines de Pinterest", bold: true },
      { text: ", dejar comentarios y enviarla con un clic al chat." },
    ],
  },
  {
    id: "resources-folders",
    section: "Recursos",
    title: "GlassFolder y Knowledge Base",
    route: "/resources",
    selector: "main",
    cursorAction: "hover",
    preferredPlacement: "bottom",
    body: [
      { text: "Tus links y " },
      { text: "Guías / SOPs internos", bold: true },
      { text: " viven organizados en carpetas " },
      { text: "GlassFolder", bold: true },
      { text: " con hojas que se abren al pasar el cursor, categorías personalizables, fijados y un drawer lateral con edición y comentarios." },
    ],
  },
  {
    id: "resources-drive",
    section: "Recursos",
    title: "Google Drive instantáneo",
    route: "/resources",
    selector: '[title*="Google Drive"], main',
    cursorAction: "click",
    preferredPlacement: "bottom",
    body: [
      { text: "Conectado por OAuth limitado con " },
      { text: "caché SWR instantáneo", bold: true },
      { text: ": ves tus archivos cacheados sin bloqueos mientras revalida en segundo plano. Si abrís una vista previa, " },
      { text: "la ventana flotante sigue abierta aunque cierres Drive", bold: true },
      { text: "." },
    ],
  },
  {
    id: "resources-pinterest",
    section: "Recursos",
    title: "Biblioteca visual de Pinterest API v5",
    route: "/resources",
    selector: '[title*="Pinterest"], main',
    cursorAction: "click",
    preferredPlacement: "bottom",
    body: [
      { text: "Una grilla " },
      { text: "Masonry nativa", bold: true },
      { text: " compartida por todo el equipo: " },
      { text: "OAuth 2.0 de solo lectura (o rotación de token cifrado AES-256-GCM desde la UI)", bold: true },
      { text: ", búsqueda, filtros por integrante, tablero, fecha y " },
      { text: "favoritos", bold: true },
      { text: "." },
    ],
  },
  {
    id: "team-chat",
    section: "Equipo",
    title: "Chat integrado como eje de todo",
    route: "/team",
    selector: "main",
    cursorAction: "click",
    preferredPlacement: "bottom",
    body: [
      { text: "Todo en Companion puede viajar al chat: " },
      { text: "tareas, posts e historias de IG (con miniatura), Drive y Google Meet con push y mail", bold: true },
      { text: ". Funciona en " },
      { text: "# General, canales por cliente y DMs", bold: true },
      { text: ", con citas, @menciones, recibos de lectura e imágenes comprimidas a WebP." },
    ],
  },
  {
    id: "bitacora-commissions",
    section: "Cierre y métricas",
    title: "Bitácora y Comisiones",
    route: "/bitacora",
    selector: "main",
    cursorAction: "point",
    preferredPlacement: "bottom",
    body: [
      { text: "En " },
      { text: "Bitácora (/bitacora)", bold: true },
      { text: " cada integrante revisa su mes (y los admins comparan todo el equipo) con exportación a " },
      { text: "PDF A4", bold: true },
      { text: ". Y en " },
      { text: "Comisiones (/commissions)", bold: true },
      { text: " se calculan los honorarios automáticamente desde los entregables del planificador." },
    ],
  },
];
