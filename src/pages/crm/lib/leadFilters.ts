import { toIsoDate } from '@/lib/calendarDate'
import type { CrmLeadRow, CrmStage } from '../types'
import type { Objetivo } from './objetivos'
import { etapaDelLead } from './effectiveStage'
import { gestionDeEtapa, permiteAgendarTarea } from './gestionDeEtapa'
import { paraRecontactar } from './motivosDescarte'

/* Copiado de propelia-frontend (src/pages/leads/lib/leadFilters.ts) sin lo inmobiliario (pisos,
   presupuesto, zonas, cruces, compraventa) y sin `frozenIds`. Acá la lista entera ya está en el
   cliente —la RLS recortó— así que no hay RPC con el que mantenerse en espejo. Tampoco filtra
   por gestión ni por prioridad: se sacaron del front el 10/10/2026 para rediseñarlas. */

/** Última actividad (lo más reciente arriba), estado (lo más avanzado del funnel arriba) o tarea
 *  (por vencimiento de la próxima, lo vencido arriba). */
export const ORDENES_DE_LEADS = ['actividad', 'estado', 'tarea'] as const
export type OrdenLeads = (typeof ORDENES_DE_LEADS)[number]

export type LeadFilterState = {
  q: string
  stageFilter: Set<string>
  overdueOnly: boolean
  /** Solo los leads con alguna tarea pendiente; la lista además se ordena por la próxima. */
  conTareas: boolean
  /** Lo contrario de `conTareas`: solo los que no tienen ninguna tarea pendiente. Se excluyen
   *  (los dos viven en `?tareas=`); lo elige la vista en columnas con «Sin tareas». */
  sinTareas: boolean
  /** Solo los descartados que «podrían calificar» y ya llegaron a su fecha de volver a llamar. */
  paraRecontactar: boolean
  /** Solo los leads en una etapa de «Seguimiento» (`por_tarea`) sin ninguna tarea pendiente
   *  de quien mira: hay que agendarles la próxima (20/10/2026; solo las tuyas desde el 4/11/2026). */
  pendienteAgendar: boolean
  /** Solo los leads con alguna tarea pendiente para hoy o vencida (23/10/2026). */
  paraHoy: boolean
  /** Cómo se ordena la lista (20/10/2026; antes era solo `ordenPorEstado`). Null = el de fábrica:
   *  con «Tareas», por vencimiento; sin, como llega. */
  orden: OrdenLeads | null
  /** Uno de los números de «Objetivos semanales»: solo los leads que entran en él (`ctx.leadsDelObjetivo`). */
  objetivo: Objetivo | null
}

// Función y no constante: una constante con Sets adentro se compartiría y alguien la mutaría.
export function filtrosVacios(): LeadFilterState {
  return {
    q: '', stageFilter: new Set(), overdueOnly: false,
    conTareas: false, sinTareas: false, paraRecontactar: false, pendienteAgendar: false, paraHoy: false, orden: null,
    objetivo: null,
  }
}

export type LeadFilterContext = {
  overdueLeadIds: ReadonlySet<string>
  /** Los leads con alguna tarea pendiente para hoy o vencida (`idsConTareasParaHoy`). */
  leadIdsParaHoy: ReadonlySet<string>
  leadIdsConTareas: ReadonlySet<string>
  /** Los leads con alguna tarea pendiente de quien mira (`assigned_to` = el «yo» de pantalla). Es
   *  lo que mira «Pendiente agendar tarea»: la obligación es de cada uno (4/11/2026). */
  leadIdsConTareasMias: ReadonlySet<string>
  etapas: ReadonlyMap<string, CrmStage>
  /** Un solo «ahora» por pintada: si cada fila leyera su propio Date.now(), dos leads idénticos
   *  podrían caer de lados distintos del día de recontactar. */
  now: number
  /** Los leads del objetivo elegido. Sin llegar todavía (undefined) no pasa ninguno: mostrar
   *  todos mientras carga sería decir que esos son los de hoy. */
  leadsDelObjetivo?: ReadonlySet<string>
}

