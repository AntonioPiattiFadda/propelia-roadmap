import { describe, expect, it } from 'vitest'
import type { CrmStage, Usuario } from '../types'
import {
  carterasConEscritura, carterasVisibles, comoValido, enOnboarding, esAccountExecutive, esLeadDeAe, esSuperadmin, etapaVisibleParaAe,
  nivelSobre, nombreDe, puedeEditarLead, puedeEscribir, quienesVenLaCartera, puedeLeer, puedeMarcarImportante, puedeVerComo,
  sdrsQueCubro, type Acceso, type DatosDeAe,
} from './permisos'

const u = (id: string, over: Partial<Usuario> = {}): Usuario =>
  ({ id, email: `${id}@x`, nombre: id, iniciales: id.slice(0, 2).toUpperCase(), color: '#000', rol: 'SDR', activo: true, phone: null, last_name: null, ...over })
const ADMIN = u('admin', { rol: 'SUPERADMIN' })
const SDR = u('sdr')
const ANA = u('ana')
const BETO = u('beto', { activo: false })
const USUARIOS = [ADMIN, SDR, ANA, BETO]

describe('nivelSobre (espejo de crm_puede)', () => {
  it('la propia cartera es write', () => expect(nivelSobre(SDR, 'sdr', [])).toBe('write'))
  it('un SUPERADMIN escribe en todas', () => expect(nivelSobre(ADMIN, 'ana', [])).toBe('write'))
  it('sin fila no hay nada', () => expect(nivelSobre(SDR, 'ana', [])).toBeNull())
  it('read y write según la fila', () => {
    const read: Acceso[] = [{ viewer_id: 'sdr', subject_id: 'ana', access: 'read' }]
    expect(puedeLeer(SDR, 'ana', read)).toBe(true)
    expect(puedeEscribir(SDR, 'ana', read)).toBe(false)
    expect(puedeEscribir(SDR, 'ana', [{ viewer_id: 'sdr', subject_id: 'ana', access: 'write' }])).toBe(true)
  })
  it('una fila de OTRO viewer no me da nada', () =>
    expect(nivelSobre(SDR, 'ana', [{ viewer_id: 'admin', subject_id: 'ana', access: 'write' }])).toBeNull())
  it('un inactivo no puede nada, ni lo suyo', () => {
    expect(nivelSobre(u('sdr', { activo: false }), 'sdr', [])).toBeNull()
    expect(esSuperadmin(u('x', { rol: 'SUPERADMIN', activo: false }))).toBe(false)
  })
  it('sin yo (cargando) no hay nada', () => expect(puedeLeer(null, 'ana', [])).toBe(false))
})

describe('carterasVisibles (Review Focus 3)', () => {
  it('un SDR sin accesos ve solo la suya', () =>
    expect(carterasVisibles(SDR, USUARIOS, []).map(x => x.id)).toEqual(['sdr']))
  it('yo primero y el resto por nombre', () => {
    const acc: Acceso[] = [{ viewer_id: 'sdr', subject_id: 'ana', access: 'read' }, { viewer_id: 'sdr', subject_id: 'admin', access: 'read' }]
    expect(carterasVisibles(SDR, USUARIOS, acc).map(x => x.id)).toEqual(['sdr', 'admin', 'ana'])
  })
  it('un SUPERADMIN ve todas, también la de un inactivo (sus leads siguen ahí)', () =>
    expect(carterasVisibles(ADMIN, USUARIOS, []).map(x => x.id)).toEqual(['admin', 'ana', 'beto', 'sdr']))
  it('inactivo: ninguna', () => expect(carterasVisibles(u('sdr', { activo: false }), USUARIOS, [])).toEqual([]))
})

describe('carterasConEscritura', () => {
  it('un SDR sin accesos solo puede cargar en la suya', () =>
    expect(carterasConEscritura(SDR, USUARIOS, []).map(x => x.id)).toEqual(['sdr']))
  it('read no alcanza; y a un inactivo no se le asigna nada', () => {
    expect(carterasConEscritura(SDR, USUARIOS, [{ viewer_id: 'sdr', subject_id: 'ana', access: 'read' }]).map(x => x.id)).toEqual(['sdr'])
    expect(carterasConEscritura(ADMIN, USUARIOS, []).map(x => x.id)).toEqual(['admin', 'ana', 'sdr'])
  })
})

