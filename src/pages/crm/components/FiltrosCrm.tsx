import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDownWideNarrow, ChevronDown, Columns3, Layers, LayoutDashboard, List, ListChecks, PhoneCall, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import type { LeadListCounters } from '../lib/computeLeadListCounters'
import { alternarGrupo, esSoloEstas, etapasDePrimerContacto, etapasPorGestion } from '../lib/gestionDeEtapa'
import type { VistaCrm } from '../lib/leadFilterParams'
import type { LeadFilterState, OrdenLeads } from '../lib/leadFilters'
import type { CrmStage } from '../types'
import { AgentFilterButton } from './AgentFilterButton'

/* El número adentro del chip (`.tabular-nums`) es una chapita teñida con el color del propio
   texto, así se lee bien también sobre el rojo de «Vencidas» y el ámbar de «Para recontactar». */
const chip = (activo: boolean) => cn(
  'inline-flex h-8 cursor-pointer select-none items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium',
  'transition-[background-color,border-color,color,box-shadow] duration-150 active:scale-[.98]',
  'outline-none focus-visible:ring-2 focus-visible:ring-(--brand-200) focus-visible:ring-offset-1',
  '[&_.tabular-nums]:inline-flex [&_.tabular-nums]:h-[18px] [&_.tabular-nums]:min-w-[18px] [&_.tabular-nums]:items-center',
  '[&_.tabular-nums]:justify-center [&_.tabular-nums]:rounded-full [&_.tabular-nums]:bg-current/10 [&_.tabular-nums]:px-1.5',
  '[&_.tabular-nums]:text-[11px] [&_.tabular-nums]:font-semibold',
  activo
    ? 'font-semibold text-(--brand-soft-fg) bg-(--brand-soft) [border:1px_solid_var(--brand-200)] shadow-none'
    : 'text-(--fg-2) bg-card [border:1px_solid_var(--line)] shadow-(--shadow-sm) hover:text-foreground hover:[border-color:var(--line-strong)] hover:bg-(--surface-2)',
)

const ORDENES: { value: OrdenLeads; label: string; corto: string; ayuda: string }[] = [
  { value: 'actividad', label: 'Por última actividad', corto: 'última actividad', ayuda: 'Lo más reciente arriba; sin contactar al final' },
  { value: 'estado', label: 'Por estado', corto: 'estado', ayuda: 'Lo más avanzado del funnel arriba' },
  { value: 'tarea', label: 'Por tarea', corto: 'tarea', ayuda: 'Por vencimiento: lo vencido arriba' },
]

/* Lista / Columnas es un segmentado y no dos chips sueltos: es una sola elección, no dos filtros. */
const segmento = (activo: boolean) => cn(
  'inline-flex h-7 cursor-pointer select-none items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium',
  'transition-[background-color,color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-(--brand-200)',
  activo
    ? 'bg-card text-foreground font-semibold shadow-(--shadow-sm)'
    : 'text-(--fg-muted) hover:text-foreground',
)

const ESPERA_DE_BUSQUEDA_MS = 250

/** El buscador por nombre y teléfono. En el escritorio va en la cabecera de la tabla, en el
 *  lugar de «Alta» y «Lead»; en el teléfono, que no tiene cabecera, arriba con los chips.
 *
 *  Lo que se escribe vive acá y pasa a la URL al frenar (o con Enter, o al salir del campo). El
 *  campo NO puede tener la URL como `value`: el router la cambia en una transición y, hasta que se
 *  repinta la lista entera, React le devuelve al campo el texto viejo y se pierden letras. */
