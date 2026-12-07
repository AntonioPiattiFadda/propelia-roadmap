import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowDownWideNarrow, ListTodo, RotateCw, Star } from 'lucide-react'
import { AvatarUsuario } from '@/components/AvatarUsuario'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Icon } from '@/components/ui/icon'
import { useIsMobile } from '@/hooks/use-mobile'
import { fmtDueLabel, localTodayIso } from '@/lib/calendarDate'
import { cn } from '@/lib/utils'
import { rotuloConHora } from '../lib/alarmas'
import { nombreDelLead } from '../lib/clientData'
import { computeLeadListCounters } from '../lib/computeLeadListCounters'
import { etapaDelLead } from '../lib/effectiveStage'
import { estadoDeLista } from '../lib/estadoDeLista'
import { vecinoMarcable } from '../lib/seleccionConFlechas'
import { claveDeFiltros, fijarLista, ordenarComo, type FotoDeLista } from '../lib/listaFija'
import { leadParaAbrir, vecinosEnRecorrido, type UltimaPosicion } from '../lib/recorrido'
import { fmtUltimaActividad, ordenarPorUltimaActividad } from '../lib/ultimaActividad'
import { fmtIngresoDate, fmtShortDate } from '../lib/leadCellFormat'
import {
  deleteLeadFilterParams, escribirFiltros, escribirLeadAbierto, escribirVista, filtrosDesdeUrl, formatFilterList, LEAD_FILTER_PARAMS_WITH_QUERY, LEAD_PARAM,
  vistaDesdeUrl, type VistaCrm,
} from '../lib/leadFilterParams'
import { agruparPorEtapa } from '../lib/columnasPorEtapa'
import { filterLeads, leadsDeCarteras, type LeadFilterContext, type LeadFilterState, type OrdenLeads } from '../lib/leadFilters'
import { estaVencida, idsConTareasParaHoy, idsConTareasVencidas, ordenarPorEstado, ordenarPorProximaTarea, proximaTareaPorLead, type ProximaTarea } from '../lib/tareas'
import { useCrmCatalogos } from '../hooks/useCrmCatalogos'
import { useCrmLeads, useDemosPasadas, useLead, useTareasPendientes } from '../hooks/useCrmLeads'
import { useActualizarLead, useReasignar } from '../hooks/useLeadMutaciones'
import { useObjetivos } from '../hooks/useObjetivos'
import { useVisibleAgents } from '../hooks/useVisibleAgents'
import { nombreDe, puedeMarcarImportante } from '../lib/permisos'
import { escribirResumen, hayEtapasEnElDashboard, leadsDelAe, leadsImportantes } from '../lib/resumen'
import type { ReassignCandidate } from '../lib/reassignCollisions'
import type { CrmLeadRow, CrmStage, CrmTask, Usuario } from '../types'
import { BulkActionBar } from './BulkActionBar'
import { ColumnasCrm, type FichaProps } from './ColumnasCrm'
import { DescartarLeadDialog } from './DescartarLeadDialog'
import { CualificaLeadDialog } from './CualificaLeadDialog'
import { esBuscarContacto } from '../lib/buscarContacto'
import { BuscadorLeads, FiltrosCrm } from './FiltrosCrm'
import { LeadDialog } from './LeadDialog'
import { LeadRowActions } from './LeadRowActions'
import { EstrellaImportante } from './EstrellaImportante'
import { ReassignLeadsDialog } from './ReassignLeadsDialog'
import { AgendaPlegable } from './ResumenCrm'
import { useGestionDelDia } from '../hooks/useGestionDiaria'
import { estaGestionado } from '../lib/gestionDiaria'
import { inicioDeCadaEtapa } from '../lib/semaforo'
import { diasEntre, ultimaDemoPorLead } from '../lib/diasDesdeLaDemo'
import { SemaforoDelLead } from './SemaforoDelLead'
import { StageBadge } from './leadCells'

const SIN_TAREAS: CrmTask[] = []
const SIN_LEADS: CrmLeadRow[] = []
const SIN_IDS: string[] = []

type RenglonProps = {
  lead: CrmLeadRow
  etapa: CrmStage | null
  responsable: Usuario | undefined
  /** El anillo de «es mío» solo dice algo con más de una cartera en pantalla. */
  esMio: boolean | null
  onAbrir: (leadId: string) => void
  /** El menú de acciones del renglón (Task 10). */
  acciones?: ReactNode
  /** Modo selección para reasignar en lote (Task 11): el riel se vuelve casilla. */
  seleccion?: { marcado: boolean; onToggle: () => void }
  /** La próxima tarea pendiente del lead (undefined = no tiene ninguna). */
  proxima: ProximaTarea | undefined
  hoy: string
  /** Con el filtro «Tareas» puesto, la tarea reemplaza a teléfono y última actividad. */
  modoTareas: boolean
  /** En el Dashboard: si un SUPERADMIN abrió el lead hoy. Sin él (fuera del Dashboard), no hay columna. */
  gestion?: 'pendiente' | 'gestionado'
  /** En el Dashboard: la clasificación verde/amarillo/rojo (3/12/2026). Va con la columna de gestión. */
  semaforo?: ReactNode
  /** En el Dashboard: días desde la última demo realizada (null = ninguna todavía). */
  diasDemo?: number | null
  /** En el Dashboard ordenado por estado: el primer lead de otra etapa lleva una línea arriba. */
  divisor?: boolean
  /** El último lead en el que se entró: se resalta apenas, para retomar desde ahí. */
  ultimo: boolean
  /** La estrella de «importante»: solo para quien puede marcar (SUPERADMIN). Sin ella, ni la columna. */
  estrella?: ReactNode
}

/* El último lead abierto (20/10/2026, por pedido), por navegador: es «por dónde iba yo», no un
   dato del equipo. `localStorage` puede tirar (modo privado, datos bloqueados): sin él, el resalte
   dura lo que la pestaña. */
const CLAVE_ULTIMO_LEAD = 'crm-ultimo-lead'
function leerUltimoLead(): string | null {
  try { return localStorage.getItem(CLAVE_ULTIMO_LEAD) } catch { return null }
}
function guardarUltimoLead(id: string) {
  try { localStorage.setItem(CLAVE_ULTIMO_LEAD, id) } catch { /* sin almacenamiento, queda en memoria */ }
}
// La marca a media fuerza: se ve en claro y en oscuro sin competir con la etapa ni con el «es mío».
const RIEL_ULTIMO = 'color-mix(in oklch, var(--brand) 45%, transparent)'

