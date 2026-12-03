import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Icon } from '@/components/ui/icon'
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { horaEnVenezuela, textoVenezuela } from '../lib/alarmas'
import { conPrefijoDePais, PREFIJOS_DE_PAIS, type CampoDecisor } from '../lib/clientData'
import type { CrmStage } from '../types'
import { OpcionesDeEtapa, StageBadge } from './leadCells'
import { ChipsDeVencimiento, HoraDeEspana } from './TareasDelLead'

/* Los renglones del registro de actividad que comparten la llamada y la demo (23/10/2026, por
   pedido: «mismo orden y diseño, para no marear»). Solo pintan: el estado y las reglas son de quien
   los usa (`ActividadLead` y `useRegistroDeDemo`). Con una copia por formulario, el arreglo que se
   hace en uno no llega nunca al otro. */

export const pastilla = (on: boolean) => cn(
  'inline-flex h-7 max-w-[200px] shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[12px] transition-colors',
  on ? 'font-semibold text-(--brand-soft-fg) bg-(--brand-soft) [border:1px_solid_var(--brand-100)]'
    : 'text-(--fg-2) bg-card [border:1px_solid_var(--line)] hover:bg-(--surface-2)',
)

/** El «+» discreto que abre el campo para escribir a mano. */
export const botonEscribir = 'inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-(--fg-faint) transition-colors hover:bg-(--surface-2) hover:text-(--fg-2)'

/** El campo de una línea para escribir a mano (con quién, el número, el decisor). */
export const campoEscrito = 'h-7 min-w-[150px] flex-1 rounded-md bg-card px-2.5 text-[12.5px] text-foreground outline-none [border:1px_solid_var(--line)] focus:[border-color:var(--line-strong)] placeholder:text-(--fg-faint) max-md:text-[16px]'

/** El texto del registro, en rojo si falta. */
export const claseDelTexto = (rojo: boolean) => cn(
  'block max-h-[50vh] min-h-9 w-full resize-y rounded-md bg-card px-3 py-2 text-[13.5px] leading-5 text-foreground outline-none [border:1px_solid_var(--line)] focus:[border-color:var(--line-strong)] placeholder:text-(--fg-faint) max-md:text-[16px]',
  rojo && '[border-color:var(--danger)] bg-(--danger-soft)')

/** Un renglón que falta se marca entero en rojo, y su rótulo también. */
export const filaEnRojo = (rojo: boolean) => rojo && 'rounded-md bg-(--danger-soft) px-2 py-1 [outline:1px_solid_var(--danger)]'
export const rotuloEnRojo = (rojo: boolean) => rojo ? 'font-semibold text-(--danger)' : 'text-(--fg-muted)'

/* «Teléfono contacto» (la llamada y el contacto fallido desde el 16/10/2026; la demo desde el
   4/11/2026, por pedido): una pastilla por número cargado, se elige uno. El escrito a mano (uno
   solo) es una pastilla más, elegida, que se saca con su ✕; el «+» abre el campo. Lo que se hace
   con lo escrito (elegir el cargado o agregarlo como nuevo, `telefonoEscrito`) es de quien la usa. */