describe('comoValido («Ver como»)', () => {
  it('un SUPERADMIN mira como cualquier activo', () => {
    expect(comoValido(ADMIN, 'ana', USUARIOS, [])?.id).toBe('ana')
    expect(comoValido(ADMIN, 'sdr', USUARIOS, [])?.id).toBe('sdr')
  })
  it('uno mismo no: es el CRM de siempre', () => expect(comoValido(ADMIN, 'admin', USUARIOS, [])).toBeNull())
  it('sin parámetro o con un id que no existe, nada', () => {
    expect(comoValido(ADMIN, null, USUARIOS, [])).toBeNull()
    expect(comoValido(ADMIN, '', USUARIOS, [])).toBeNull()
    expect(comoValido(ADMIN, 'nadie', USUARIOS, [])).toBeNull()
  })
  it('un inactivo no: no tiene día de trabajo que mirar', () => expect(comoValido(ADMIN, 'beto', USUARIOS, [])).toBeNull())
  it('un SDR solo como alguien cuya cartera ve (read alcanza)', () => {
    expect(comoValido(SDR, 'ana', USUARIOS, [])).toBeNull()
    expect(comoValido(SDR, 'ana', USUARIOS, [{ viewer_id: 'sdr', subject_id: 'ana', access: 'read' }])?.id).toBe('ana')
  })
  it('sin yo (cargando), nada', () => expect(comoValido(null, 'ana', USUARIOS, [])).toBeNull())
})

describe('puedeVerComo', () => {
  it('un SUPERADMIN: todos los activos menos él, por nombre', () =>
    expect(puedeVerComo(ADMIN, USUARIOS, []).map(x => x.id)).toEqual(['ana', 'sdr']))
  it('un SDR sin accesos: nadie', () => expect(puedeVerComo(SDR, USUARIOS, [])).toEqual([]))
  it('un SDR: los que ve y están activos', () => {
    const acc: Acceso[] = [
      { viewer_id: 'sdr', subject_id: 'ana', access: 'write' }, { viewer_id: 'sdr', subject_id: 'beto', access: 'read' },
    ]
    expect(puedeVerComo(SDR, USUARIOS, acc).map(x => x.id)).toEqual(['ana'])
  })
})

describe('puedeMarcarImportante (espejo de crm_leads_importante_solo_superadmin)', () => {
  it('solo un SUPERADMIN activo, aunque el SDR escriba en esa cartera', () => {
    expect(puedeMarcarImportante(ADMIN)).toBe(true)
    expect(puedeMarcarImportante(SDR)).toBe(false)
    expect(puedeMarcarImportante(u('x', { rol: 'SUPERADMIN', activo: false }))).toBe(false)
    expect(puedeMarcarImportante(null)).toBe(false)
  })
})

describe('nombreDe', () => {
  it('nombre o el hueco', () => {
    expect(nombreDe(USUARIOS, 'ana')).toBe('ana')
    expect(nombreDe(USUARIOS, 'nadie')).toBe('Sin responsable')
    expect(nombreDe(USUARIOS, null)).toBe('Sin responsable')
  })
})

describe('quienesVenLaCartera (a quién se le puede pasar una tarea)', () => {
  const CARLA = u('carla')
  const TODOS = [...USUARIOS, CARLA]
  it('el dueño, los SUPERADMIN y quien tiene fila sobre esa cartera; activos y por nombre', () => {
    const acc: Acceso[] = [
      { viewer_id: 'sdr', subject_id: 'ana', access: 'read' }, { viewer_id: 'carla', subject_id: 'sdr', access: 'write' },
    ]
    expect(quienesVenLaCartera('ana', TODOS, acc).map(x => x.id)).toEqual(['admin', 'ana', 'sdr'])
  })
  it('un inactivo no, aunque sea el dueño', () => {
    expect(quienesVenLaCartera('beto', TODOS, []).map(x => x.id)).toEqual(['admin'])
  })
  it('el dueño actual de la tarea se queda en la lista aunque ya no califique, para que se vea elegido', () => {
    expect(quienesVenLaCartera('ana', TODOS, [], 'beto').map(x => x.id)).toEqual(['admin', 'ana', 'beto'])
  })
})

describe('puedeEditarLead (un lead en onboarding se edita igual en el CRM)', () => {
  it('ONBOARDING se edita con permiso de escritura sobre la cartera', () => {
    const lead = { assigned_to: 'sdr', lead_type: 'ONBOARDING' }
    expect(enOnboarding(lead)).toBe(true)
    expect(puedeEditarLead(ADMIN, lead, [])).toBe(true)
    expect(puedeEditarLead(SDR, lead, [])).toBe(true)
    expect(puedeEditarLead(SDR, { assigned_to: 'ana', lead_type: 'ONBOARDING' }, [])).toBe(false)
  })
  it('LEAD, CLIENT o sin lead_type (un optimista) siguen la regla de la cartera', () => {
    expect(puedeEditarLead(ADMIN, { assigned_to: 'ana', lead_type: 'LEAD' }, [])).toBe(true)
    expect(puedeEditarLead(ADMIN, { assigned_to: 'ana', lead_type: 'CLIENT' }, [])).toBe(true)
    expect(puedeEditarLead(SDR, { assigned_to: 'sdr' }, [])).toBe(true)
    expect(puedeEditarLead(SDR, { assigned_to: 'ana' }, [])).toBe(false)
  })
})