/* Con «Tareas» la pregunta deja de ser «en qué está este lead» y pasa a ser «qué tengo que hacer
   y para cuándo». Teléfono y última actividad se cambian por la próxima tarea; la etapa se
   queda, que es lo que dice qué tipo de tarea tiene sentido hacerle a ese lead. */
function TituloTarea({ proxima }: { proxima: ProximaTarea | undefined }) {
  if (!proxima) return null
  const mas = proxima.pendientes - 1
  return (
    <div className="flex min-w-0 items-baseline gap-1.5">
      <span className="line-clamp-2 text-[13px] text-foreground" title={proxima.tarea.title}>{proxima.tarea.title}</span>
      {mas > 0 && <span className="shrink-0 whitespace-nowrap text-[12px] text-(--fg-muted)">+{mas} más</span>}
    </div>
  )
}

/** «Pendiente» hasta que un SUPERADMIN abre el lead ese día; entonces «Gestionado», en verde. */
function PastillaDeGestion({ gestion }: { gestion: 'pendiente' | 'gestionado' }) {
  const ok = gestion === 'gestionado'
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-[3px] text-[12px] font-semibold',
      ok ? 'bg-(--success-soft) [color:var(--success-strong)]' : 'bg-(--danger) text-white')}
      title={ok ? 'Un superadmin abrió este lead hoy' : 'Ningún superadmin abrió este lead hoy'}>
      {ok ? 'Gestionado' : 'Pendiente'}
    </span>
  )
}

/** «Días desde la demo» (3/12/2026, por pedido): un número en un círculo, «–» sin demo realizada. */
function DiasDesdeLaDemo({ dias }: { dias: number | null }) {
  if (dias == null) return <span className="text-[12.5px] text-(--fg-faint)" title="Todavía no tuvo una demo realizada">–</span>
  return (
    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-(--surface-3) px-1.5 text-[12px] font-semibold tabular-nums text-foreground [border:0.5px_solid_var(--line)]"
      title={dias === 0 ? 'La demo fue hoy' : `Pasaron ${dias} ${dias === 1 ? 'día' : 'días'} desde la demo`}>
      {dias}
    </span>
  )
}

/** El mismo rótulo que las tareas del lead: vencida en rojo, el resto apagado. */
function VenceTarea({ proxima, hoy }: { proxima: ProximaTarea | undefined; hoy: string }) {
  if (!proxima) return null
  const t = proxima.tarea
  const vencida = estaVencida(t, hoy)
  return (
    <span className={cn('whitespace-nowrap text-[12.5px] tabular-nums',
      vencida ? 'font-medium [color:var(--danger-strong)]' : 'text-(--fg-muted)')}>
      {t.due_date == null ? 'Sin fecha'
        : `${vencida ? 'Vencía ' : ''}${rotuloConHora(fmtDueLabel(t.due_date, hoy), t.due_date, t.due_time)}`}
    </span>
  )
}

/* Fuera del modo «Tareas»: si el lead tiene algo agendado o no. Con tarea, cuándo vence la
   próxima (el mismo rótulo de VenceTarea); sin tarea, dicho en gris (por pedido, 23/10/2026:
   en ámbar llamaba la atención de más). */
function TareaAgendada({ proxima, hoy }: { proxima: ProximaTarea | undefined; hoy: string }) {
  if (!proxima) {
    return <span className="whitespace-nowrap text-[12.5px] text-muted-foreground">Sin tarea</span>
  }
  const mas = proxima.pendientes - 1
  return (
    <span className="inline-flex items-center gap-1" title={`${proxima.tarea.title}${mas > 0 ? ` (+${mas} más)` : ''}`}>
      <Icon icon={ListTodo} size="xs" className="text-(--fg-muted)" />
      <VenceTarea proxima={proxima} hoy={hoy} />
    </span>
  )
}

/* La tarea en el Dashboard (4/12/2026, por pedido), al lado de «Gestión»: una pastilla roja «Tarea
   vencida» si la próxima ya venció; si no, verde con su vencimiento. Sin tarea, dicho en gris. */
function PastillaDeTarea({ proxima, hoy }: { proxima: ProximaTarea | undefined; hoy: string }) {
  if (!proxima) return <span className="whitespace-nowrap text-[12.5px] text-muted-foreground">Sin tarea</span>
  const t = proxima.tarea
  const vencida = estaVencida(t, hoy)
  const mas = proxima.pendientes - 1
  const cuando = t.due_date == null ? 'Sin fecha' : rotuloConHora(fmtDueLabel(t.due_date, hoy), t.due_date, t.due_time)
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-[3px] text-[12px] font-semibold tabular-nums',
      vencida ? 'bg-(--danger) text-white' : 'bg-(--success-soft) [color:var(--success-strong)]')}
      title={`${t.title} · ${vencida ? `Vencía ${cuando}` : cuando}${mas > 0 ? ` (+${mas} más)` : ''}`}>
      {vencida ? 'Tarea vencida' : cuando}
    </span>
  )
}

// Los portales (popovers, menús) burbujean por el árbol de React aunque su DOM viva afuera: sin
// este corte, un clic adentro del menú de acciones abriría el lead. Y la casilla de selección
// vive adentro de un `data-row-actions`: su clic lo atiende ella, no el renglón (si no, marcaría
// y desmarcaría en el mismo clic).
function clicDelRenglon(e: React.MouseEvent<HTMLElement>): boolean {
  const target = e.target as HTMLElement
  return e.currentTarget.contains(target) && !target.closest('[data-row-actions]')
}