export function FilaDeTelefono({
  cargados, nuevo, elegido, onElegir, onEscrito, onSacarNuevo, rojo, rotulo = 'Teléfono contacto', tituloNuevo, placeholder = 'Escribí el número…',
  conPrefijo = false,
}: {
  cargados: readonly { numero: string; etiqueta: string }[]
  /** El escrito a mano que no estaba cargado, o null. */
  nuevo: string | null
  /** El número elegido, o null. */
  elegido: string | null
  onElegir: (numero: string | null) => void
  onEscrito: (escrito: string) => void
  onSacarNuevo: () => void
  rojo: boolean
  rotulo?: string
  tituloNuevo: string
  placeholder?: string
  /** El número nuevo se escribe con un selector de prefijo al lado, España de entrada (la demo,
   *  que es para WhatsApp: 4/11/2026, por pedido). Lo que llega a `onEscrito` ya lo lleva. */
  conPrefijo?: boolean
}) {
  const [escribiendo, setEscribiendo] = useState(false)
  const [escrito, setEscrito] = useState('')
  const [prefijo, setPrefijo] = useState<string>(PREFIJOS_DE_PAIS[0].prefijo)
  const terminar = () => {
    setEscribiendo(false)
    const e = escrito
    setEscrito('')
    onEscrito(conPrefijo ? conPrefijoDePais(prefijo, e) : e)
  }
  const cancelar = (e: React.KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); setEscrito(''); setEscribiendo(false) }
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', filaEnRojo(rojo))}>
      <span className={cn('mr-0.5 text-[11.5px]', rotuloEnRojo(rojo))}>{rotulo}</span>
      <div role="radiogroup" aria-label={rotulo} className="contents">
        {cargados.map(t => {
          const on = elegido === t.numero
          return (
            <button key={t.numero} type="button" role="radio" aria-checked={on} title={t.numero}
              onClick={() => onElegir(on ? null : t.numero)} className={pastilla(on)}>
              <span className="truncate">{t.etiqueta === t.numero ? t.numero : `${t.etiqueta} · ${t.numero}`}</span>
            </button>
          )
        })}
        {/* El escrito a mano se elige como cualquier otro y se saca con su ✕. Llevó un «+»
            y tocarlo entero lo sacaba: nacía donde estaba el «+» de escribir, y apretarlo
            para agregar otro lo borraba (17/10/2026). */}
        {nuevo && (
          <span className={cn(pastilla(elegido === nuevo), 'pr-1')}>
            <button type="button" role="radio" aria-checked={elegido === nuevo} title={tituloNuevo}
              onClick={() => onElegir(elegido === nuevo ? null : nuevo)}
              className="min-w-0 cursor-pointer truncate tabular-nums">
              {nuevo}
            </button>
            <button type="button" onClick={onSacarNuevo} aria-label={`Sacar ${nuevo}`} title="Sacar"
              className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-(--surface-2)">
              <X size={12} />
            </button>
          </span>
        )}
      </div>
      {!nuevo && (escribiendo ? (
        // Se termina al salir del grupo y no del campo: ir del número al prefijo no lo cierra.
        <span className="flex min-w-[150px] flex-1 gap-1"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) terminar() }}>
          {conPrefijo && (
            <select value={prefijo} onChange={e => setPrefijo(e.target.value)} aria-label="Prefijo del país"
              onKeyDown={e => { if (e.key === 'Escape') cancelar(e) }}
              className="h-7 shrink-0 cursor-pointer rounded-md bg-card px-1.5 text-[12.5px] text-foreground tabular-nums outline-none [border:1px_solid_var(--line)] focus:[border-color:var(--line-strong)] max-md:text-[16px]">
              {PREFIJOS_DE_PAIS.map(p => (
                <option key={p.codigo} value={p.prefijo} title={p.pais}>{p.codigo} {p.prefijo}</option>
              ))}
            </select>
          )}
          <input autoFocus value={escrito} onChange={e => setEscrito(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); terminar() }
              if (e.key === 'Escape') cancelar(e)
            }}
            type="tel" inputMode="tel" aria-label="Escribir el número, si no está entre los cargados"
            placeholder={placeholder} className={campoEscrito} />
        </span>
      ) : (
        <button type="button" onClick={() => setEscribiendo(true)} className={botonEscribir}
          title="Escribir otro número" aria-label="Escribir otro número">
          <Icon icon={Plus} size="xs" />
        </button>
      ))}
    </div>
  )
}

/* Con quién (en la llamada «Hablaste con», en la demo «Quién asiste»): una pastilla por contacto,
   que se prenden varias; los escritos a mano se sacan con su ✕ y el «+» abre el campo. Doble clic
   en un contacto abre su ficha (20/10/2026): los dos clics prenden y apagan la pastilla, así que la
   elección queda como estaba. */
