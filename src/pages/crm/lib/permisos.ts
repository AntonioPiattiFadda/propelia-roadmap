import type { CrmAccountExecutive, CrmDataAccess, CrmStage, Usuario } from '../types'

/* El espejo en pantalla de `crm_puede()` (supabase/schema.sql). NO es la seguridad —esa vive en
   la RLS—: sirve para no mostrarle a un SDR un botón que la base le va a rechazar. Misma
   relación que `accesoDe()` con `es_usuario()`. Si cambia la regla de allá, cambia acá. */

export type NivelAcceso = 'read' | 'write'
export type Acceso = Pick<CrmDataAccess, 'viewer_id' | 'subject_id' | 'access'>
export type YoPermisos = Pick<Usuario, 'id' | 'rol' | 'activo'> | null | undefined

export function esSuperadmin(yo: YoPermisos): boolean {
  return !!yo && yo.activo && yo.rol === 'SUPERADMIN'
}

/** El «importante» de un lead (23/10/2026): solo un SUPERADMIN lo ve y lo cambia, en cualquier
 *  cartera. Espejo del trigger `crm_leads_importante_solo_superadmin` (supabase/schema.sql). */
export const puedeMarcarImportante = (yo: YoPermisos): boolean => esSuperadmin(yo)

export function nivelSobre(yo: YoPermisos, owner: string, accesos: readonly Acceso[]): NivelAcceso | null {
  if (!yo || !yo.activo) return null
  if (owner === yo.id || esSuperadmin(yo)) return 'write'
  const fila = accesos.find(a => a.viewer_id === yo.id && a.subject_id === owner)
  if (fila?.access === 'write') return 'write'
  if (fila?.access === 'read') return 'read'
  return null
}

export const puedeLeer = (yo: YoPermisos, owner: string, accesos: readonly Acceso[]) =>
  nivelSobre(yo, owner, accesos) !== null

export const puedeEscribir = (yo: YoPermisos, owner: string, accesos: readonly Acceso[]) =>
  nivelSobre(yo, owner, accesos) === 'write'

/* Un lead en onboarding sigue en el CRM y, desde el 24/11/2026 (por pedido), se edita igual que
   cualquiera: etapa, tareas, actividad y demo. Del 13/11 al 24/11/2026 fue de solo lectura. */
export const enOnboarding = (lead: { lead_type?: string | null }) => lead.lead_type === 'ONBOARDING'

/* El Account Executive (4/12/2026, por pedido): espejo de `crm_ae_puede()` (supabase/schema.sql).
   El AE de una SDR ve Y edita sus leads mientras estén en una etapa viva con `visible_para_ae`
   («Demo agendada» y las de después). El lead sigue en la cartera de la SDR: no es un permiso sobre
   la cartera, por eso no entra en `nivelSobre` ni en `carterasVisibles` (ni en «Ver como»). */

/** Lo que hace falta para la regla del AE: los pares de `crm_account_executives` y las etapas. */
export type DatosDeAe = {
  aes: readonly CrmAccountExecutive[]
  etapas: ReadonlyMap<string, Pick<CrmStage, 'visible_para_ae' | 'deleted_at'>>
}

/** Las SDR de las que soy Account Executive. Un inactivo no cubre a nadie (`es_usuario()`). */
export function sdrsQueCubro(yo: YoPermisos, aes: readonly CrmAccountExecutive[]): Set<string> {
  if (!yo || !yo.activo) return new Set()
  return new Set(aes.filter(a => a.ae_id === yo.id).map(a => a.sdr_id))
}

export const esAccountExecutive = (yo: YoPermisos, aes: readonly CrmAccountExecutive[]) => sdrsQueCubro(yo, aes).size > 0

/** Si el AE ve los leads de esta etapa. Sin la columna en la base (undefined) o borrada, no. */
export function etapaVisibleParaAe(etapa: Pick<CrmStage, 'visible_para_ae' | 'deleted_at'> | null | undefined): boolean {
  return etapa?.visible_para_ae === true && etapa.deleted_at == null
}

/** Si el lead lo veo y lo edito por ser AE de su dueña. Lo mío no cuenta: ya es mío. */
export function esLeadDeAe(yo: YoPermisos, lead: { assigned_to: string; funnel_stage_id?: string | null }, ae: DatosDeAe): boolean {
  if (!yo || !yo.activo || lead.assigned_to === yo.id || !lead.funnel_stage_id) return false
  return sdrsQueCubro(yo, ae.aes).has(lead.assigned_to) && etapaVisibleParaAe(ae.etapas.get(lead.funnel_stage_id))
}