/* El Account Executive (4/12/2026): espejo de crm_ae_puede() de la base. El AE de una SDR ve y
   edita sus leads mientras estén en una etapa viva con `visible_para_ae`. */
describe('Account Executive (espejo de crm_ae_puede)', () => {
  const etapa = (id: string, over: Partial<CrmStage> = {}) =>
    ({ id, label: id, value: 'CUSTOM', position: 1, deleted_at: null, visible_para_ae: false, ...over }) as CrmStage
  const ETAPAS = new Map<string, CrmStage>([
    ['nueva', etapa('nueva')],
    ['demo', etapa('demo', { visible_para_ae: true })],
    ['borrada', etapa('borrada', { visible_para_ae: true, deleted_at: '2026-12-01T00:00:00Z' })],
    ['vieja', etapa('vieja', { visible_para_ae: undefined })],
  ])
  // ANA es AE de SDR; SDR, a su vez, es AE de BETO (una persona puede ser las dos cosas).
  const AES = [{ sdr_id: 'sdr', ae_id: 'ana' }, { sdr_id: 'beto', ae_id: 'sdr' }]
  const AE: DatosDeAe = { aes: AES, etapas: ETAPAS }

  it('sdrsQueCubro: las SDR de las que soy AE; un inactivo o sin yo, ninguna', () => {
    expect([...sdrsQueCubro(ANA, AES)]).toEqual(['sdr'])
    expect([...sdrsQueCubro(SDR, AES)]).toEqual(['beto'])
    expect(sdrsQueCubro(ADMIN, AES).size).toBe(0)
    expect(sdrsQueCubro(u('ana', { activo: false }), AES).size).toBe(0)
    expect(sdrsQueCubro(null, AES).size).toBe(0)
  })
  it('esAccountExecutive: si cubre a alguien', () => {
    expect(esAccountExecutive(ANA, AES)).toBe(true)
    expect(esAccountExecutive(ADMIN, AES)).toBe(false)
  })
  it('etapaVisibleParaAe: marcada y viva; sin la columna (undefined) o borrada, no', () => {
    expect(etapaVisibleParaAe(ETAPAS.get('demo'))).toBe(true)
    expect(etapaVisibleParaAe(ETAPAS.get('nueva'))).toBe(false)
    expect(etapaVisibleParaAe(ETAPAS.get('borrada'))).toBe(false)
    expect(etapaVisibleParaAe(ETAPAS.get('vieja'))).toBe(false)
    expect(etapaVisibleParaAe(undefined)).toBe(false)
  })
  it('esLeadDeAe: el lead de una SDR que cubro, en una etapa del AE', () => {
    expect(esLeadDeAe(ANA, { assigned_to: 'sdr', funnel_stage_id: 'demo' }, AE)).toBe(true)
  })
  it('esLeadDeAe: en una etapa anterior, sin etapa o en una borrada, no', () => {
    expect(esLeadDeAe(ANA, { assigned_to: 'sdr', funnel_stage_id: 'nueva' }, AE)).toBe(false)
    expect(esLeadDeAe(ANA, { assigned_to: 'sdr', funnel_stage_id: null }, AE)).toBe(false)
    expect(esLeadDeAe(ANA, { assigned_to: 'sdr', funnel_stage_id: 'borrada' }, AE)).toBe(false)
  })
  it('esLeadDeAe: de una SDR que no cubro, o un lead mío, no (lo mío ya es mío)', () => {
    expect(esLeadDeAe(ANA, { assigned_to: 'beto', funnel_stage_id: 'demo' }, AE)).toBe(false)
    expect(esLeadDeAe(ANA, { assigned_to: 'ana', funnel_stage_id: 'demo' }, AE)).toBe(false)
    expect(esLeadDeAe(u('ana', { activo: false }), { assigned_to: 'sdr', funnel_stage_id: 'demo' }, AE)).toBe(false)
  })
  it('puedeEditarLead: el AE edita el lead de su SDR en una etapa del AE, y nada más', () => {
    expect(puedeEditarLead(ANA, { assigned_to: 'sdr', funnel_stage_id: 'demo' }, [], AE)).toBe(true)
    expect(puedeEditarLead(ANA, { assigned_to: 'sdr', funnel_stage_id: 'nueva' }, [], AE)).toBe(false)
    // Sin los datos del AE (quien no los pasa), la regla de siempre.
    expect(puedeEditarLead(ANA, { assigned_to: 'sdr', funnel_stage_id: 'demo' }, [])).toBe(false)
    // La SDR sigue editando lo suyo.
    expect(puedeEditarLead(SDR, { assigned_to: 'sdr', funnel_stage_id: 'demo' }, [], AE)).toBe(true)
  })
  it('ser AE no abre la cartera entera: ni en carterasVisibles ni para «Ver como»', () => {
    expect(carterasVisibles(ANA, USUARIOS, []).map(x => x.id)).toEqual(['ana'])
    expect(puedeVerComo(ANA, USUARIOS, [])).toEqual([])
  })
})
