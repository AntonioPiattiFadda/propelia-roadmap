/* «Días desde la demo» del Dashboard (3/12/2026, por pedido): cuántos días pasaron desde la última
   demo realizada del lead. Realizada = no cancelada y con la hora ya pasada, esté marcada hecha o
   no (muchas quedan «Sin marcar»). Qué reunión es una demo lo decide la consulta
   (`demosPasadas`: con lead, sin `onboarding_task`, título «Demo…»), como `ultimaDemoAgendada`. */

export type DemoPasada = { lead_id: string | null; starts_at: string; status: string }

/** Por lead, el `starts_at` de su última demo realizada. */
export function ultimaDemoPorLead(demos: DemoPasada[], ahora: Date): Map<string, string> {
  const ultima = new Map<string, string>()
  for (const d of demos) {
    if (!d.lead_id || d.status === 'cancelled') continue
    const t = new Date(d.starts_at).getTime()
    if (!(t <= ahora.getTime())) continue
    const previa = ultima.get(d.lead_id)
    if (!previa || new Date(previa).getTime() < t) ultima.set(d.lead_id, d.starts_at)
  }
  return ultima
}

/** Días de calendario (locales) entre `iso` y `ahora`: la demo de ayer a la noche es «1», no «0». */
export function diasEntre(iso: string, ahora: Date): number {
  const a = new Date(iso)
  const desde = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const hasta = Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  return Math.round((hasta - desde) / 86_400_000)
}
