import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { conGestionado, escribirGestion, idDeGestion, leerGestion, type GestionDelDia } from '../lib/gestionDiaria'
import { CRM_KEYS } from './keys'

/* La gestión del Dashboard vive en una fila de `roadmap_notas` por día, como los commits: sin
   migración. Se vuelve a leer cada minuto para ver lo que gestionó el otro SUPERADMIN. */
export function useGestionDelDia(dia: string, activo = true) {
  return useQuery({
    queryKey: CRM_KEYS.gestion(dia),
    enabled: activo,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('roadmap_notas').select('texto').eq('id', idDeGestion(dia)).maybeSingle()
      if (error) throw error
      return leerGestion(data?.texto)
    },
  })
}

type Marca = { dia: string; leadId: string; por: string }

/** Optimista y en silencio: es una marca de fondo, no una acción del usuario. Se relee la fila
 *  antes de escribir para no pisar lo que haya gestionado otro mientras tanto. */
export function useMarcarGestionado() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ dia, leadId, por }: Marca) => {
      const id = idDeGestion(dia)
      const { data, error } = await supabase.from('roadmap_notas').select('texto').eq('id', id).maybeSingle()
      if (error) throw error
      const antes = leerGestion(data?.texto)
      const nuevos = conGestionado(antes, leadId, por, new Date().toISOString())
      if (nuevos !== antes) {
        const { error: e } = await supabase.from('roadmap_notas').upsert({ id, texto: escribirGestion(nuevos), titulo: '', orden: 0 })
        if (e) throw e
      }
      return nuevos
    },
    onMutate: async ({ dia, leadId, por }) => {
      await qc.cancelQueries({ queryKey: CRM_KEYS.gestion(dia) })
      const antes = qc.getQueryData<GestionDelDia>(CRM_KEYS.gestion(dia))
      qc.setQueryData<GestionDelDia>(CRM_KEYS.gestion(dia), conGestionado(antes ?? {}, leadId, por, new Date().toISOString()))
      return { antes }
    },
    onSuccess: (nuevos, { dia }) => qc.setQueryData(CRM_KEYS.gestion(dia), nuevos),
    onError: (_e, { dia }, ctx) => qc.setQueryData(CRM_KEYS.gestion(dia), ctx?.antes),
  })
}
