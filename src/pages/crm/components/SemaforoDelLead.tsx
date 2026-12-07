import { cn } from '@/lib/utils'
import { useActualizarLead } from '../hooks/useLeadMutaciones'
import { leerSemaforos, semaforosAlTocar, SEMAFOROS, type Semaforo } from '../lib/semaforo'
import type { CrmLeadRow } from '../types'

/* La clasificación del Dashboard (3/12/2026, por pedido): tres puntos en la fila, multiselect desde
   el 4/12/2026; tocar uno lo suma y tocar uno marcado lo saca. Es del equipo (`crm_leads.semaforo`):
   optimista con vuelta atrás (`useActualizarLead`); sin la migración corrida, el aviso es
   FALTA_MIGRACION. */
const COLOR: Record<Semaforo, { fondo: string; nombre: string }> = {
  verde: { fondo: 'var(--success)', nombre: 'Verde' },
  amarillo: { fondo: 'var(--warning)', nombre: 'Amarillo' },
  rojo: { fondo: 'var(--danger)', nombre: 'Rojo' },
}

export function SemaforoDelLead({ lead }: { lead: Pick<CrmLeadRow, 'id' | 'semaforo'> }) {
  const actualizar = useActualizarLead()
  const actuales = leerSemaforos(lead.semaforo)
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Clasificación">
      {SEMAFOROS.map(s => {
        const marcado = actuales.includes(s)
        return (
          <button
            key={s}
            type="button"
            aria-pressed={marcado}
            aria-label={marcado ? `${COLOR[s].nombre}: tocá para sacarlo` : `Marcar ${COLOR[s].nombre.toLowerCase()}`}
            title={marcado ? `${COLOR[s].nombre}. Tocá para sacarlo.` : `Marcar ${COLOR[s].nombre.toLowerCase()}`}
            onClick={e => {
              e.stopPropagation()
              actualizar.mutate({ id: lead.id, patch: { semaforo: semaforosAlTocar(actuales, s) } })
            }}
            className="inline-flex size-6 items-center justify-center rounded-full outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-(--brand-200)"
          >
            <span aria-hidden
              className={cn('block size-3.5 rounded-full transition-opacity', marcado ? 'opacity-100 ring-2 ring-offset-1 ring-offset-card' : 'opacity-25')}
              style={{ background: COLOR[s].fondo, ...(marcado ? { ['--tw-ring-color' as string]: COLOR[s].fondo } : {}) }} />
          </button>
        )
      })}
    </div>
  )
}
