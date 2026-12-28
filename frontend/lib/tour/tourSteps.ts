export const TOUR_START_EVENT = "companion:start-tour";

export function startCompanionTour() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(TOUR_START_EVENT));
}

export type TourStep = {
  id: string;
  route: string;
  section: string;
  title: string;
  body: string;
  mobileBody?: string;
  mobileTarget?: string;
};

export const COMPANION_TOUR_STEPS: TourStep[] = [
  {
    id: "navigation", route: "/", section: "Navegación",
    title: "Movete entre secciones",
    body: "Usá esta barra para pasar del inicio al planificador, las cuentas o el chat. En este recorrido también podés avanzar y volver con las flechas.",
  },
  {
    id: "island", route: "/", section: "Navegación",
    title: "Atajos en la isla",
    body: "Mantené presionada la isla para abrir el menú. Desde ahí podés consultar la agenda y buscar clientes, tareas, recursos o mensajes.",
  },
  {
    id: "scope", route: "/", section: "Inicio",
    title: "¿Qué tenés pendiente?",
    body: "Elegí Mis tareas para ver lo que te toca. Volvé a Todo el equipo para revisar la carga del grupo.",
  },
  {
    id: "customize", route: "/", section: "Inicio",
    title: "Armá tu tablero",
    body: "En Personalizar elegís qué bloques mostrar en el inicio. Tu selección queda guardada en este navegador.",
  },
  {
    id: "account", route: "/planner", section: "Planificador",
    title: "Elegí una cuenta",
    body: "Buscá por cliente o rubro para concentrarte en una cuenta. Elegí todos los clientes para comparar las entregas.",
  },
  {
    id: "calendar", route: "/planner", section: "Planificador",
    title: "Organizá las entregas",
    body: "Usá Agenda para revisar las piezas en detalle. En Semana o Mes podés arrastrarlas a otra fecha para reprogramarlas.",
    mobileBody: "Alterná entre Semana y Mes para ver qué piezas están previstas y qué días quedan libres.",
  },
  {
    id: "report", route: "/planner", section: "Planificador",
    title: "Prepará el informe",
    body: "Abrí Informe PDF para elegir el cliente y preparar el resumen de publicaciones del mes seleccionado.",
    mobileBody: "Tocá Más y elegí Informe PDF para preparar el resumen mensual de publicaciones de un cliente.",
  },
  {
    id: "ads", route: "/pauta", section: "Pauta",
    title: "Detectá campañas con alertas",
    body: "Elegí Con alertas para ver qué cuentas necesitan revisión. Con pauta activa muestra los clientes que tienen campañas en marcha.",
  },
  {
    id: "archive", route: "/clients", section: "Clientes",
    title: "Recuperá cuentas anteriores",
    body: "En Archivados podés consultar las cuentas que dejaron de estar activas. Volvé a Activos para retomar el trabajo diario.",
  },
  {
    id: "dossier", route: "/clients", section: "Clientes",
    title: "Abrí la ficha del cliente",
    body: "Entrá a la ficha para consultar el protocolo y el radar de redes. Las pestañas de marketing y sitio web reúnen los datos de las integraciones disponibles.",
  },
  {
    id: "create", route: "/tasks", section: "Tareas",
    title: "Anotá una tarea",
    body: "Usá Nueva tarea para cargar un pendiente desde cualquier sección. Cuando cierres el tour, también podés presionar N para crear una tarea rápida.",
    mobileTarget: "island",
    mobileBody: "Mantené presionada la isla y elegí Tarea rápida para anotar un pendiente sin salir de la pantalla actual.",
  },
  {
    id: "views", route: "/tasks", section: "Tareas",
    title: "Seguí el avance",
    body: "En Tablero, las tareas se agrupan por estado. Elegí Lista para recorrerlas una por una y abrir sus detalles.",
  },
  {
    id: "assignee", route: "/tasks", section: "Tareas",
    title: "Repartí el trabajo",
    body: "En Mis tareas ves tus pendientes. Elegí Sin asignar para encontrar los que todavía necesitan responsable.",
  },
  {
    id: "library", route: "/resources", section: "Recursos",
    title: "Encontrá una guía o un enlace",
    body: "Usá Guías / SOPs para consultar procedimientos del equipo o Links para ir directo a los enlaces guardados.",
  },
  {
    id: "pinterest", route: "/resources", section: "Recursos",
    title: "Buscá referencias visuales",
    body: "Abrí Pinterest para explorar los pines de la biblioteca compartida y guardar tus favoritos.",
  },
  {
    id: "drive", route: "/resources", section: "Recursos",
    title: "Consultá archivos",
    body: "Abrí Google Drive para buscar archivos y ver una vista previa sin salir de Recursos.",
  },
  {
    id: "channels", route: "/team", section: "Equipo",
    title: "Elegí dónde conversar",
    body: "Usá General del equipo para avisos de todos. Para hablar de una cuenta, elegí su canal de cliente.",
    mobileBody: "Abrí Canales y equipo para elegir un canal o una persona. Volvé a Chat para seguir la conversación.",
  },
  {
    id: "period", route: "/bitacora", section: "Bitácora",
    title: "Revisá tu actividad",
    body: "Elegí Por mes para revisar las tareas y la producción de un período, o Todo el historial para ver el registro completo.",
  },
  {
    id: "pdf", route: "/bitacora", section: "Bitácora",
    title: "Guardá el registro",
    body: "Descargar PDF abre una vista previa. Revisá el período y los datos antes de guardar o imprimir la bitácora.",
  },
  {
    id: "fees", route: "/commissions", section: "Comisiones",
    title: "Consultá los honorarios",
    body: "Elegí el mes para revisar las comisiones del período y el detalle de los trabajos adicionales.",
  },
];