export function FilaDePersonas({
  rotulo, contactos, nuevos, con, onAlternar, onSacar, onAgregar, campoDe, onAbrirContacto, rojo, tituloNuevo, ariaEscribir,
}: {
  rotulo: string
  contactos: string[]
  nuevos: string[]
  con: string[]
  onAlternar: (nombre: string) => void
  onSacar: (nombre: string) => void
  /** Lo tipeado, sin limpiar: quien lo recibe decide si es uno nuevo o uno que ya estaba. */
  onAgregar: (escrito: string) => void
  campoDe: (nombre: string) => CampoDecisor | undefined
  onAbrirContacto?: (campo: CampoDecisor) => void
  rojo: boolean
  tituloNuevo: string
  ariaEscribir: string
}) {
  const [escribiendo, setEscribiendo] = useState(false)
  const [escrito, setEscrito] = useState('')
  const agregar = () => { setEscribiendo(false); onAgregar(escrito); setEscrito('') }
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', filaEnRojo(rojo))}>
      <span className={cn('mr-0.5 text-[11.5px]', rotuloEnRojo(rojo))}>{rotulo}</span>
      {contactos.map(c => {
        const on = con.includes(c)
        const campo = campoDe(c)
        return (
          <button key={c} type="button" aria-pressed={on}
            title={campo && onAbrirContacto ? 'Doble clic: abrir la ficha' : undefined}
            onDoubleClick={() => { if (campo) onAbrirContacto?.(campo) }}
            onClick={() => onAlternar(c)}
            className={pastilla(on)}>
            <span className="truncate">{c}</span>
          </button>
        )
      })}
      {/* Los escritos a mano se eligen como cualquier otro y se sacan con su ✕ (ver el teléfono
          escrito: el «+» que llevaban se apretaba creyendo que agregaba). */}
      {nuevos.map(c => {
        const on = con.includes(c)
        return (
          <span key={`nuevo-${c}`} className={cn(pastilla(on), 'pr-1')}>
            <button type="button" aria-pressed={on} title={tituloNuevo}
              onClick={() => onAlternar(c)} className="min-w-0 cursor-pointer truncate">
              {c}
            </button>
            <button type="button" aria-label={`Sacar a ${c}`} title="Sacar" onClick={() => onSacar(c)}
              className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-(--surface-2)">
              <X size={12} />
            </button>
          </span>
        )
      })}
      {escribiendo ? (
        <input autoFocus value={escrito} onChange={e => setEscrito(e.target.value)} onBlur={agregar}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); agregar() }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEscrito(''); setEscribiendo(false) }
          }}
          aria-label={ariaEscribir} placeholder="Escribí el nombre…" className={campoEscrito} />
      ) : (
        <button type="button" onClick={() => setEscribiendo(true)} className={botonEscribir}
          title="Escribir otro nombre" aria-label="Escribir otro nombre">
          <Icon icon={Plus} size="xs" />
        </button>
      )}
    </div>
  )
}

/* «¿Es decisor?»: se pregunta solo mientras el perfil no lo sepa (`decisorSabido`); si lo sabe,
   lo dice en una línea (`NotaDeDecisorSabido`). */