function LeadRow({ lead, etapa, responsable, esMio, onAbrir, acciones, seleccion, proxima, hoy, modoTareas, gestion, semaforo, diasDemo, divisor, ultimo, estrella }: RenglonProps) {
  // Gestión, clasificación y días desde la demo van juntas, justo a la derecha del teléfono (3/12/2026, por pedido).
  // La tarea va pegada a la derecha de «Gestión» (4/12/2026, por pedido), salvo con «Tareas», que tiene las suyas.
  const deGestion = gestion && (
    <>
      <td className="px-[18px] py-[11px]"><PastillaDeGestion gestion={gestion} /></td>
      {!modoTareas && <td className="px-[18px] py-[11px]"><PastillaDeTarea proxima={proxima} hoy={hoy} /></td>}
      <td className="px-[18px] py-[11px]" data-row-actions>{semaforo}</td>
      <td className="px-[18px] py-[11px] text-center"><DiasDesdeLaDemo dias={diasDemo ?? null} /></td>
    </>
  )
  return (
    <tr
      data-lead-id={lead.id}
      onClick={e => {
        if (!clicDelRenglon(e)) return
        if (seleccion) seleccion.onToggle()
        else onAbrir(lead.id)
      }}
      className={cn('cursor-pointer transition-colors [border-bottom:1px_solid_var(--line-soft)] hover:bg-secondary/40',
        ultimo && 'bg-primary/5',
        divisor && '[border-top:2px_solid_var(--line-strong)]')}
    >
      <td className={cn(seleccion ? 'px-3.5 py-[11px]' : 'p-0')} data-row-actions>
        {seleccion ? (
          <Checkbox checked={seleccion.marcado} onCheckedChange={seleccion.onToggle} aria-label="Seleccionar lead" />
        ) : (
          // El riel de siempre, en el color de la marca para el último lead abierto.
          <span aria-hidden className="block h-[44px] w-[4px] rounded-r-[3px]"
            style={{ background: ultimo ? RIEL_ULTIMO : 'var(--line-soft)' }} />
        )}
      </td>
      {estrella && <td className="w-[36px] py-[11px] pl-1.5 pr-0" data-row-actions>{estrella}</td>}
      <td className="whitespace-nowrap px-[18px] py-[11px] text-[13.5px] font-medium tabular-nums text-(--fg-2)">
        {fmtIngresoDate(lead.created_at)}
      </td>
      <td className="px-[18px] py-[11px]">
        <div className="flex items-center gap-[9px]">
          <AvatarUsuario usuario={responsable} anillo={esMio === true} />
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-foreground">{nombreDelLead(lead.client)}</div>
          </div>
        </div>
      </td>
      {modoTareas ? (
        <>
          {deGestion}
          <td className="px-[18px] py-[11px]"><StageBadge etapa={etapa} /></td>
          <td className="px-[18px] py-[11px]"><TituloTarea proxima={proxima} /></td>
          <td className="px-[18px] py-[11px]"><VenceTarea proxima={proxima} hoy={hoy} /></td>
        </>
      ) : (
        <>
          <td className="px-[18px] py-[11px] text-[12.5px] text-(--fg-2)">
            <div className="truncate">{lead.client?.phone ?? ''}</div>
          </td>
          {deGestion}
          <td className="px-[18px] py-[11px]"><StageBadge etapa={etapa} /></td>
          {/* La hora exacta queda en el `title`: «Hoy» solo no dice a qué hora. */}
          <td className="whitespace-nowrap px-[18px] py-[11px] text-[12.5px] tabular-nums text-(--fg-muted)"
            title={lead.ultima_actividad_at ? fmtShortDate(lead.ultima_actividad_at) : undefined}>
            {fmtUltimaActividad(lead.ultima_actividad_at)}
          </td>
          {!gestion && <td className="px-[18px] py-[11px]"><TareaAgendada proxima={proxima} hoy={hoy} /></td>}
        </>
      )}
      <td className="px-2 py-[11px] text-right" data-row-actions>{acciones}</td>
    </tr>
  )
}

/** El mismo renglón en el teléfono: empresa arriba, etapa abajo (con «Tareas», además
 *  la próxima tarea y cuándo vence). */
function LeadCard({ lead, etapa, responsable, esMio, onAbrir, acciones, seleccion, proxima, hoy, modoTareas, gestion, semaforo, diasDemo, divisor, ultimo, estrella }: RenglonProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-lead-id={lead.id}
      onClick={e => {
        if (!clicDelRenglon(e)) return
        if (seleccion) seleccion.onToggle()
        else onAbrir(lead.id)
      }}
      // Solo el Enter de la tarjeta misma: el de un botón interno (el menú de acciones) burbujea hasta acá.
      onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget && !seleccion) onAbrir(lead.id) }}
      className={cn('flex flex-col gap-2 px-3 py-3 [border-bottom:1px_solid_var(--line-soft)]',
        ultimo ? 'bg-primary/5' : 'bg-card',
        divisor && '[border-top:2px_solid_var(--line-strong)]')}
      style={ultimo ? { boxShadow: `inset 3px 0 0 ${RIEL_ULTIMO}` } : undefined}
    >
      <div className="flex items-center gap-2.5">
        {seleccion && (
          <span data-row-actions>
            <Checkbox checked={seleccion.marcado} onCheckedChange={seleccion.onToggle} aria-label="Seleccionar lead" />
          </span>
        )}
        <AvatarUsuario usuario={responsable} anillo={esMio === true} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold text-foreground">{nombreDelLead(lead.client)}</div>
          {modoTareas
            ? <TituloTarea proxima={proxima} />
            : <div className="truncate text-[12.5px] text-(--fg-muted)">{lead.client?.phone ?? ''}</div>}
        </div>
        {estrella && <span data-row-actions>{estrella}</span>}
        <span data-row-actions>{acciones}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StageBadge etapa={etapa} />
        {modoTareas ? <VenceTarea proxima={proxima} hoy={hoy} /> : !gestion && <TareaAgendada proxima={proxima} hoy={hoy} />}
        {gestion && <PastillaDeGestion gestion={gestion} />}
        {gestion && !modoTareas && <PastillaDeTarea proxima={proxima} hoy={hoy} />}
        {semaforo && <span data-row-actions>{semaforo}</span>}
        {diasDemo != null && <span className="text-[12px] text-(--fg-muted)">Demo hace {diasDemo} d</span>}
      </div>
    </div>
  )
}

/* Las columnas de alta y lead no llevan título: ese lugar lo ocupa el buscador (BUSCADOR, con
   colSpan 2), que es justamente por nombre y teléfono. */
