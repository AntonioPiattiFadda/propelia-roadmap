import type { CrmAccountExecutive, Usuario } from '@/pages/crm/types'

/* Los Account Executives de `/equipo` (4/12/2026, por pedido). Puro: el armado de la pestaña y el
   cambio optimista del cache. La regla de qué ve un AE vive en la base (`crm_ae_puede()`) y su
   espejo en `pages/crm/lib/permisos.ts`. */

const porNombre = (a: Usuario, b: Usuario) => a.nombre.localeCompare(b.nombre, 'es')

/** Las filas: las SDR activas (son las que llaman) y, además, quien ya tenga un AE aunque no sea SDR
 *  o se haya dado de baja: si no, ese par quedaría en la base sin dónde sacarlo. Por nombre. */
export function filasDeAes(usuarios: readonly Usuario[], aes: readonly CrmAccountExecutive[]): Usuario[] {
  const conAes = new Set(aes.map(a => a.sdr_id))
  return usuarios.filter(u => (u.activo && u.rol === 'SDR') || conAes.has(u.id)).sort(porNombre)
}

/** Quién puede ser AE de `sdrId`: cualquier activo menos ella (una SDR puede ser AE de otra, y un
 *  SUPERADMIN también). Un AE ya elegido que se dio de baja se queda, para poder sacarlo. */
export function candidatosAAe(usuarios: readonly Usuario[], aes: readonly CrmAccountExecutive[], sdrId: string): Usuario[] {
  const elegidos = idsDeAes(aes, sdrId)
  return usuarios.filter(u => u.id !== sdrId && (u.activo || elegidos.has(u.id))).sort(porNombre)
}

export const idsDeAes = (aes: readonly CrmAccountExecutive[], sdrId: string): Set<string> =>
  new Set(aes.filter(a => a.sdr_id === sdrId).map(a => a.ae_id))

export const idsDeSdrs = (aes: readonly CrmAccountExecutive[], aeId: string): Set<string> =>
  new Set(aes.filter(a => a.ae_id === aeId).map(a => a.sdr_id))

/** La lista con el par agregado (`es`) o sacado. No repite ni muta la entrada. */
export function conAe<T extends CrmAccountExecutive>(aes: readonly T[], sdrId: string, aeId: string, es: boolean): T[] {
  const resto = aes.filter(a => !(a.sdr_id === sdrId && a.ae_id === aeId))
  if (!es) return resto
  const previo = aes.find(a => a.sdr_id === sdrId && a.ae_id === aeId)
  return previo ? [...aes] : [...resto, { sdr_id: sdrId, ae_id: aeId } as T]
}
