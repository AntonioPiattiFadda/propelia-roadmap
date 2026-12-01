import { useMemo } from 'react'
import { useCarteras } from '@/pages/crm/hooks/useCarteras'
import { useClientesRealtime, useOnboardings, usePlantillas } from '../hooks/useClientes'
import { datosDelAlta } from './datosDelAlta'
import { PASOS } from '../lib/pasos'
import { CuentasCreadas, UsuariosDeLaOrg } from './CuentasCreadas'
import { CabeceraDelOnboarding, CompletarOnboarding } from './OnboardingDialog'
import { TareaDelOnboarding } from './TareaDelOnboarding'

// El paso «Contacto y cuentas»: el alta de la org y el equipo (los accesos) y el mail con cada uno.
const PASO_DE_ACCESOS = PASOS.find(p => p.id === 'contacto')!

/* La pestaña «Periodo de prueba» del lead en el CRM (30/11/2026, por pedido): el alta de /clientes
   (pasos, tareas, crear usuarios, importar, etc.) sin salir del lead. Solo SUPERADMIN y solo con el
   lead en onboarding: lo decide quien la dibuja. Sin los comentarios del dialog de /clientes: en el
   lead ya están en la Actividad. */
export function PeriodoDePrueba({ leadId }: { leadId: string }) {
  const { yo, esSuperadmin, usuarios } = useCarteras()
  useClientesRealtime(esSuperadmin)
  const onboardings = useOnboardings(esSuperadmin)
  const plantillas = usePlantillas(esSuperadmin)
  const porId = useMemo(() => new Map(usuarios.map(u => [u.id, u])), [usuarios])
  const o = onboardings.data?.find(x => x.lead.id === leadId)
  const datos = useMemo(() => o
    ? datosDelAlta(o, plantillas.data ?? [], porId.get(o.assigned_to ?? '')?.nombre ?? yo?.nombre ?? 'el equipo de Propelia')
    : null, [o, plantillas.data, porId, yo])

  if (!yo) return null
  if (onboardings.isLoading) return <div className="m-4 h-48 animate-pulse rounded-lg bg-secondary" />
  if (onboardings.error && !onboardings.data) {
    return (
      <div className="flex flex-col items-start gap-2 p-4">
        <p className="text-sm text-foreground">No pudimos cargar el periodo de prueba.</p>
        <button type="button" className="text-sm underline" onClick={() => void onboardings.refetch()}>Reintentar</button>
      </div>
    )
  }
  if (!datos) return <p className="p-4 text-sm text-(--fg-2)">Este lead no tiene un alta en curso.</p>

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CabeceraDelOnboarding datos={datos} lleva={porId.get(datos.o.assigned_to ?? '')} yo={yo} compacta>
        <CompletarOnboarding datos={datos} />
      </CabeceraDelOnboarding>
      {/* Solo los accesos (por pedido): crearlos con «Dar de alta», mandarlos y las cuentas creadas. */}
      <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-5">
        {PASO_DE_ACCESOS.tareas.map(t => <TareaDelOnboarding key={t.id} datos={datos} paso={PASO_DE_ACCESOS} tarea={t} />)}
        {datos.equipoImportado && datos.orgId && datos.o.miembros.length > 0 && (
          <div className="mt-auto pt-4"><CuentasCreadas datos={datos} /></div>
        )}
        {!datos.equipoImportado && datos.orgId && (
          <div className="mt-auto pt-4"><UsuariosDeLaOrg orgId={datos.orgId} /></div>
        )}
      </section>
    </div>
  )
}