export function FilaEsDecisor({ valor, onCambiar, rojo, title }: {
  valor: boolean | null; onCambiar: (v: boolean) => void; rojo: boolean; title: string
}) {
  return (
    <div role="radiogroup" aria-label="¿Es decisor?" className={cn('flex flex-wrap items-center gap-1.5', filaEnRojo(rojo))}>
      <span className={cn('mr-0.5 text-[11.5px]', rotuloEnRojo(rojo))}>¿Es decisor?</span>
      {([[true, 'Sí'], [false, 'No']] as const).map(([v, label]) => (
        <button key={label} type="button" role="radio" aria-checked={valor === v}
          onClick={() => onCambiar(v)} title={title}
          className={pastilla(valor === v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function NotaDeDecisorSabido({ sabido }: { sabido: boolean }) {
  return (
    <p className="text-[11.5px] text-(--fg-muted)">
      {sabido ? 'Figura como decisor en el perfil.' : 'Figura como no decisor en el perfil.'}
    </p>
  )
}

/* El decisor apuntado (17/10/2026): el nombre que dio el doorkeeper. Va debajo del texto. */
export function CampoDecisorApuntado({ id, valor, onCambiar, title }: { id: string; valor: string; onCambiar: (v: string) => void; title: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <label htmlFor={id} className="mr-0.5 text-[11.5px] text-(--fg-muted)">Decisor</label>
      <input id={id} value={valor} onChange={e => onCambiar(e.target.value)}
        placeholder="Nombre de quien decide, si te lo dijeron (opcional)" title={title}
        className={cn(campoEscrito, 'min-w-[220px]')} />
    </div>
  )
}

/* «Avances para contactar al decisor» (18/11/2026, por pedido): en la llamada, solo cuando quien
   atendió no decide (`pideAvancesDelDecisor`). Reemplazó al campo libre (`CampoDecisorApuntado`,
   que sigue en la demo). Tres preguntas Sí/No con las pastillas de «¿Es decisor?»; las tres son
   obligatorias (registrar sin contestar una la pinta en rojo). El Sí abre su campo, que pasa a ser
   obligatorio. El estado y las reglas son de `ActividadLead`. La cuarta, «Horario del decisor
   conseguido», entró el mismo día (por pedido): texto libre, que el doorkeeper da horarios vagos. */
export type BloqueDelDecisor = {
  nombre: boolean | null; nombreValor: string
  telefono: boolean | null; telefonoValor: string; prefijo: string
  /** «Horario del decisor / próximo contacto» (19/11/2026, por pedido: eran dos preguntas): con Sí,
   *  cuándo se lo encuentra (texto) y el día y la hora de España de la tarea «Llamar al decisor»
   *  (sin elegir de entrada: hay que mirarlos). Los tres obligatorios. */
  horario: boolean | null; horarioValor: string; proximoFecha: string | null; proximoHora: string
  /** El título de la tarea (20/11/2026, por pedido: se elige y se escribe). null = sin tocar: se
   *  muestra y se usa el sugerido (`tituloDeLaTareaDelProximo`). */
  proximoTitulo: string | null
  email: boolean | null; emailValor: string
}
export const BLOQUE_DEL_DECISOR_VACIO: BloqueDelDecisor = {
  nombre: null, nombreValor: '', telefono: null, telefonoValor: '', prefijo: PREFIJOS_DE_PAIS[0].prefijo,
  horario: null, horarioValor: '', proximoFecha: null, proximoHora: '', proximoTitulo: null, email: null, emailValor: '',
}

function FilaSiNo({ rotulo, valor, onCambiar, rojo, children }: {
  rotulo: string; valor: boolean | null; onCambiar: (v: boolean) => void; rojo: boolean; children?: React.ReactNode
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', filaEnRojo(rojo))}>
      <div role="radiogroup" aria-label={rotulo} className="contents">
        {/* Rótulo de ancho fijo: las pastillas de las tres preguntas caen en la misma columna. */}
        <span className={cn('w-[176px] shrink-0 text-[11.5px] max-sm:w-auto', rotuloEnRojo(rojo))}>{rotulo}</span>
        {([[true, 'Sí'], [false, 'No']] as const).map(([v, label]) => (
          <button key={label} type="button" role="radio" aria-checked={valor === v}
            onClick={() => onCambiar(v)} className={pastilla(valor === v)}>
            {label}
          </button>
        ))}
      </div>
      {valor === true && children}
    </div>
  )
}

export function BloqueDecisor({ valor, onCambiar, rojo, avisoProximo, tituloSugerido }: {
  valor: BloqueDelDecisor
  onCambiar: (parcial: Partial<BloqueDelDecisor>) => void
  rojo: { nombre: boolean; telefono: boolean; horario: boolean; email: boolean; proximo: boolean; tarea: boolean }
  /** Debajo del Sí de «Próximo contacto»: por qué no se va a poder crear la tarea (la etapa no deja). */
  avisoProximo?: string | null
  /** El título que arranca escrito en «Tarea» mientras no se lo toque (`tituloDeLlamarAlDecisor`). */
  tituloSugerido: string
}) {
  const ve = valor.proximoFecha && valor.proximoHora ? horaEnVenezuela(valor.proximoFecha, valor.proximoHora) : null
  return (
    <fieldset className="flex flex-col gap-1 rounded-md px-3 pt-1 pb-2 [border:1px_solid_var(--line-soft)]">
      <legend className="px-1 text-[11.5px] font-semibold text-(--fg-2)">Avances para contactar al decisor</legend>
      <FilaSiNo rotulo="Nombre del decisor conseguido" valor={valor.nombre} onCambiar={v => onCambiar({ nombre: v })} rojo={rojo.nombre}>
        <input autoFocus value={valor.nombreValor} onChange={e => onCambiar({ nombreValor: e.target.value })}
          aria-label="Nombre del decisor" aria-invalid={rojo.nombre} placeholder="Nombre de quien decide"
          title="Se carga en el perfil como decisor al registrar" className={campoEscrito} />
      </FilaSiNo>
      <FilaSiNo rotulo="Teléfono del decisor conseguido" valor={valor.telefono} onCambiar={v => onCambiar({ telefono: v })} rojo={rojo.telefono}>
        <span className="flex min-w-[150px] flex-1 gap-1">
          <select value={valor.prefijo} onChange={e => onCambiar({ prefijo: e.target.value })} aria-label="Prefijo del país"
            className="h-7 shrink-0 cursor-pointer rounded-md bg-card px-1.5 text-[12.5px] text-foreground tabular-nums outline-none [border:1px_solid_var(--line)] focus:[border-color:var(--line-strong)] max-md:text-[16px]">
            {PREFIJOS_DE_PAIS.map(p => (
              <option key={p.codigo} value={p.prefijo} title={p.pais}>{p.codigo} {p.prefijo}</option>
            ))}
          </select>
          <input value={valor.telefonoValor} onChange={e => onCambiar({ telefonoValor: e.target.value })}
            type="tel" inputMode="tel" aria-label="Teléfono del decisor" aria-invalid={rojo.telefono} placeholder="Número"
            title="Se carga en el perfil, en el contacto del decisor, al registrar" className={campoEscrito} />
        </span>
      </FilaSiNo>
      <FilaSiNo rotulo="Email para enviar" valor={valor.email} onCambiar={v => onCambiar({ email: v })} rojo={rojo.email}>
        <input value={valor.emailValor} onChange={e => onCambiar({ emailValor: e.target.value })}
          type="email" aria-label="Email del decisor" aria-invalid={rojo.email} placeholder="casilla@inmobiliaria.com"
          title="Al registrar se abre «Mensajes» con este «Para»" className={campoEscrito} />
      </FilaSiNo>
      {/* «Horario del decisor / próximo contacto» (19/11/2026, por pedido: juntó «Horario del decisor
          conseguido» y «Próximo contacto»): con Sí, cuándo se lo encuentra (texto libre, que el
          doorkeeper da horarios vagos) y el día y la hora como en «Nueva tarea» (mismas pastillas y
          misma hora de España). Los tres son obligatorios: al registrar se crea «Llamar al decisor». */}
      <FilaSiNo rotulo="Horario del decisor / próximo contacto conseguido" valor={valor.horario}
        onCambiar={v => onCambiar({ horario: v })} rojo={rojo.horario || rojo.proximo || rojo.tarea}>
        <div className="flex basis-full flex-col gap-1.5 pt-0.5">
          <input value={valor.horarioValor} onChange={e => onCambiar({ horarioValor: e.target.value })}
            aria-label="Horario del decisor" aria-invalid={rojo.horario} placeholder="Cuándo se lo encuentra. Ej.: martes y jueves de 10 a 12"
            title="Queda en la actividad" className={cn(campoEscrito, rojo.horario && !valor.horarioValor.trim() && 'border-(--danger)')} />
          {/* El título de la tarea se elige y se escribe (20/11/2026, por pedido): arranca con el
              sugerido, que sigue al nombre del decisor mientras no se lo toque. Vacío no registra. */}
          <label className="flex flex-col gap-1">
            <span className={cn('text-[11.5px] text-(--fg-muted)', rojo.tarea && 'font-semibold text-(--danger)')}>Tarea</span>
            <input value={valor.proximoTitulo ?? tituloSugerido} onChange={e => onCambiar({ proximoTitulo: e.target.value })}
              aria-label="Título de la tarea del próximo contacto" aria-invalid={rojo.tarea} placeholder="Qué hay que hacer. Ej.: Llamar al decisor"
              className={cn(campoEscrito, rojo.tarea && 'border-(--danger)')} />
          </label>
          <span className="text-[11.5px] text-(--fg-muted)">¿Cuándo? Día y hora de la tarea:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <ChipsDeVencimiento value={valor.proximoFecha} onChange={v => onCambiar({ proximoFecha: v })} compacto />
          </div>
          <HoraDeEspana dueDate={valor.proximoFecha} value={valor.proximoHora} onChange={v => onCambiar({ proximoHora: v })}
            compacto rojo={rojo.proximo && valor.proximoFecha != null && !valor.proximoHora} />
          <span className="text-[11.5px] text-(--fg-muted)">
            {ve ? `En Venezuela: ${textoVenezuela(ve)} · ` : ''}Tarea, día y hora obligatorios: al registrar se crea, tuya, con alarma.
          </span>
          {avisoProximo && <span className="text-[11.5px] font-semibold text-(--danger)">{avisoProximo}</span>}
        </div>
      </FilaSiNo>
    </fieldset>
  )
}

/* «El lead queda en»: arranca vacía y es obligatoria (12/10/2026). */
export function CajaDeEtapa({ valor, onCambiar, opciones, actual, rojo, aviso }: {
  valor: string
  onCambiar: (id: string) => void
  opciones: CrmStage[]
  actual: CrmStage | undefined
  rojo: boolean
  aviso: string
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2 rounded-md px-3 py-2',
      rojo ? 'bg-(--danger-soft) [border:1px_solid_var(--danger)]' : 'bg-(--surface-2) [border:1px_solid_var(--line-soft)]')}>
      <span className={cn('text-[12.5px] font-semibold', rojo ? 'text-(--danger)' : 'text-foreground')}>El lead queda en</span>
      <Select value={valor} onValueChange={onCambiar}>
        <SelectTrigger aria-label="Etapa en la que queda el lead" aria-invalid={rojo}
          className={cn('h-8 w-auto min-w-[220px] bg-card text-[12.5px]', rojo && '[border-color:var(--danger)]')}>
          <SelectValue placeholder="Elegí una etapa" />
        </SelectTrigger>
        <SelectContent>
          <OpcionesDeEtapa etapas={opciones} />
        </SelectContent>
      </Select>
      {/* La etapa actual, chiquita y siempre a la vista (3/12/2026, por pedido): antes era un texto
          gris que el aviso en rojo tapaba. */}
      <span className="inline-flex items-center gap-1 text-[11px] text-(--fg-muted)" title="Etapa en la que está hoy el lead">
        Actual:
        <StageBadge etapa={actual ?? null} className="h-5 px-1.5 text-[10.5px]" />
      </span>
      {rojo && <span role="alert" className="w-full text-[11.5px] font-semibold text-(--danger)">{aviso}</span>}
    </div>
  )
}