/** Escribir en la cartera o, con `ae`, ser AE de su dueña con el lead en una etapa del AE. */
export const puedeEditarLead = (
  yo: YoPermisos, lead: { assigned_to: string; funnel_stage_id?: string | null; lead_type?: string | null },
  accesos: readonly Acceso[], ae?: DatosDeAe,
) => puedeEscribir(yo, lead.assigned_to, accesos) || (!!ae && esLeadDeAe(yo, lead, ae))

const porNombre =(a: Usuario, b: Usuario) => a.nombre.localeCompare(b.nombre, 'es')

/**
 * Las carteras que puedo mirar: la propia primero y el resto por nombre. El orden es estable
 * porque estos ids terminan en la URL y en el selector. Incluye inactivos: sus leads siguen en
 * la base y alguien los tiene que poder ver para repartirlos.
 */
export function carterasVisibles(yo: YoPermisos, usuarios: Usuario[], accesos: readonly Acceso[]): Usuario[] {
  if (!yo || !yo.activo) return []
  const propia = usuarios.find(x => x.id === yo.id)
  const otras = usuarios.filter(x => x.id !== yo.id && puedeLeer(yo, x.id, accesos)).sort(porNombre)
  return propia ? [propia, ...otras] : otras
}

/** Donde puedo cargar o reasignar: con write y activas (la RPC rechaza un responsable inactivo). */
export function carterasConEscritura(yo: YoPermisos, usuarios: Usuario[], accesos: readonly Acceso[]): Usuario[] {
  return carterasVisibles(yo, usuarios, accesos).filter(x => x.activo && puedeEscribir(yo, x.id, accesos))
}

/* «Ver como» (23/10/2026): mirar el CRM desde la perspectiva de otro, sin ser otro. Solo cambia
   qué es «lo mío» en pantalla; los permisos siguen siendo los de quien mira (son los que aplica la
   RLS). Por eso pide poder leer su cartera: mirar como alguien a quien no ves sería una lista vacía. */

/** A quién puedo mirar como: activos cuya cartera veo, sin mí, por nombre. Es la lista del selector. */
export function puedeVerComo(yo: YoPermisos, usuarios: Usuario[], accesos: readonly Acceso[]): Usuario[] {
  if (!yo) return []
  return carterasVisibles(yo, usuarios, accesos).filter(x => x.id !== yo.id && x.activo).sort(porNombre)
}

/** El `?como=` de la URL, si vale. Uno mismo, un desconocido, un inactivo o alguien que no veo = null:
 *  el CRM se comporta como siempre, sin cartel ni error. */
export function comoValido(yo: YoPermisos, comoId: string | null, usuarios: Usuario[], accesos: readonly Acceso[]): Usuario | null {
  if (!yo || !comoId || comoId === yo.id) return null
  return puedeVerComo(yo, usuarios, accesos).find(x => x.id === comoId) ?? null
}

/** Quiénes ven la cartera de `owner` (el otro lado de `crm_puede`): el dueño, los SUPERADMIN y
 *  quien tiene una fila en `crm_data_access` sobre ella. Solo activos, por nombre. Es a quién se
 *  le puede pasar una tarea de un lead de esa cartera (4/11/2026). Ojo: un SDR solo lee sus propias
 *  filas de `crm_data_access`, así que a él le salen el dueño, los SUPERADMIN y él mismo. `actual`
 *  (el dueño de hoy) se queda aunque no califique, como `elegibles()`: si no, no se vería elegido. */
export function quienesVenLaCartera(owner: string, usuarios: Usuario[], accesos: readonly Acceso[], actual?: string): Usuario[] {
  const ven = (x: Usuario) => x.activo && (x.id === owner || x.rol === 'SUPERADMIN'
    || accesos.some(a => a.viewer_id === x.id && a.subject_id === owner))
  return usuarios.filter(x => ven(x) || x.id === actual).sort(porNombre)
}

export function nombreDe(usuarios: Usuario[], id: string | null): string {
  return (id && usuarios.find(x => x.id === id)?.nombre) || 'Sin responsable'
}