const BUSCADOR = 'buscador'
/** La columna de la estrella (23/10/2026): va después del riel y solo para quien puede marcar. */
const ESTRELLA = 'estrella'
const conEstrella = (headers: string[]) => [headers[0], ESTRELLA, ...headers.slice(1)]
/** «Gestión» (1/12/2026) y «Clasificación» (3/12/2026): solo en el Dashboard, justo a la derecha
 *  del teléfono (con «Tareas», que no lo tiene, a la derecha del lead). «Tarea» se muda a la derecha
 *  de «Gestión» (4/12/2026, por pedido). */
const conGestion = (headers: string[]) => {
  const conTarea = headers.includes('Tarea')
  const resto = headers.filter(h => h !== 'Tarea')
  const i = resto.includes('Teléfono') ? resto.indexOf('Teléfono') : resto.indexOf(BUSCADOR)
  return [...resto.slice(0, i + 1), 'Gestión', ...(conTarea ? ['Tarea'] : []), 'Clasificación', 'Días desde la demo', ...resto.slice(i + 1)]
}
const HEADERS = ['', BUSCADOR, 'Teléfono', 'Estado', 'Última actividad', 'Tarea', '']
const HEADERS_TAREAS = ['', BUSCADOR, 'Estado', 'Tarea pendiente', 'Vence', '']
/** Las cabeceras que ordenan la lista al tocarlas. */
const ORDEN_DE_CABECERA: Record<string, OrdenLeads | undefined> = {
  Estado: 'estado', 'Última actividad': 'actividad', Tarea: 'tarea', Vence: 'tarea',
}
const TITULO_DE_ORDEN: Record<OrdenLeads, string> = {
  actividad: 'Lo más reciente arriba; los sin contactar al final',
  estado: 'Lo más avanzado del funnel arriba; descartados al final',
  tarea: 'Por vencimiento de la próxima tarea: lo vencido arriba',
}

/** `resumen`: el filtro «Dashboard» de un SUPERADMIN (`muestraResumen`): la lista parte de los
 *  importantes de todas las carteras. Para un Account Executive (4/12/2026), de sus leads y los de sus
 *  SDR en etapas del AE (`leadsDelAe`). `conDashboard`: si se ofrece el chip (SUPERADMIN o AE, sin «Ver como»).
 *  `conCarteras`: si se ofrece el selector de carteras en los filtros (sin «Ver como»: ahí la vista es
 *  la cartera de quien se mira). */
