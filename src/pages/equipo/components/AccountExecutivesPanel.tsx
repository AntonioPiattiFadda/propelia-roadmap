import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AvatarUsuario } from '@/components/AvatarUsuario'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { CRM_KEYS } from '@/pages/crm/hooks/keys'
import { useCarteras } from '@/pages/crm/hooks/useCarteras'
import { mensajeDeError } from '@/pages/crm/lib/errores'
import { setAccountExecutive } from '@/pages/crm/service/crm.service'
import type { CrmAccountExecutive } from '@/pages/crm/types'
import { candidatosAAe, conAe, filasDeAes, idsDeAes, idsDeSdrs } from '../lib/accountExecutives'

/* Account Executives (4/12/2026, por pedido): de quién es AE cada uno. Una fila por SDR y, en ella,
   una pastilla por persona que puede ser su AE: prendida = es su AE. Muchos a muchos: una SDR puede
   tener varios AE y un AE cubrir varias SDR (y ser SDR de lo suyo). El AE ve y edita los leads de la
   SDR desde «Demo agendada» (las etapas con «AE: Sí» del funnel); el lead sigue en la cartera de la
   SDR. Solo SUPERADMIN (la RLS lo exige igual). Cada pastilla guarda sola, optimista y con vuelta
   atrás si falla, como la matriz de Visibilidad. */
type Cambio = { sdrId: string; aeId: string; es: boolean }
const clave = (sdrId: string, aeId: string) => `${sdrId}→${aeId}`

export function AccountExecutivesPanel() {
  const { usuarios, aes, isLoading } = useCarteras()
  const qc = useQueryClient()
  const [guardando, setGuardando] = useState<ReadonlySet<string>>(new Set())
  const marcar = (k: string, si: boolean) => setGuardando(prev => {
    const next = new Set(prev)
    if (si) next.add(k); else next.delete(k)
    return next
  })

  const set = useMutation({
    mutationFn: (v: Cambio) => setAccountExecutive(v.sdrId, v.aeId, v.es),
    onMutate: async v => {
      marcar(clave(v.sdrId, v.aeId), true)
      await qc.cancelQueries({ queryKey: CRM_KEYS.accountExecutives })
      const antes = qc.getQueryData<CrmAccountExecutive[]>(CRM_KEYS.accountExecutives)
      qc.setQueryData<CrmAccountExecutive[]>(CRM_KEYS.accountExecutives, lista => conAe(lista ?? [], v.sdrId, v.aeId, v.es))
      return { antes }
    },
    onError: (e, _v, ctx) => {
      if (ctx?.antes) qc.setQueryData(CRM_KEYS.accountExecutives, ctx.antes)
      toast.error(mensajeDeError(e))
    },
    onSettled: (_d, _e, v) => {
      marcar(clave(v.sdrId, v.aeId), false)
      void qc.invalidateQueries({ queryKey: CRM_KEYS.accountExecutives })
    },
  })

  const filas = useMemo(() => filasDeAes(usuarios, aes), [usuarios, aes])
  const porId = useMemo(() => new Map(usuarios.map(u => [u.id, u])), [usuarios])

  if (isLoading) return <div className="h-48 animate-pulse rounded-lg bg-secondary" />
  if (filas.length === 0) return <p className="text-sm text-(--fg-muted)">No hay nadie con rol SDR activo.</p>

  return (
    <div className="flex flex-col gap-4">
      <Table className="w-auto">
        <TableHeader className="bg-(--brand-soft)">
          <TableRow>
            <TableHead className="min-w-40 text-[11.5px] font-medium text-(--fg-2)">SDR</TableHead>
            <TableHead className="text-[11.5px] font-medium text-(--fg-2)">Su Account Executive</TableHead>
            <TableHead className="text-[11.5px] font-medium text-(--fg-2)">Es AE de</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filas.map(sdr => {
            const elegidos = idsDeAes(aes, sdr.id)
            const cubre = [...idsDeSdrs(aes, sdr.id)].map(id => porId.get(id)?.nombre ?? '—')
            return (
              <TableRow key={sdr.id}>
                <TableCell className="max-w-48">
                  <div className="flex items-center gap-2" title={sdr.nombre}>
                    <AvatarUsuario usuario={sdr} />
                    <span className={cn('truncate text-sm font-medium', !sdr.activo && 'text-(--fg-muted)')}>
                      {sdr.nombre}{!sdr.activo && ' (inactiva)'}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    {candidatosAAe(usuarios, aes, sdr.id).map(ae => {
                      const es = elegidos.has(ae.id)
                      return (
                        <button key={ae.id} type="button" aria-pressed={es}
                          disabled={guardando.has(clave(sdr.id, ae.id))}
                          onClick={() => set.mutate({ sdrId: sdr.id, aeId: ae.id, es: !es })}
                          title={es ? `Sacar a ${ae.nombre} como AE de ${sdr.nombre}` : `Hacer a ${ae.nombre} AE de ${sdr.nombre}`}
                          className={cn(
                            'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2 text-[12px] transition-colors disabled:opacity-60',
                            es ? 'bg-(--brand-soft) font-medium text-(--brand-soft-fg) [border:1px_solid_var(--brand)]'
                              : 'text-(--fg-muted) [border:1px_solid_var(--line)] hover:text-foreground',
                          )}>
                          <AvatarUsuario usuario={ae} />
                          {ae.nombre}
                        </button>
                      )
                    })}
                  </div>
                </TableCell>
                <TableCell className="text-[12.5px] text-(--fg-2)">{cubre.length > 0 ? cubre.join(', ') : '—'}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="max-w-3xl text-xs text-(--fg-muted)">
        El Account Executive ve y edita los leads de su SDR desde «Demo agendada» (las etapas con «AE: Sí» en
        la configuración del funnel), y los tiene en su lista y en su Dashboard. El lead sigue siendo de la SDR:
        lo sigue trabajando y cuenta para sus números. Antes de esas etapas, el AE no lo ve.
      </p>
    </div>
  )
}