export function BuscadorLeads({ q, onCambiar, className }: {
  q: string
  onCambiar: (patch: Partial<LeadFilterState>) => void
  className?: string
}) {
  const [texto, setTexto] = useState(q)
  const enviado = useRef(q)
  const espera = useRef<number | undefined>(undefined)
  const cambiar = useRef(onCambiar)
  useLayoutEffect(() => { cambiar.current = onCambiar })

  // La URL cambió por otro lado (un enlace, «atrás»): manda ella. El eco de lo que mandó este campo
  // no se copia, que para cuando llega ya se pudo haber escrito más.
  useLayoutEffect(() => {
    if (q === enviado.current) return
    window.clearTimeout(espera.current)
    enviado.current = q
    setTexto(q)
  }, [q])
  useEffect(() => () => window.clearTimeout(espera.current), [])

  const enviar = (valor: string) => {
    window.clearTimeout(espera.current)
    if (valor === enviado.current) return
    enviado.current = valor
    cambiar.current({ q: valor })
  }
  const escribir = (valor: string) => {
    setTexto(valor)
    window.clearTimeout(espera.current)
    espera.current = window.setTimeout(() => enviar(valor), ESPERA_DE_BUSQUEDA_MS)
  }

  return (
    <span className={cn('relative block', className)}>
      <Icon icon={Search} size="sm" className="pointer-events-none absolute left-[10px] top-1/2 -translate-y-1/2 text-(--fg-muted)" />
      <input
        type="text"
        value={texto}
        onChange={e => escribir(e.target.value)}
        onBlur={() => enviar(texto)}
        onKeyDown={e => { if (e.key === 'Enter') enviar(texto) }}
        placeholder="Buscar por empresa, contacto, teléfono o email…"
        aria-label="Buscar por empresa, contacto, teléfono o email"
        // 16px en el teléfono: abajo de eso el navegador hace zoom al tocar el campo.
        className="h-8 w-full rounded-lg bg-(--surface) pl-[32px] pr-3 text-[13px] font-normal normal-case tracking-normal text-foreground outline-none transition-colors [border:1px_solid_var(--line-strong)] placeholder:text-(--fg-muted) focus:[border-color:var(--brand)] max-md:h-9 max-md:text-[16px]"
      />
    </span>
  )
}

/**
 * Chips (y el buscador, solo en el teléfono). Todo vive en la URL (lo escribe `escribirFiltros`): la
 * lista, un enlace de Equipo y el botón «atrás» dicen lo mismo. Cada número es «cuántos quedarían
 * si prendo esto», de `computeLeadListCounters`. Sin filtro de prioridad ni de gestión desde el
 * 10/10/2026: se sacaron del front para rediseñarlos.
 */
