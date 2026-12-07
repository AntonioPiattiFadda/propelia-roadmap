import { useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useUserSession } from '@/hooks/useUserSession'
import { useYo } from '@/hooks/useYo'
import {
  carterasConEscritura, carterasVisibles, esLeadDeAe, esSuperadmin, puedeEditarLead, puedeEscribir, sdrsQueCubro,
  type Acceso, type DatosDeAe,
} from '../lib/permisos'
import { getAccesos, getAccountExecutives, getUsuarios } from '../service/crm.service'
import type { CrmAccountExecutive, Usuario } from '../types'
import { CRM_KEYS } from './keys'
import { useCrmCatalogos } from './useCrmCatalogos'

// Vacíos estables: un `?? []` nuevo en cada render rompería los useMemo de abajo.
const SIN_USUARIOS: Usuario[] = []
const SIN_ACCESOS: Acceso[] = []
const SIN_AES: CrmAccountExecutive[] = []

/* Quién puede mirar y escribir qué cartera. Es el `@/hooks/useVisibleAgents` del producto (la
   mitad compartida): lo usan el CRM y Equipo. La selección en la URL es de cada página y vive en
   `useVisibleAgents`. */
export function useCarteras() {
  const { userSession } = useUserSession()
  const myId = userSession?.user.id ?? null
  const { data: yo } = useYo(myId ?? undefined)
  const usuariosQ = useQuery({ queryKey: CRM_KEYS.usuarios, queryFn: getUsuarios, staleTime: 5 * 60_000 })
  const accesosQ = useQuery({ queryKey: CRM_KEYS.accesos, queryFn: getAccesos })
  // Account Executives (4/12/2026): sin la migración, la lista vuelve vacía (ver el servicio).
  const aesQ = useQuery({ queryKey: CRM_KEYS.accountExecutives, queryFn: getAccountExecutives, staleTime: 5 * 60_000 })
  const { etapasPorId } = useCrmCatalogos()
  const usuarios = usuariosQ.data ?? SIN_USUARIOS
  const accesos = accesosQ.data ?? SIN_ACCESOS
  const aes = aesQ.data ?? SIN_AES
  const ae = useMemo<DatosDeAe>(() => ({ aes, etapas: etapasPorId }), [aes, etapasPorId])
  /** Las SDR de las que soy Account Executive: sus leads en etapas del AE los veo y los edito. */
  const sdrsCubiertas = useMemo(() => sdrsQueCubro(yo, aes), [yo, aes])

  const visibles = useMemo(() => carterasVisibles(yo, usuarios, accesos), [yo, usuarios, accesos])
  const conEscritura = useMemo(() => carterasConEscritura(yo, usuarios, accesos), [yo, usuarios, accesos])
  const puedeEscribirEn = useCallback((owner: string) => puedeEscribir(yo, owner, accesos), [yo, accesos])
  /** Escribir en la cartera o ser su Account Executive con el lead en una etapa del AE (`puedeEditarLead`). */
  const puedeEditar = useCallback((lead: { assigned_to: string; funnel_stage_id?: string | null; lead_type?: string | null }) =>
    puedeEditarLead(yo, lead, accesos, ae), [yo, accesos, ae])
  /** Si el lead lo veo solo por ser AE de su dueña (no por la cartera). */
  const esDeAe = useCallback((lead: { assigned_to: string; funnel_stage_id?: string | null }) =>
    esLeadDeAe(yo, lead, ae), [yo, ae])

  return {
    myId,
    yo: yo ?? null,
    usuarios,
    accesos,
    visibles,
    conEscritura,
    esSuperadmin: esSuperadmin(yo),
    puedeEscribir: puedeEscribirEn,
    puedeEditarLead: puedeEditar,
    aes,
    sdrsCubiertas,
    esAe: sdrsCubiertas.size > 0,
    esLeadDeAe: esDeAe,
    isLoading: usuariosQ.isLoading || accesosQ.isLoading || aesQ.isLoading || !yo,
  }
}