export type FilterDimension = 'overdue' | 'tareas' | 'stage' | 'recontactar' | 'objetivo' | 'agendar' | 'hoy'

/** En una etapa de «Seguimiento» y sin ninguna tarea pendiente tuya: vos no lo vas a volver a
 *  llamar. Una tarea de otro no te saca la obligación (4/11/2026, por pedido).
 *  Si la etapa no deja agendar tareas, no: el chip pediría algo imposible. */
export function esPendienteAgendar(l: CrmLeadRow, ctx: Pick<LeadFilterContext, 'etapas' | 'leadIdsConTareasMias'>): boolean {
  const e = etapaDelLead(l, ctx.etapas)
  return !!e && !e.is_out_of_funnel && gestionDeEtapa(e.management_type) === 'por_tarea'
    && permiteAgendarTarea(e)
    && !ctx.leadIdsConTareasMias.has(l.id)
}

/** La misma regla para un lead abierto, con sus tareas a mano: quien mira (`yo`, el de pantalla)
 *  lo deja en «Seguimiento» sin ninguna tarea pendiente suya. Es lo que pregunta el dialog del
 *  lead al irse después de registrar una actividad (21/11/2026). Sin `yo`, no pide nada. */
export function faltaTareaMia(
  l: CrmLeadRow,
  etapas: ReadonlyMap<string, CrmStage>,
  tareas: readonly { assigned_to: string | null; completed: boolean; deleted_at: string | null }[],
  yo: string | null | undefined,
): boolean {
  if (!yo) return false
  const tengo = tareas.some(t => t.assigned_to === yo && !t.completed && t.deleted_at == null)
  return esPendienteAgendar(l, { etapas, leadIdsConTareasMias: new Set(tengo ? [l.id] : []) })
}

export function esDescartado(l: CrmLeadRow, etapas: ReadonlyMap<string, CrmStage>): boolean {
  return etapaDelLead(l, etapas)?.is_out_of_funnel === true
}

/** Descartado y con `recontact_at` cumplido, en la zona de quien mira (el día sale de `ctx.now`). */
export function esParaRecontactar(l: CrmLeadRow, ctx: Pick<LeadFilterContext, 'etapas' | 'now'>): boolean {
  return paraRecontactar(l, esDescartado(l, ctx.etapas), toIsoDate(new Date(ctx.now)))
}

const soloDigitos = (s: string) => s.replace(/\D/g, '')
// Solo se busca por teléfono si lo tipeado tiene forma de teléfono. «inmo 6» no es un teléfono,
// y compararlo por sus dígitos traería a todo el que tenga un 6.
const PARECE_TELEFONO = /^[\d\s+()-]+$/

/** Sin mayúsculas, sin tildes y sin espacios: «Inmo Barceló» y «inmobarcelo» son lo mismo
 *  (21/11/2026, por pedido: un número o un mail se encuentra aunque esté escrito con espacios). */
const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '')

/** Todo lo que se busca del cliente (21/11/2026, por pedido: «por cualquier valor»). Cada dato va
 *  aparte —sacar los espacios no tiene que pegar la ciudad con el barrio— y el nombre completo
 *  entra además entero, para que «ana pérez» encuentre a Ana Pérez. */
function textosBuscables(c: CrmLeadRow['client']): string[] {
  if (!c) return []
  return [
    c.company_name, c.first_name, c.last_name, [c.first_name, c.last_name].filter(Boolean).join(' '),
    c.email, c.alternative_phone_1_email, c.alternative_phone_2_email,
    c.alternative_phone_1_note, c.alternative_phone_2_note,
    c.contact_role, c.alternative_phone_1_role, c.alternative_phone_2_role,
    c.contact_notes, c.alternative_phone_1_notes, c.alternative_phone_2_notes,
    c.phone, c.alternative_phone_1, c.alternative_phone_2, c.google_maps_phone, c.idealista_phone,
    c.city, c.neighborhood, c.office_address, c.website, c.idealista_url, c.google_maps_url,
    c.current_crm, c.import_batch, c.notes, c.sdr_advice,
  ].filter((t): t is string => !!t)
}

