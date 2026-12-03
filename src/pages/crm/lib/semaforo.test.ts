import { describe, expect, it } from 'vitest'
import { inicioDeCadaEtapa, leerSemaforo, semaforoAlTocar, SEMAFOROS } from './semaforo'

describe('SEMAFOROS', () => {
  it('goes green, yellow, red', () => {
    expect(SEMAFOROS).toEqual(['verde', 'amarillo', 'rojo'])
  })
})

describe('leerSemaforo', () => {
  it('keeps only the three known colours', () => {
    expect(leerSemaforo('verde')).toBe('verde')
    expect(leerSemaforo('amarillo')).toBe('amarillo')
    expect(leerSemaforo('rojo')).toBe('rojo')
    expect(leerSemaforo('azul')).toBeNull()
    expect(leerSemaforo(null)).toBeNull()
    expect(leerSemaforo(undefined)).toBeNull()
  })
})

describe('semaforoAlTocar', () => {
  it('sets the touched colour', () => {
    expect(semaforoAlTocar(null, 'rojo')).toBe('rojo')
    expect(semaforoAlTocar('verde', 'amarillo')).toBe('amarillo')
  })

  it('clears it when the chosen colour is touched again', () => {
    expect(semaforoAlTocar('rojo', 'rojo')).toBeNull()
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
