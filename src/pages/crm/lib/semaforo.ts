/* La clasificación del Dashboard (3/12/2026, por pedido): cada lead se marca verde, amarillo o
   rojo desde su fila. Es del equipo: vive en `crm_leads.semaforo` (migración
   `20261203145833_crm_leads_semaforo`), null = sin marcar. */

export const SEMAFOROS = ['verde', 'amarillo', 'rojo'] as const
export type Semaforo = typeof SEMAFOROS[number]

/** Se lee a la defensiva: lo que no es uno de los tres es «sin marcar». */
export function leerSemaforo(v: unknown): Semaforo | null {
  return (SEMAFOROS as readonly unknown[]).includes(v) ? v as Semaforo : null
}

/** Tocar un color lo pone; tocar el que ya está lo saca. */
export function semaforoAlTocar(actual: Semaforo | null, tocado: Semaforo): Semaforo | null {
  return actual === tocado ? null : tocado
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