export function CrmLeadList({ resumen = false, conDashboard = false, conCarteras = false }: {
  resumen?: boolean; conDashboard?: boolean; conCarteras?: boolean
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const isMobile = useIsMobile()
  const leadsQ = useCrmLeads()
  const tareasQ = useTareasPendientes()
  const cat = useCrmCatalogos()
  const agentes = useVisibleAgents()
  // null = la sesión todavía no llegó: nunca se decide «sin leads» sin saber de quién es la cartera.
  const carteras = agentes.selectedIds

  // Reasignar: desde el menú de un renglón se entra al modo selección con ese lead marcado (como
  // el producto); desde el dialog del lead se reasigna ese solo, sin pasar por la selección.
  const [seleccionando, setSeleccionando] = useState(false)
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set())
  const [aReasignar, setAReasignar] = useState<string[] | null>(null)
  const reasignar = useReasignar()
  // Desde dónde siguen las flechas: el último lead que se tocó en el modo selección.
  const [cursor, setCursor] = useState<string | null>(null)
  const [ultimoLeadId, setUltimoLeadId] = useState<string | null>(leerUltimoLead)
  const empezarSeleccion = (leadId: string) => { setSeleccionando(true); setMarcados(new Set([leadId])); setCursor(leadId) }
  const salirDeSeleccion = () => { setSeleccionando(false); setMarcados(new Set()); setCursor(null) }
  const alternarMarcado = (leadId: string) => {
    setCursor(leadId)
    setMarcados(prev => {
      const next = new Set(prev)
      if (next.has(leadId)) next.delete(leadId)
      else next.add(leadId)
      return next
    })
  }

  const filtros = useMemo(() => filtrosDesdeUrl(searchParams), [searchParams])
  const vista = vistaDesdeUrl(searchParams)
  const enColumnas = vista === 'columnas'
  const hoy = localTodayIso()
  const tareas = tareasQ.data ?? SIN_TAREAS
  const overdueLeadIds = useMemo(() => idsConTareasVencidas(tareas, hoy), [tareas, hoy])
  const leadIdsParaHoy = useMemo(() => idsConTareasParaHoy(tareas, hoy), [tareas, hoy])
  const proximas = useMemo(() => proximaTareaPorLead(tareas), [tareas])
  // El Dashboard de un Account Executive (4/12/2026) es el mismo, con sus leads y los de sus SDR en
  // etapas del AE, y sin lo que es del SUPERADMIN (estrella, «Gestión», «Clasificación», «Días desde
  // la demo»). `resumenSa` es el de siempre.
  const resumenSa = resumen && agentes.esSuperadmin
  // La columna «Gestión» del Dashboard (1/12/2026): qué leads abrió hoy un SUPERADMIN.
  const gestionQ = useGestionDelDia(hoy, resumenSa)
  const leadIdsConTareas = useMemo(() => new Set(proximas.keys()), [proximas])
  // Las tareas son de cada uno (4/11/2026, por pedido): la obligación de «Seguimiento» («Pendiente
  // agendar tarea») y el Dashboard miran solo las del «yo» de pantalla (el tuyo, o el de «Ver como»;
  // el Dashboard no se ve con «Ver como», así que ahí es siempre el tuyo). «Tareas», «Sin tareas»,
  // «Tareas vencidas» y el orden siguen contando las de todos: dicen qué tiene el lead.
  const proximasMias = useMemo(
    () => proximaTareaPorLead(tareas.filter(t => t.assigned_to === agentes.perspectivaId)),
    [tareas, agentes.perspectivaId])
  const leadIdsConTareasMias = useMemo(() => new Set(proximasMias.keys()), [proximasMias])
  // Un solo «ahora» por pintada (ver LeadFilterContext). `dataUpdatedAt` va en las dependencias a
  // propósito: cada vez que llegan datos nuevos (realtime, mutación) se toma un «ahora» nuevo, así
  // un descartado que llega a su fecha de recontactar con la pantalla abierta aparece en el
  // próximo refresco.
  // Los de «Objetivos de hoy» (del día de `?objetivosDia=`): la misma consulta que el contador de
  // arriba, sale de la caché.
  const objetivosQ = useObjetivos(filtros.objetivo !== null)
  const leadsDelObjetivo = filtros.objetivo ? objetivosQ.data?.leads[filtros.objetivo] : undefined
  const ctx = useMemo<LeadFilterContext>(
    () => ({ overdueLeadIds, leadIdsParaHoy, leadIdsConTareas, leadIdsConTareasMias, etapas: cat.etapasPorId, now: Date.now(), leadsDelObjetivo }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overdueLeadIds, leadIdsParaHoy, leadIdsConTareas, leadIdsConTareasMias, cat.etapasPorId, leadsQ.dataUpdatedAt, leadsDelObjetivo],
  )

  // El Dashboard es un filtro más (16/11/2026, por pedido): con el chip prendido la lista parte de
  // los importantes de todas las carteras (estrella o etapa con «Dashboard: Sí»), ordenados por
  // estado, y se pintan como cualquier lead. Los demás filtros y el orden se aplican encima.
  const deCarteras = useMemo(
    () => (resumenSa
      ? leadsImportantes(leadsQ.data ?? SIN_LEADS, proximasMias, cat.etapasPorId, 'estado')
      : resumen
        ? leadsDelAe(leadsQ.data ?? SIN_LEADS, proximasMias, cat.etapasPorId, agentes.myId, agentes.sdrsCubiertas, 'estado')
        // Un AE mirando su cartera ve también los leads de sus SDR en etapas del AE (useVisibleAgents).
        : leadsDeCarteras(leadsQ.data ?? SIN_LEADS, carteras ?? SIN_IDS, agentes.conLeadsDeAe ? agentes.esLeadDeAe : undefined)),
    [resumen, resumenSa, leadsQ.data, carteras, proximasMias, cat.etapasPorId, agentes.myId, agentes.sdrsCubiertas,
      agentes.conLeadsDeAe, agentes.esLeadDeAe])
  // El orden (el chip «Ordenar» o las cabeceras de la tabla): última actividad, estado o tarea (por
  // vencimiento). Sin elegir, con «Tareas» va por la próxima tarea (lo vencido arriba). Las flechas
  // del dialog recorren `visibles`, así que siguen este orden solas.
  // Lo que se vio con estos filtros se queda aunque deje de coincidir, y en el mismo lugar
  // (fijarLista): registrar una actividad o cambiar la etapa no lo mueve, así las flechas siguen
  // con el de abajo. Se reacomoda al cambiar los filtros o el orden, o al recargar. La foto vive en
  // un ref; con la misma entrada da lo mismo, así que pintar dos veces no la corre.
  const claveFiltros = claveDeFiltros(searchParams)
  const fotoDeLista = useRef<FotoDeLista | null>(null)
  // Sin orden elegido: con «Tareas», por la próxima tarea; en el Dashboard, por estado (30/11/2026,
  // por pedido); si no, como llegan.
  const ordenVigente = filtros.orden ?? (filtros.conTareas ? 'tarea' : resumen ? 'estado' : null)
  const visibles = useMemo(() => {
    const orden = ordenVigente
    const ordenar = (leads: CrmLeadRow[]) => {
      if (orden === 'estado') return ordenarPorEstado(leads, proximas, l => etapaDelLead(l, cat.etapasPorId))
      if (orden === 'actividad') return ordenarPorUltimaActividad(leads)
      if (orden === 'tarea') return ordenarPorProximaTarea(leads, proximas)
      return leads
    }
    const fijada = fijarLista(fotoDeLista.current, claveFiltros, leadsQ.data ?? SIN_LEADS, filterLeads(deCarteras, filtros, ctx), ordenar)
    fotoDeLista.current = fijada.foto
    return fijada.leads
  }, [deCarteras, filtros, ctx, proximas, cat.etapasPorId, claveFiltros, leadsQ.data, ordenVigente])
  // En el Dashboard ordenado por estado, una línea separa cada etapa de la anterior (3/12/2026, por pedido).
  const divisores = useMemo(
    () => (resumen && ordenVigente === 'estado'
      ? inicioDeCadaEtapa(visibles, l => etapaDelLead(l, cat.etapasPorId)?.id)
      : new Set<string>()),
    [resumen, ordenVigente, visibles, cat.etapasPorId])
  // «Días desde la demo» del Dashboard: la última demo realizada de cada lead.
  const demosPasadasQ = useDemosPasadas(resumenSa)
  const ultimaDemo = useMemo(() => ultimaDemoPorLead(demosPasadasQ.data ?? [], new Date()), [demosPasadasQ.data])
  // Solo SUPERADMIN ve (y toca) la columna de la estrella: un SDR no sabe ni que existe.
  // En el Dashboard no va (4/12/2026, por pedido): se marca desde la lista.
  const puedeMarcar = puedeMarcarImportante(agentes.yo) && !resumen
  const headersSinGestion = filtros.conTareas ? HEADERS_TAREAS : HEADERS
  const headersBase = resumenSa ? conGestion(headersSinGestion) : headersSinGestion
  const headers = puedeMarcar ? conEstrella(headersBase) : headersBase
  // En columnas, las etapas elegidas en «Estado» dicen qué columnas se ven (agruparPorEtapa).
  const columnas = useMemo(
    () => (enColumnas ? agruparPorEtapa(visibles, cat.etapasPorId, filtros.stageFilter) : []),
    [enColumnas, visibles, cat.etapasPorId, filtros.stageFilter])
  // Las flechas del dialog recorren los leads en el orden en que se ven: en columnas, columna por
  // columna de izquierda a derecha.
  // En columnas el lead que cambia de etapa se dibuja en su columna nueva (arrastrarlo es cambiarle
  // la etapa), pero las flechas siguen el orden de antes (12/11/2026, por pedido): siguen con el de
  // abajo. Se rearma con los filtros, como la lista.
  const fotoRecorrido = useRef<FotoDeLista | null>(null)
  const recorrido = useMemo(() => {
    if (!enColumnas) { fotoRecorrido.current = null; return visibles }
    const enOrden = columnas.flatMap(c => c.leads)
    const fijada = fijarLista(fotoRecorrido.current, claveFiltros, leadsQ.data ?? SIN_LEADS, enOrden, ordenarComo(enOrden))
    fotoRecorrido.current = fijada.foto
    return fijada.leads
  }, [enColumnas, columnas, visibles, claveFiltros, leadsQ.data])
  const contadores = useMemo(() => computeLeadListCounters(deCarteras, filtros, ctx), [deCarteras, filtros, ctx])
  // Lo marcado sobrevive a los filtros, la búsqueda y el cambio de cartera, pero reasignar mueve
  // leads de cartera: solo cuenta y solo se manda lo que se está viendo. Si no, la barra dice «5 de
  // 3» y se mueven leads que nadie estaba mirando. Se cruza al usarlo y no se borra la marca: volver
  // a sacar el filtro devuelve la selección como estaba.
  const marcadosVisibles = useMemo(() => visibles.filter(l => marcados.has(l.id)).map(l => l.id), [visibles, marcados])
  const estado = estadoDeLista({
    cargando: leadsQ.isLoading || carteras === null,
    error: leadsQ.error,
    total: leadsQ.data && carteras ? deCarteras.length : undefined,
    visibles: visibles.length,
  })

  // Se parte de la URL del navegador y no del `prev` de setSearchParams, que es la del último
  // pintado: con la lista todavía repintándose, dos cambios seguidos (buscar y tocar un lead) se
  // pisarían y el segundo borraría la búsqueda.
  const escribirUrl = (cambio: (actual: URLSearchParams) => URLSearchParams) =>
    setSearchParams(cambio(new URLSearchParams(window.location.search)), { replace: true })
  const cambiarFiltros = (patch: Partial<LeadFilterState>) => escribirUrl(p => escribirFiltros(p, patch))
  // Remonta el buscador: lo escrito que no llegó a la lista también se tiene que ir.
  const [limpiezas, setLimpiezas] = useState(0)
  const limpiarFiltros = () => {
    setLimpiezas(n => n + 1)
    escribirUrl(p => deleteLeadFilterParams(p, LEAD_FILTER_PARAMS_WITH_QUERY))
  }
  const abrirLead = (leadId: string | null) => escribirUrl(p => escribirLeadAbierto(p, leadId))
  const cambiarVista = (v: VistaCrm) => escribirUrl(p => escribirVista(p, v))

  const usuariosPorId = useMemo(() => new Map(agentes.usuarios.map(u => [u.id, u])), [agentes.usuarios])
  const variasCarteras = (carteras?.length ?? 0) > 1

  const propsDe = (lead: CrmLeadRow): RenglonProps => ({
    lead,
    etapa: etapaDelLead(lead, cat.etapasPorId),
    responsable: usuariosPorId.get(lead.assigned_to),
    esMio: variasCarteras ? lead.assigned_to === agentes.perspectivaId : null,
    onAbrir: abrirLead,
    acciones: <LeadRowActions lead={lead} puedeEscribir={agentes.puedeEditarLead(lead)} onStartReassign={empezarSeleccion} />,
    // Solo se puede marcar lo que se puede mover: un lead de una cartera de solo lectura (o en
    // onboarding) sigue abriéndose con el clic, como fuera del modo selección.
    seleccion: seleccionando && agentes.puedeEditarLead(lead)
      ? { marcado: marcados.has(lead.id), onToggle: () => alternarMarcado(lead.id) }
      : undefined,
    proxima: proximas.get(lead.id),
    hoy,
    modoTareas: filtros.conTareas,
    gestion: resumenSa ? (estaGestionado(gestionQ.data, lead.id) ? 'gestionado' : 'pendiente') : undefined,
    semaforo: resumenSa ? <SemaforoDelLead lead={lead} /> : undefined,
    diasDemo: resumenSa ? (() => { const d = ultimaDemo.get(lead.id); return d ? diasEntre(d, new Date()) : null })() : undefined,
    divisor: divisores.has(lead.id),
    ultimo: lead.id === ultimoLeadId,
    estrella: puedeMarcar ? <EstrellaImportante lead={lead} /> : undefined,
  })
  const fichaDe = (lead: CrmLeadRow): FichaProps => {
    const { etapa: _etapa, proxima: _proxima, hoy: _hoy, modoTareas: _modo, gestion: _gestion, semaforo: _semaforo, diasDemo: _diasDemo, divisor: _divisor, ultimo: _ultimo, estrella: _estrella, ...resto } = propsDe(lead)
    return {
      ...resto,
      pendientes: proximas.get(lead.id)?.pendientes ?? 0,
      conVencidas: overdueLeadIds.has(lead.id),
      arrastrable: !seleccionando && agentes.puedeEscribir(lead.assigned_to),
    }
  }
  // Soltar una ficha en otra columna la pasa a esa etapa, como el select del Dashboard:
  // Descartado abre su diálogo del motivo y cancelarlo deja al lead donde estaba.
  const actualizarLead = useActualizarLead()
  const [descartandoId, setDescartandoId] = useState<string | null>(null)
  const moverDeEtapa = (lead: CrmLeadRow, etapa: CrmStage) => {
    if (etapa.id === cat.descartada?.id) { setDescartandoId(lead.id); return }
    actualizarLead.mutate({ id: lead.id, patch: { funnel_stage_id: etapa.id, discard_reason: null, recontact_at: null } })
    if (esBuscarContacto(etapa)) setCualificandoId(lead.id)
  }
  const [cualificandoId, setCualificandoId] = useState<string | null>(null)

  // El lead abierto sale de TODOS los leads y no de los visibles: un enlace a `?lead=` tiene que
  // abrirlo aunque los filtros lo escondan. Las flechas recorren la lista tal como se ve.
  const leadAbiertoId = searchParams.get(LEAD_PARAM)
  // Con un enlace directo no se espera a la lista entera: se pide ese lead solo mientras tanto.
  const leadSueltoQ = useLead(leadAbiertoId && !leadsQ.data ? leadAbiertoId : undefined)
  const leadAbierto = leadParaAbrir(leadAbiertoId, leadsQ.data, leadSueltoQ.data)
  // El último en el que se entró queda resaltado en la lista. Se anota al abrirlo, venga de donde
  // venga el `?lead=` (la lista, las flechas del dialog, un enlace).
  // El estado se ajusta en el render (sin esperar al efecto); el efecto solo lo escribe en el navegador.
  if (leadAbiertoId && leadAbiertoId !== ultimoLeadId) setUltimoLeadId(leadAbiertoId)
  useEffect(() => { if (leadAbiertoId) guardarUltimoLead(leadAbiertoId) }, [leadAbiertoId])
  // Un enlace compartido a un lead que quien lo abre no ve (otra cartera, borrado): antes no pasaba
  // nada y no se sabía por qué. Solo si nunca estuvo abierto en esta pantalla: eliminar el lead
  // abierto también lo saca de los datos, y eso no es un enlace roto.
  const abiertosAlgunaVez = useRef(new Set<string>())
  if (leadAbierto) abiertosAlgunaVez.current.add(leadAbierto.id)
  const enlaceSinLead = !!leadAbiertoId && !!leadsQ.data && !leadAbierto && !abiertosAlgunaVez.current.has(leadAbiertoId)
  useEffect(() => {
    if (!enlaceSinLead) return
    toast.error('No se encontró ese lead', { description: 'No existe o no es de una cartera que puedas ver.' })
    setSearchParams(prev => escribirLeadAbierto(prev, null), { replace: true })
  }, [enlaceSinLead, setSearchParams])
  // Dónde estaba el abierto: si se descarta y se va de la lista, las flechas siguen desde ahí.
  const ultimaPosicion = useRef<UltimaPosicion | null>(null)
  const vecinos = vecinosEnRecorrido(recorrido.map(l => l.id), leadAbierto?.id ?? null, ultimaPosicion.current)
  if (leadAbierto && vecinos.indice !== -1) ultimaPosicion.current = { id: leadAbierto.id, indice: vecinos.indice }
  const indiceAbierto = vecinos.indice
  const pasoLead = (delta: -1 | 1) => {
    const destino = delta < 0 ? vecinos.anterior : vecinos.siguiente
    if (destino) abrirLead(destino)
  }

  // ↓ / ↑ en modo selección marcan el lead de abajo / de arriba del último tocado, para marcar de
  // a muchos sin un clic por renglón. Solo agregan: desmarcar sigue siendo con el clic. Afuera de
  // un campo de texto (el buscador) y con ningún dialog abierto encima.
  useEffect(() => {
    if (!seleccionando || aReasignar || leadAbierto) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')) return
      const ids = recorrido.map(l => l.id)
      const marcable = (id: string) => {
        const lead = recorrido.find(l => l.id === id)
        return !!lead && agentes.puedeEditarLead(lead)
      }
      const vecino = vecinoMarcable(ids, cursor, e.key === 'ArrowDown' ? 1 : -1, marcable)
      e.preventDefault()
      if (!vecino) return
      setCursor(vecino)
      setMarcados(prev => new Set(prev).add(vecino))
      document.querySelector(`[data-lead-id="${vecino}"]`)?.scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [seleccionando, aReasignar, leadAbierto, recorrido, cursor, agentes])

  const candidatos = (ids: string[]): ReassignCandidate[] => (leadsQ.data ?? [])
    .filter(l => ids.includes(l.id))
    .map(l => ({ id: l.id, clientId: l.client_id, clientName: nombreDelLead(l.client), assignedTo: l.assigned_to }))

  // Sin valores vacíos: un `false` o '' colado dejaría «Ningún lead con  y Estado.».
  const etiquetasFiltros = [
    resumen && 'Dashboard',
    filtros.q.trim() && 'Búsqueda',
    filtros.stageFilter.size > 0 && 'Estado',
    filtros.overdueOnly && 'Tareas vencidas',
    filtros.paraHoy && 'Tareas para hoy o vencidas',
    filtros.conTareas && 'Gestionar tareas',
    filtros.sinTareas && 'Sin tareas',
    filtros.objetivo && 'el objetivo elegido',
  ].filter((v): v is string => typeof v === 'string' && !!v)

  const sinResultados = (
    <div className="px-4 py-12 text-center">
      <p className="text-[15px] font-semibold text-foreground">
        Ningún lead con {formatFilterList(etiquetasFiltros) || 'estos filtros'}.
      </p>
      <Button variant="outline" className="mt-3" onClick={limpiarFiltros}>Limpiar filtros</Button>
    </div>
  )

  const dialogos = (
    <>
      <LeadDialog
        lead={leadAbierto}
        indice={indiceAbierto}
        total={recorrido.length}
        hayAnterior={vecinos.anterior !== null}
        haySiguiente={vecinos.siguiente !== null}
        onPaso={pasoLead}
        onCerrar={() => abrirLead(null)}
        onStartReassign={leadId => setAReasignar([leadId])}
      />

      {seleccionando && (
        <BulkActionBar
          selectedCount={marcadosVisibles.length}
          totalCount={recorrido.length}
          confirmLabel="Reasignar leads"
          onCancel={salirDeSeleccion}
          onConfirm={() => setAReasignar(marcadosVisibles)}
        />
      )}

      {aReasignar && (
        <ReassignLeadsDialog
          open
          onOpenChange={abierto => { if (!abierto) setAReasignar(null) }}
          candidatos={candidatos(aReasignar)}
          leads={leadsQ.data ?? []}
          isPending={reasignar.isPending}
          onConfirm={(nuevo, mover) => reasignar.mutate(
            { items: mover.map(c => ({ leadId: c.id, deNombre: nombreDe(agentes.usuarios, c.assignedTo) })), nuevo },
            { onSettled: () => { setAReasignar(null); salirDeSeleccion() } },
          )}
        />
      )}
    </>
  )

  // El número del chip: cuántos importantes hay, prendido o no (como el resto de los chips).
  const cantidadDashboard = resumen ? deCarteras.length
    : !conDashboard ? 0
      : agentes.esSuperadmin ? leadsImportantes(leadsQ.data ?? SIN_LEADS, proximasMias, cat.etapasPorId).length
        : leadsDelAe(leadsQ.data ?? SIN_LEADS, proximasMias, cat.etapasPorId, agentes.myId, agentes.sdrsCubiertas).length
  const alternarDashboard = () =>
    escribirUrl(p => escribirResumen(escribirLeadAbierto(p, null), !resumen))

  return (
    <>
      <FiltrosCrm
        filtros={filtros}
        dashboard={conDashboard ? { activo: resumen, cantidad: cantidadDashboard, onAlternar: alternarDashboard } : undefined}
        // En el Dashboard no: ya muestra todas las carteras.
        conCarteras={conCarteras && !resumen}
        contadores={contadores}
        etapas={cat.etapasActivas}
        conBuscador={isMobile || enColumnas}
        limpiezas={limpiezas}
        vista={vista}
        onVista={cambiarVista}
        onCambiar={cambiarFiltros}
        onLimpiar={limpiarFiltros}
      />

      {estado === 'cargando' && (
        <div className="flex flex-col gap-2 px-3" aria-busy="true">
          {[0, 1, 2, 3, 4].map(i => <div key={i} className="h-[52px] animate-pulse rounded-lg bg-secondary" />)}
        </div>
      )}

      {/* Un error de red NO vacía la lista: si hay datos, se siguen viendo (estadoDeLista). */}
      {estado === 'error' && (
        <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
          <p className="text-[15px] font-semibold text-foreground">No pudimos cargar los leads.</p>
          <Button variant="outline" onClick={() => void leadsQ.refetch()} disabled={leadsQ.isFetching}>
            <Icon icon={RotateCw} size="xs" className={cn(leadsQ.isFetching && 'animate-spin')} />
            {leadsQ.isFetching ? 'Reintentando…' : 'Reintentar'}
          </Button>
        </div>
      )}

      {estado === 'sin-leads' && resumen && (
        <div className="px-4 py-12 text-center">
          <p className="text-[15px] font-semibold text-foreground">No hay leads en el Dashboard.</p>
          <p className="mt-1 text-[13px] text-(--fg-2)">
            {!resumenSa
              ? 'Ni tus leads ni los de tus SDR están en una etapa del Account Executive (Demo agendada y las de después).'
              : hayEtapasEnElDashboard(cat.etapasPorId.values())
              ? 'Ninguno en las etapas elegidas ni con estrella (☆).'
              : 'Elegí las etapas en la configuración del funnel (columna «Dashboard: Sí») o marcá leads con la estrella (☆).'}
          </p>
        </div>
      )}

      {estado === 'sin-leads' && !resumen && (
        <div className="px-4 py-12 text-center">
          <p className="text-[15px] font-semibold text-foreground">
            {variasCarteras ? 'Estas carteras todavía no tienen leads.' : 'Todavía no tenés leads.'}
          </p>
          <p className="mt-1 text-[13px] text-(--fg-2)">Cargá el primero con «Nuevo lead».</p>
        </div>
      )}

      {estado === 'sin-resultados' && (isMobile || enColumnas) && sinResultados}

      {estado === 'ok' && enColumnas && <ColumnasCrm columnas={columnas} fichaDe={fichaDe} onMover={moverDeEtapa} />}
      {descartandoId && cat.descartada && (
        <DescartarLeadDialog leadId={descartandoId} etapa={cat.descartada} onClose={() => setDescartandoId(null)} />
      )}
      {cualificandoId && <CualificaLeadDialog leadId={cualificandoId} onClose={() => setCualificandoId(null)} />}

      {estado === 'ok' && isMobile && !enColumnas && (
        <div className="flex flex-col">
          {visibles.map(lead => <LeadCard key={lead.id} {...propsDe(lead)} />)}
        </div>
      )}

      {/* Sin resultados la tabla se queda: el buscador vive en su cabecera, y si se fuera con
          ella el campo desaparecería en medio del tipeo. */}
      {(estado === 'ok' || estado === 'sin-resultados') && !isMobile && !enColumnas && (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th
                  key={i}
                  colSpan={h === BUSCADOR ? 2 : undefined}
                  className={cn(
                    'sticky top-0 z-10 whitespace-nowrap bg-(--surface-2) px-[18px] py-[7px] text-left text-[12px] font-bold uppercase tracking-[0.06em] text-(--fg-2)',
                    'shadow-[inset_0_-1px_0_var(--line-strong)]',
                    i === 0 && 'w-[28px] px-0',
                    h === ESTRELLA && 'w-[36px] pl-1.5 pr-0',
                    h === BUSCADOR && 'py-[5px]',
                  )}
                >
                  {h === ESTRELLA ? (
                    <span className="inline-flex size-7 items-center justify-center" title="Importantes: van al resumen">
                      <Icon icon={Star} size="xs" />
                    </span>
                  ) : h === BUSCADOR ? (
                    <BuscadorLeads key={limpiezas} q={filtros.q} onCambiar={cambiarFiltros} className="w-full max-w-[340px]" />
                  ) : i === headers.length - 1 ? (
                    <span className="block text-right tabular-nums">{visibles.length} lead{visibles.length === 1 ? '' : 's'}</span>
                  ) : ORDEN_DE_CABECERA[h] ? (
                    // El mismo `orden` que el chip «Ordenar» de los filtros: dos puertas, un solo dato.
                    (() => {
                      const orden = ORDEN_DE_CABECERA[h]
                      const activo = ordenVigente === orden
                      return (
                        <button
                          type="button"
                          aria-pressed={activo}
                          title={activo ? 'Quitar este orden' : TITULO_DE_ORDEN[orden]}
                          onClick={() => cambiarFiltros({ orden: activo ? null : orden })}
                          className={cn('inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-foreground', activo && 'text-foreground')}
                        >
                          {h}
                          <Icon icon={ArrowDownWideNarrow} size="xs" className={cn(!activo && 'opacity-40')} />
                        </button>
                      )
                    })()
                  ) : h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {estado === 'ok'
              ? visibles.map(lead => <LeadRow key={lead.id} {...propsDe(lead)} />)
              : <tr><td colSpan={headers.length + 1 /* el buscador ocupa dos */}>{sinResultados}</td></tr>}
          </tbody>
        </table>
      )}

      {/* La agenda va con el Dashboard: plegada al borde derecho, se abre como ventanita. */}
      {resumen && (
        <AgendaPlegable leads={leadsQ.data ?? SIN_LEADS} usuariosPorId={usuariosPorId} hoy={hoy}
          myId={agentes.myId} onAbrirLead={abrirLead} />
      )}

      {dialogos}
    </>
  )
}
