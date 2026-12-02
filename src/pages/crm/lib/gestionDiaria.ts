/* «Gestión» del Dashboard (1/12/2026, por pedido): cada lead del Dashboard arranca el día en
   «Pendiente» y pasa a «Gestionado» cuando un SUPERADMIN lo abre ese día. Así se ve qué leads
   importantes nadie miró hoy. Sin migración: una fila de `roadmap_notas` por día,
   `crm-gestion-dashboard-YYYY-MM-DD`, con `{ [leadId]: { por: userId, at: ISO } }`. El día nuevo
   es otra fila, así que todo vuelve a «Pendiente» solo. */

export const PREFIJO_GESTION = 'crm-gestion-dashboard-'

export const idDeGestion = (dia: string) => `${PREFIJO_GESTION}${dia}`

export type MarcaDeGestion = { por: string; at: string }
export type GestionDelDia = Record<string, MarcaDeGestion>

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Se lee a la defensiva: vacío o roto es nada gestionado, y lo que no sirve se descarta. */
export function leerGestion(texto: string | null | undefined): GestionDelDia {
  let v: unknown
  try { v = JSON.parse(texto ?? '') } catch { return {} }
  if (!esObjeto(v)) return {}
  const out: GestionDelDia = {}
  for (const [leadId, m] of Object.entries(v)) {
    if (esObjeto(m) && typeof m.por === 'string' && typeof m.at === 'string') out[leadId] = { por: m.por, at: m.at }
  }
  return out
}

export const escribirGestion = (g: GestionDelDia) => JSON.stringify(g)

/** Queda el primero que lo gestionó en el día: volver a abrirlo no cambia nada. */
export function conGestionado(g: GestionDelDia, leadId: string, por: string, at: string): GestionDelDia {
  if (g[leadId]) return g
  return { ...g, [leadId]: { por, at } }
}

export const estaGestionado = (g: GestionDelDia | undefined, leadId: string) => !!g?.[leadId]
