/* La clasificación del Dashboard (3/12/2026, por pedido): cada lead se marca verde, amarillo y/o
   rojo desde su fila; desde el 4/12/2026 (por pedido) es multiselect, varios a la vez. Es del
   equipo: vive en `crm_leads.semaforo text[]` (migración `20261203145833_crm_leads_semaforo`),
   null = sin marcar. */

export const SEMAFOROS = ['verde', 'amarillo', 'rojo'] as const
export type Semaforo = typeof SEMAFOROS[number]

/** Se lee a la defensiva: solo los tres conocidos, una vez cada uno y en orden verde-amarillo-rojo.
 *  Un string suelto se lee como ese color; cualquier otra cosa es «sin marcar». */
export function leerSemaforos(v: unknown): Semaforo[] {
  const valores: unknown[] = Array.isArray(v) ? v : [v]
  return SEMAFOROS.filter(s => valores.includes(s))
}

/** Tocar un color lo suma o lo saca, sin tocar los otros. Sin ninguno queda null. */
export function semaforosAlTocar(actuales: Semaforo[], tocado: Semaforo): Semaforo[] | null {
  const siguientes = actuales.includes(tocado)
    ? actuales.filter(s => s !== tocado)
    : SEMAFOROS.filter(s => s === tocado || actuales.includes(s))
  return siguientes.length ? siguientes : null
}

/** Las líneas divisorias del Dashboard ordenado por etapa: los ids que abren un grupo nuevo de
 *  etapa (el primero de la lista no, que arriba no hay nada que dividir). */
export function inicioDeCadaEtapa<L extends { id: string }>(leads: L[], etapaDe: (l: L) => string | null | undefined): Set<string> {
  const ids = new Set<string>()
  for (let i = 1; i < leads.length; i++) {
    if ((etapaDe(leads[i]) ?? null) !== (etapaDe(leads[i - 1]) ?? null)) ids.add(leads[i].id)
  }
  return ids
}