function matchesSearch(l: CrmLeadRow, q: string): boolean {
  const query = normalizar(q)
  if (!query) return true
  const textos = textosBuscables(l.client)
  if (textos.some(t => normalizar(t).includes(query))) return true
  if (!PARECE_TELEFONO.test(q.trim())) return false
  const digitos = soloDigitos(q)
  // Sin este corte, '' está incluido en cualquier string y un teléfono vacío igualaría todo.
  if (!digitos) return false
  const c = l.client
  return [c?.phone, c?.alternative_phone_1, c?.alternative_phone_2, c?.google_maps_phone, c?.idealista_phone]
    .some(tel => !!tel && soloDigitos(tel).includes(digitos))
}

/**
 * Todos los criterios. `skip` apaga uno para contar «cuántos quedarían si prendo este», que es
 * lo que muestran los chips.
 */
export function filterLeads(
  leads: CrmLeadRow[],
  filters: LeadFilterState,
  ctx: LeadFilterContext,
  skip: FilterDimension[] = [],
): CrmLeadRow[] {
  const s = new Set(skip)
  /* Buscar es preguntar por UN lead: «¿dónde está éste?». Si la respuesta es «quedó descartado»,
     esconderlo deja la duda de si existe. La búsqueda levanta el descarte; el resto de los
     filtros sigue acotando. */
  const buscando = filters.q.trim().length > 0
  const recontactar = filters.paraRecontactar && !s.has('recontactar')
  // Un objetivo es preguntar «¿a quiénes llamé hoy?»: el que descarté en esa llamada también va.
  const objetivo = filters.objetivo && !s.has('objetivo') ? filters.objetivo : null
  return leads.filter(l => {
    const etapaId = l.funnel_stage_id
    const etapaElegida = etapaId != null && filters.stageFilter.has(etapaId)
    return matchesSearch(l, filters.q)
      // Elegir la etapa Descartado en «Estado» es pedir verlos: es la única forma, no hay chip aparte.
      // «Para recontactar» es pedir ver esos descartados: el filtro de abajo deja solo a ellos.
      && (buscando || recontactar || !!objetivo || etapaElegida || !esDescartado(l, ctx.etapas))
      && (!objetivo || !!ctx.leadsDelObjetivo?.has(l.id))
      && (!recontactar || esParaRecontactar(l, ctx))
      && (s.has('stage') || filters.stageFilter.size === 0 || etapaElegida)
      // Un descartado con tareas vencidas no es trabajo pendiente (mismo criterio que el producto).
      && (s.has('overdue') || !filters.overdueOnly || (ctx.overdueLeadIds.has(l.id) && !esDescartado(l, ctx.etapas)))
      // Acá el descarte lo sigue decidiendo su propio filtro: «Tareas» no es pedir verlos.
      && (s.has('tareas') || !filters.conTareas || ctx.leadIdsConTareas.has(l.id))
      && (s.has('tareas') || !filters.sinTareas || !ctx.leadIdsConTareas.has(l.id))
      && (s.has('agendar') || !filters.pendienteAgendar || esPendienteAgendar(l, ctx))
      // Como «Vencidas»: un descartado con tareas no es trabajo pendiente.
      && (s.has('hoy') || !filters.paraHoy || (ctx.leadIdsParaHoy.has(l.id) && !esDescartado(l, ctx.etapas)))
  })
}

/** La cartera va aparte de los filtros: es de quién son los leads, no qué leads son. `ademas`
 *  suma leads de otras carteras: los que un Account Executive ve como suyos (4/12/2026). */
export function leadsDeCarteras(leads: CrmLeadRow[], ids: readonly string[], ademas?: (lead: CrmLeadRow) => boolean): CrmLeadRow[] {
  const set = new Set(ids)
  return leads.filter(l => set.has(l.assigned_to) || (ademas?.(l) ?? false))
}
