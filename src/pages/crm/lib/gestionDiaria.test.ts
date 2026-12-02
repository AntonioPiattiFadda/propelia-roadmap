import { describe, expect, it } from 'vitest'
import { conGestionado, escribirGestion, estaGestionado, idDeGestion, leerGestion } from './gestionDiaria'

describe('idDeGestion', () => {
  it('is one roadmap_notas row per day', () => {
    expect(idDeGestion('2026-12-01')).toBe('crm-gestion-dashboard-2026-12-01')
  })
})

describe('leerGestion', () => {
  it('reads empty or broken text as nothing managed', () => {
    expect(leerGestion(null)).toEqual({})
    expect(leerGestion('')).toEqual({})
    expect(leerGestion('no json')).toEqual({})
    expect(leerGestion('[1,2]')).toEqual({})
  })

  it('keeps only well-formed entries', () => {
    const texto = JSON.stringify({
      a: { por: 'u1', at: '2026-12-01T10:00:00Z' },
      b: { por: 3 },
      c: 'x',
    })
    expect(leerGestion(texto)).toEqual({ a: { por: 'u1', at: '2026-12-01T10:00:00Z' } })
  })
})

describe('conGestionado', () => {
  it('marks a lead as managed by whoever opened it', () => {
    expect(conGestionado({}, 'a', 'u1', '2026-12-01T10:00:00Z'))
      .toEqual({ a: { por: 'u1', at: '2026-12-01T10:00:00Z' } })
  })

  it('keeps the first superadmin who managed it that day', () => {
    const g = { a: { por: 'u1', at: '2026-12-01T10:00:00Z' } }
    expect(conGestionado(g, 'a', 'u2', '2026-12-01T11:00:00Z')).toBe(g)
  })

  it('round-trips through the stored text', () => {
    const g = conGestionado({}, 'a', 'u1', '2026-12-01T10:00:00Z')
    expect(leerGestion(escribirGestion(g))).toEqual(g)
  })
})

describe('estaGestionado', () => {
  it('is pending unless the lead has a mark for the day', () => {
    const g = { a: { por: 'u1', at: '2026-12-01T10:00:00Z' } }
    expect(estaGestionado(g, 'a')).toBe(true)
    expect(estaGestionado(g, 'b')).toBe(false)
    expect(estaGestionado(undefined, 'a')).toBe(false)
  })
})
