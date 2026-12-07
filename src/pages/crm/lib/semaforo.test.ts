import { describe, expect, it } from 'vitest'
import { inicioDeCadaEtapa, leerSemaforos, semaforosAlTocar, SEMAFOROS } from './semaforo'

describe('SEMAFOROS', () => {
  it('goes green, yellow, red', () => {
    expect(SEMAFOROS).toEqual(['verde', 'amarillo', 'rojo'])
  })
})

describe('leerSemaforos', () => {
  it('keeps only the known colours, once each, in green-yellow-red order', () => {
    expect(leerSemaforos(['rojo', 'verde'])).toEqual(['verde', 'rojo'])
    expect(leerSemaforos(['amarillo', 'azul', 'amarillo'])).toEqual(['amarillo'])
  })

  it('reads a single colour string as that colour', () => {
    expect(leerSemaforos('rojo')).toEqual(['rojo'])
  })

  it('reads anything else as nothing marked', () => {
    expect(leerSemaforos(null)).toEqual([])
    expect(leerSemaforos(undefined)).toEqual([])
    expect(leerSemaforos('azul')).toEqual([])
    expect(leerSemaforos(42)).toEqual([])
  })
})

describe('semaforosAlTocar', () => {
  it('adds the touched colour and keeps the others', () => {
    expect(semaforosAlTocar([], 'rojo')).toEqual(['rojo'])
    expect(semaforosAlTocar(['rojo'], 'verde')).toEqual(['verde', 'rojo'])
  })

  it('removes it when it was already marked', () => {
    expect(semaforosAlTocar(['verde', 'rojo'], 'rojo')).toEqual(['verde'])
  })

  it('clears to null when the last one is removed', () => {
    expect(semaforosAlTocar(['amarillo'], 'amarillo')).toBeNull()
  })
})

describe('inicioDeCadaEtapa', () => {
  const etapaDe = (l: { etapa: string | null }) => l.etapa

  it('marks the first lead of each stage after the first group', () => {
    const leads = [
      { id: 'a', etapa: 's1' }, { id: 'b', etapa: 's1' },
      { id: 'c', etapa: 's2' },
      { id: 'd', etapa: null }, { id: 'e', etapa: null },
    ]
    expect([...inicioDeCadaEtapa(leads, etapaDe)]).toEqual(['c', 'd'])
  })

  it('has no divider with a single group or an empty list', () => {
    expect(inicioDeCadaEtapa([{ id: 'a', etapa: 's1' }, { id: 'b', etapa: 's1' }], etapaDe).size).toBe(0)
    expect(inicioDeCadaEtapa([], etapaDe).size).toBe(0)
  })
})