export function FiltrosCrm({ filtros, dashboard, conCarteras = false, contadores, etapas, conBuscador, limpiezas, vista, onVista, onCambiar, onLimpiar }: {
  filtros: LeadFilterState
  /** El selector de carteras (17/11/2026, por pedido; estuvo en «Herramientas»): de quién se ven los
   *  leads, o de todos. Vive en `?owners=`, no en los filtros: «Limpiar filtros» no lo toca. Solo
   *  se dibuja si ves a alguien más (lo decide `AgentFilterButton`). */
  conCarteras?: boolean
  /** El chip «Dashboard» (16/11/2026, por pedido; fue un botón de la cabecera): solo SUPERADMIN.
   *  Vive en `?resumen=`, no en los filtros: «Limpiar filtros» no lo toca. */
  dashboard?: { activo: boolean; cantidad: number; onAlternar: () => void }
  /** El buscador va acá solo cuando no hay cabecera de tabla donde ponerlo (teléfono, columnas). */
  conBuscador: boolean
  /** Cuántas veces se limpiaron los filtros: es la `key` del buscador, para que arranque vacío. */
  limpiezas: number
  contadores: LeadListCounters
  etapas: CrmStage[]
  vista: VistaCrm
  onVista: (vista: VistaCrm) => void
  onCambiar: (patch: Partial<LeadFilterState>) => void
  onLimpiar: () => void
}) {
  const hayFiltros = filtros.q.trim() !== '' || filtros.stageFilter.size > 0 || filtros.sinTareas
    || filtros.overdueOnly || filtros.conTareas || filtros.paraRecontactar || filtros.pendienteAgendar || filtros.paraHoy || filtros.orden !== null
    || filtros.objetivo !== null
  const columnas = vista === 'columnas'
  const ordenVigente = filtros.orden ?? (filtros.conTareas ? 'tarea' : dashboard?.activo ? 'estado' : null)
  const primerContacto = etapasDePrimerContacto(etapas)
  const porContactar = esSoloEstas(filtros.stageFilter, primerContacto)
  const porContactarCount = primerContacto.reduce((n, id) => n + contadores.stageCount(id), 0)

  const alternar = <T,>(set: Set<T>, v: T) => {
    const next = new Set(set)
    if (next.has(v)) next.delete(v)
    else next.add(v)
    return next
  }

  return (
    // Un solo renglón de filtros. Si no entran, bajan solos.
    <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2 max-md:px-2">
        {conBuscador && <BuscadorLeads key={limpiezas} q={filtros.q} onCambiar={onCambiar} className="mr-0.5 w-full md:w-[340px]" />}

        <span className="mr-0.5 text-[12px] font-bold uppercase tracking-[0.06em] text-(--fg-2)">Filtros</span>

        {dashboard && (
          <button type="button" aria-pressed={dashboard.activo} className={chip(dashboard.activo)}
            title="Leads importantes de todas las carteras: con estrella o en una etapa con «Dashboard: Sí»"
            onClick={dashboard.onAlternar}>
            <Icon icon={LayoutDashboard} size="xs" />
            Dashboard <span className="tabular-nums">{dashboard.cantidad}</span>
          </button>
        )}

        {conCarteras && <AgentFilterButton className={cn(chip(false), 'data-[state=open]:[border-color:var(--brand-200)]')} />}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {/* Más grande que el resto de los chips (20/10/2026, por pedido): es el filtro que más se usa. */}
            <button type="button"
              className={cn(chip(filtros.stageFilter.size > 0), 'h-9 gap-2 px-4 text-[13.5px] font-semibold data-[state=open]:[border-color:var(--brand-200)] data-[state=open]:shadow-(--shadow-md)')}>
              <Icon icon={Layers} size="sm" />
              Estado{filtros.stageFilter.size > 0 && <span className="tabular-nums">{filtros.stageFilter.size}</span>}
              <Icon icon={ChevronDown} size="sm" className="transition-transform duration-150 [[data-state=open]_&]:rotate-180" />
            </button>
          </DropdownMenuTrigger>
          {/* Descartado es una opción más (16/10/2026): sin elegirla, los descartados no se ven.
              Reemplazó al chip «Incluir descartados». Desde el 20/10/2026 va en subgrupos: Primer
              contacto, Seguimiento y Otros (sin clasificar y fuera del funnel), de `etapasPorGestion`. */}
          {/* Renglones compactos (17/11/2026, por pedido): con todas las etapas el menú pasaba el
              alto de la pantalla y había que scrollear hacia arriba. */}
          <DropdownMenuContent align="start" className="w-64 rounded-xl p-1 shadow-lg">
            {etapasPorGestion(etapas).map((g, i) => {
              const ids = g.etapas.map(e => e.id)
              const marcadas = ids.filter(id => filtros.stageFilter.has(id)).length
              return (
              <DropdownMenuGroup key={g.label}>
                {i > 0 && <DropdownMenuSeparator className="my-0.5" />}
                {/* El título del subgrupo es un tilde más: marca o desmarca todos sus estados de una. */}
                <DropdownMenuCheckboxItem
                  className="min-h-0 rounded-md pt-1 pb-0.5 text-[10px] leading-tight font-bold uppercase tracking-[0.07em] text-(--fg-2)"
                  checked={marcadas === 0 ? false : marcadas === ids.length ? true : 'indeterminate'}
                  onSelect={ev => ev.preventDefault()}
                  onCheckedChange={() => onCambiar({ stageFilter: alternarGrupo(filtros.stageFilter, ids) })}
                >
                  <span className="flex-1">{g.label}</span>
                  <span className="text-[10.5px] font-semibold normal-case tracking-normal text-(--fg-muted)">
                    {marcadas === ids.length ? 'Quitar todos' : 'Elegir todos'}
                  </span>
                </DropdownMenuCheckboxItem>
                {g.etapas.map(e => (
                  <DropdownMenuCheckboxItem
                    key={e.id}
                    className="min-h-0 rounded-md py-0.5 text-[11.5px] leading-tight"
                    checked={filtros.stageFilter.has(e.id)}
                    onSelect={ev => ev.preventDefault()}
                    onCheckedChange={() => onCambiar({ stageFilter: alternar(filtros.stageFilter, e.id) })}
                  >
                    <span className="flex-1">{e.label}</span>
                    <span className="rounded-full bg-(--surface-2) px-1.5 text-[10px] font-semibold tabular-nums text-(--fg-muted)">
                      {contadores.stageCount(e.id)}
                    </span>
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* En columnas, las tareas son tres opciones: todas, con pendientes o sin ninguna. Viven en
            el mismo `?tareas=` que el chip de la lista, así que cambiar de vista no las pierde. */}
        {columnas ? (
          <div role="group" aria-label="Tareas" className="inline-flex gap-1">
            <button type="button" aria-pressed={!filtros.conTareas && !filtros.sinTareas}
              className={chip(!filtros.conTareas && !filtros.sinTareas)}
              onClick={() => onCambiar({ conTareas: false, sinTareas: false, overdueOnly: false })}>
              Todas
            </button>
            <button type="button" aria-pressed={filtros.conTareas} className={chip(filtros.conTareas)}
              onClick={() => onCambiar({ conTareas: true, sinTareas: false })}>
              Con tareas <span className="tabular-nums">{contadores.conTareasCount}</span>
            </button>
            <button type="button" aria-pressed={filtros.sinTareas} className={chip(filtros.sinTareas)}
              onClick={() => onCambiar({ sinTareas: true, conTareas: false, overdueOnly: false })}>
              Sin tareas <span className="tabular-nums">{contadores.sinTareasCount}</span>
            </button>
          </div>
        ) : (
          // «Sin tareas» se elige en columnas; en la lista aparece solo si quedó puesto, para
          // que no filtre escondido y se pueda apagar.
          filtros.sinTareas && (
            <button type="button" aria-pressed className={chip(true)}
              onClick={() => onCambiar({ sinTareas: false })}>
              Sin tareas <span className="tabular-nums">{contadores.sinTareasCount}</span>
            </button>
          )
        )}

        {/* Los de «Seguimiento» sin tarea pendiente (20/10/2026, por pedido): nadie los va a volver
            a llamar. Va siempre. Desde el 12/11/2026 (por pedido) prendido y apagado no se confunden:
            apagado es solo el contorno rojo (si hay alguno), prendido es relleno rojo lleno. */}
        <button type="button" aria-pressed={filtros.pendienteAgendar}
          className={filtros.pendienteAgendar
            ? cn(chip(false), 'font-semibold text-white bg-(--danger) [border:1px_solid_var(--danger)] shadow-(--shadow-sm) hover:text-white hover:bg-(--danger-strong) hover:[border-color:var(--danger-strong)]')
            : contadores.pendienteAgendarCount > 0
              ? cn(chip(false), 'text-(--danger-fg) [border:1px_solid_var(--danger)] hover:text-(--danger-fg) hover:bg-(--danger-soft) hover:[border-color:var(--danger)]')
              : chip(false)}
          onClick={() => onCambiar({ pendienteAgendar: !filtros.pendienteAgendar })}>
          Pendiente agendar tarea <span className="tabular-nums">{contadores.pendienteAgendarCount}</span>
        </button>

        {/* «Gestionar tareas» (fue «Tareas», a la derecha, al lado de la vista; 12/11/2026 por pedido
            se mudó acá). Convierte la lista en la planilla de tareas: además de filtrar, ordena por
            la próxima tarea y cambia las columnas (ver CrmLeadList). Apagarla apaga también sus
            subfiltros, que si no quedarían prendidos y escondidos. En columnas no va: ahí las tareas
            son el grupo Todas / Con / Sin. */}
        {!columnas && (
          <button type="button" aria-pressed={filtros.conTareas} className={chip(filtros.conTareas)}
            onClick={() => onCambiar(filtros.conTareas
              ? { conTareas: false, overdueOnly: false }
              : { conTareas: true })}>
            <Icon icon={ListChecks} size="xs" />
            Gestionar tareas <span className="tabular-nums">{contadores.conTareasCount}</span>
          </button>
        )}

        {/* «Vencidas» es subfiltro de «Tareas» (12/10/2026): aparece cuando está prendida, o si un
            enlace viejo trae solo `overdue=1`, para que se pueda apagar. Con alguna tarea vencida el
            chip se pone rojo: es el aviso que antes daba la agenda roja de cada renglón. Apagado es
            solo el contorno rojo; el relleno es «prendido» (17/10/2026: relleno siempre, parecía
            apretado aunque no filtrara). */}
        {(filtros.conTareas || filtros.overdueOnly) && (
          <button type="button" aria-pressed={filtros.overdueOnly}
            className={contadores.overdueLeadCount > 0
              ? cn(chip(false), 'text-(--danger-fg) [border:1px_solid_var(--danger)] hover:text-(--danger-fg) hover:[border-color:var(--danger)]',
                filtros.overdueOnly && 'font-semibold bg-(--danger-soft) hover:bg-(--danger-soft) shadow-none [border-width:1.5px]')
              : chip(filtros.overdueOnly)}
            onClick={() => onCambiar({ overdueOnly: !filtros.overdueOnly })}>
            Vencidas <span className="tabular-nums">{contadores.overdueLeadCount}</span>
          </button>
        )}

        {/* «Por contactar» (12/11/2026, por pedido): el modo de trabajo del primer contacto. Es un
            atajo y no un filtro nuevo: pone en «Estado» las etapas de «Primer contacto» y ordena por
            última actividad. Se ve prendido mientras «Estado» tenga exactamente esas etapas; tocarlo
            prendido limpia las dos cosas. Apaga los chips de tareas, que con él darían cero. */}
        {primerContacto.length > 0 && (
          <button type="button" aria-pressed={porContactar} className={chip(porContactar)}
            title="Leads de las etapas de «Primer contacto», ordenados por última actividad"
            onClick={() => onCambiar(porContactar
              ? { stageFilter: new Set(), orden: null }
              : {
                  stageFilter: new Set(primerContacto), orden: 'actividad',
                  pendienteAgendar: false, conTareas: false, sinTareas: false, overdueOnly: false, paraHoy: false,
                })}>
            <Icon icon={PhoneCall} size="xs" />
            Por contactar <span className="tabular-nums">{porContactarCount}</span>
          </button>
        )}

        {/* Los descartados que «podrían calificar» vuelven acá cuando llega su fecha (recontact_at).
            Con alguno pendiente el chip se pone ámbar: es
            trabajo que volvió, no una alarma. Sin ninguno, solo aparece si está prendido. */}
        {(contadores.recontactarCount > 0 || filtros.paraRecontactar) && (
          <button type="button" aria-pressed={filtros.paraRecontactar}
            className={contadores.recontactarCount > 0
              ? cn(chip(false), 'text-(--warning-fg) bg-(--warning-soft) [border:1px_solid_var(--warning)] hover:bg-(--warning-soft)',
                filtros.paraRecontactar && 'font-semibold [border-width:1.5px]')
              : chip(filtros.paraRecontactar)}
            onClick={() => onCambiar({ paraRecontactar: !filtros.paraRecontactar })}>
            Para recontactar <span className="tabular-nums">{contadores.recontactarCount}</span>
          </button>
        )}

        {/* «Tareas vencidas» (`?hoy=1`) salió de los chips el 12/11/2026, por pedido. Un enlace que
            la traiga puesta la muestra, para que no filtre escondida y se pueda apagar. */}
        {filtros.paraHoy && (
          <button type="button" aria-pressed className={chip(true)}
            onClick={() => onCambiar({ paraHoy: false })}>
            Tareas vencidas <span className="tabular-nums">{contadores.paraHoyCount}</span>
          </button>
        )}

        {hayFiltros && (
          <Button variant="ghost" size="sm" onClick={onLimpiar}>
            <Icon icon={X} size="xs" />
            Limpiar filtros
          </Button>
        )}

        <div className="ml-auto inline-flex items-center gap-1.5">
        {/* El orden: no filtra. Fue un subchip de «Tareas» con vencimiento / estado (17/10/2026);
            desde el 20/10/2026 se ve siempre en la lista y tiene tres: última actividad, estado y
            tarea (por vencimiento, ordenarPorProximaTarea). Sin elegir, con «Tareas» va por tarea.
            Es el mismo `orden` que las cabeceras de la tabla; va también acá porque el teléfono no
            tiene cabecera. En columnas no va: ahí el estado ya es la columna. Desde el 20/10/2026
            va a la derecha, al lado de «Tareas» y no con los filtros (por pedido): no filtra. */}
        {!columnas && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={chip(filtros.orden !== null)}>
                <Icon icon={ArrowDownWideNarrow} size="xs" />
                {ordenVigente ? `Ordenar: ${ORDENES.find(o => o.value === ordenVigente)?.corto}` : 'Ordenar'}
                <Icon icon={ChevronDown} size="xs" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuRadioGroup
                value={ordenVigente ?? ''}
                onValueChange={v => onCambiar({ orden: v as OrdenLeads })}
              >
                {ORDENES.map(o => (
                  <DropdownMenuRadioItem key={o.value} value={o.value} className="text-xs">
                    <span className="flex flex-col">
                      {o.label}
                      <span className="text-(--fg-muted)">{o.ayuda}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* La vista no es un filtro: «Limpiar filtros» no la toca. */}
        <div role="group" aria-label="Vista"
          className="inline-flex items-center gap-0.5 rounded-full bg-(--surface-2) p-0.5 [border:1px_solid_var(--line)]">
          <button type="button" aria-pressed={!columnas} className={segmento(!columnas)} onClick={() => onVista('lista')}>
            <Icon icon={List} size="xs" />
            Lista
          </button>
          <button type="button" aria-pressed={columnas} className={segmento(columnas)} onClick={() => onVista('columnas')}>
            <Icon icon={Columns3} size="xs" />
            Columnas
          </button>
        </div>
        </div>
    </div>
  )
}
