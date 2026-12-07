import { describe, expect, it } from 'vitest'
import type { CrmClient, CrmLeadRow, CrmStage } from '../types'
import { faltaTareaMia, filterLeads, filtrosVacios, leadsDeCarteras, type LeadFilterContext, type LeadFilterState } from './leadFilters'

const NOW = new Date(2026, 8, 30, 12).getTime()
const etapa = (id: string, over: Partial<CrmStage> = {}): CrmStage => ({
  id, label: id, value: id.toUpperCase(), position: 1, priority_id: null, is_out_of_funnel: false,
  allow_delete: true, allow_reorder: true, allows_tasks: true, allow_rename: true, management_tolerance_hours: 24, management_type: null,
  created_at: '', updated_at: '', deleted_at: null, ...over,
})
const ETAPAS = new Map<string, CrmStage>([
  ['nuevo', etapa('nuevo')],
  ['descartado', etapa('descartado', { value: 'DISCARDED', is_out_of_funnel: true, management_tolerance_hours: null })],
])
const ctx = (over: Partial<LeadFilterContext> = {}): LeadFilterContext =>
  ({ overdueLeadIds: new Set(), leadIdsParaHoy: new Set(), leadIdsConTareas: new Set(), leadIdsConTareasMias: new Set(), etapas: ETAPAS, now: NOW, ...over })
const cliente = (over: Partial<CrmClient> = {}): CrmClient => ({
  id: 'c', first_name: null, last_name: null, company_name: null, email: null, phone: null,
  alternative_phone_1: null, alternative_phone_1_note: null, alternative_phone_2: null, alternative_phone_2_note: null,
  notes: null, created_by: null, created_at: '', updated_at: '', deleted_at: null,
  website: null, idealista_url: null, city: null, neighborhood: null, office_address: null, agents_count: null, current_crm: null, current_crm_id: null, google_maps_url: null, sdr_advice: null, idealista_years: null, idealista_listings: null,
  contact_role: null, contact_notes: null, alternative_phone_1_role: null, alternative_phone_1_notes: null,
  alternative_phone_2_role: null, alternative_phone_2_notes: null,
  alternative_phone_1_email: null, alternative_phone_2_email: null,
  contact_is_decision_maker: null, alternative_phone_1_is_decision_maker: null, alternative_phone_2_is_decision_maker: null,
  import_batch: null, batch_activated_on: null, selection_reason: null, phone_source: null,
  alternative_phone_1_source: null, alternative_phone_2_source: null, google_maps_phone: null, idealista_phone: null,
  ...over,
})
const lead = (id: string, over: Partial<CrmLeadRow> = {}): CrmLeadRow => ({
  id, client_id: 'c', assigned_to: 'yo', funnel_stage_id: 'nuevo', channel_id: null, discard_reason: null, recontact_at: null,
  created_via: 'manual', last_important_event_at: '', last_opened_at: null,
  gestion_reference_at: new Date(2026, 8, 30, 9).toISOString(), gestion_postponed: false, gestion_has_events: true,
  created_by: null, created_at: new Date(2026, 8, 1).toISOString(), updated_at: '', deleted_at: null,
  client: cliente(), ...over,
})
const f = (over: Partial<LeadFilterState>): LeadFilterState => ({ ...filtrosVacios(), ...over })

describe('buscador (Review Focus 1)', () => {
  const sinContacto = lead('a', { client: cliente({ company_name: 'Inmo Sur' }) })
  const conTel = lead('b', { client: cliente({ first_name: 'Ana', phone: '+34 600 111 222' }) })
  const sinCliente = lead('c', { client: null })

  it('encuentra por empresa aunque no tenga teléfono ni email', () => {
    expect(filterLeads([sinContacto, conTel], f({ q: 'inmo' }), ctx()).map(l => l.id)).toEqual(['a'])
  })
  it('una búsqueda de dígitos no iguala al que tiene el teléfono vacío', () => {
    expect(filterLeads([sinContacto, conTel, sinCliente], f({ q: '600 111' }), ctx()).map(l => l.id)).toEqual(['b'])
  })
  it('letras con un número no se leen como teléfono', () => {
    expect(filterLeads([conTel], f({ q: 'inmo 6' }), ctx())).toEqual([])
  })
  it('un lead sin cliente embebido no revienta', () => {
    expect(filterLeads([sinCliente], f({ q: 'algo' }), ctx())).toEqual([])
  })
  it('mayúsculas y espacios de más no importan', () => {
    expect(filterLeads([conTel], f({ q: '  ANA ' }), ctx()).map(l => l.id)).toEqual(['b'])
  })
  it('encuentra por nombre y apellido juntos', () => {
    const l = lead('x', { client: cliente({ first_name: 'Ana', last_name: 'Pérez' }) })
    expect(filterLeads([l], f({ q: 'ana perez' }), ctx()).map(l => l.id)).toEqual(['x'])
  })
  it('las tildes no importan, ni en lo buscado ni en el dato', () => {
    const l = lead('x', { client: cliente({ company_name: 'Inmobiliaria Barceló' }) })
    expect(filterLeads([l], f({ q: 'barcelo' }), ctx()).map(l => l.id)).toEqual(['x'])
    expect(filterLeads([lead('y', { client: cliente({ city: 'Malaga' }) })], f({ q: 'málaga' }), ctx()).map(l => l.id)).toEqual(['y'])
  })
  it('los espacios no importan, ni en lo buscado ni en el dato', () => {
    const l = lead('x', { client: cliente({ company_name: 'Inmo Sur', email: 'info@inmosur.es' }) })
    expect(filterLeads([l], f({ q: 'inmosur' }), ctx())).toHaveLength(1)
    expect(filterLeads([l], f({ q: 'info @ inmosur .es' }), ctx())).toHaveLength(1)
  })
  it('no junta dos datos distintos al sacar los espacios', () => {
    const l = lead('x', { client: cliente({ city: 'Sevilla', neighborhood: 'Triana' }) })
    expect(filterLeads([l], f({ q: 'sevillatriana' }), ctx())).toHaveLength(0)
  })
  it('encuentra por un contacto alternativo: nombre, email y teléfono', () => {
    const l = lead('x', { client: cliente({
      alternative_phone_2_note: 'Jorge Ruiz', alternative_phone_1_email: 'jorge@agencia.es', alternative_phone_2: '611 22 33 44',
    }) })
    expect(filterLeads([l], f({ q: 'jorge ruiz' }), ctx())).toHaveLength(1)
    expect(filterLeads([l], f({ q: 'agencia.es' }), ctx())).toHaveLength(1)
    expect(filterLeads([l], f({ q: '+34 611223344' }), ctx())).toHaveLength(0)
    expect(filterLeads([l], f({ q: '611223344' }), ctx())).toHaveLength(1)
  })
  it('encuentra por los teléfonos de Google Maps y de Idealista', () => {
    const l = lead('x', { client: cliente({ google_maps_phone: '93 111 22 33', idealista_phone: '+34 900 000 999' }) })
    expect(filterLeads([l], f({ q: '931112233' }), ctx())).toHaveLength(1)
    expect(filterLeads([l], f({ q: '900 000 999' }), ctx())).toHaveLength(1)
  })
  it('encuentra por los demás datos de la inmobiliaria', () => {
    const l = lead('x', { client: cliente({
      city: 'Sevilla', neighborhood: 'Triana', office_address: 'Calle Betis 12', website: 'www.casas.es',
      idealista_url: 'https://www.idealista.com/pro/casas-triana/', import_batch: 'BCN-S01', current_crm: 'Inmovilla',
      contact_role: 'Gerente', notes: 'llamar por la tarde', sdr_advice: 'Tienen 3 oficinas',
    }) })
    for (const q of ['sevilla', 'triana', 'betis', 'casas.es', 'casas-triana', 'bcn-s01', 'inmovilla', 'gerente', 'por la tarde', 'oficinas']) {
      expect(filterLeads([l], f({ q }), ctx()), q).toHaveLength(1)
    }
  })
})

describe('descartados', () => {
  const vivo = lead('v')
  const descartado = lead('d', { funnel_stage_id: 'descartado', client: cliente({ company_name: 'Muerta' }) })
  it('se esconden por defecto', () => {
    expect(filterLeads([vivo, descartado], f({}), ctx()).map(l => l.id)).toEqual(['v'])
  })
  it('Descartado junto a otra etapa muestra las dos', () => {
    const elegidas = new Set(['descartado', vivo.funnel_stage_id!])
    expect(filterLeads([vivo, descartado], f({ stageFilter: elegidas }), ctx())).toHaveLength(2)
  })
  it('la búsqueda los encuentra igual', () => {
    expect(filterLeads([vivo, descartado], f({ q: 'muerta' }), ctx()).map(l => l.id)).toEqual(['d'])
  })
  it('elegir la etapa Descartado en el filtro de etapa los muestra', () => {
    expect(filterLeads([vivo, descartado], f({ stageFilter: new Set(['descartado']) }), ctx()).map(l => l.id)).toEqual(['d'])
  })
})

describe('buscar contacto', () => {
  // Una etapa común (16/11/2026): se ve por defecto, para todos. Que no entre en el atajo «Por
  // contactar» lo cubre `etapasDePrimerContacto` (sin gestión).
  it('se ve por defecto', () => {
    const etapas = new Map<string, CrmStage>([...ETAPAS, ['buscar', etapa('buscar', { value: 'FIND_CONTACT' })]])
    const buscar = lead('b', { funnel_stage_id: 'buscar' })
    expect(filterLeads([lead('v'), buscar], f({}), ctx({ etapas })).map(l => l.id)).toEqual(['v', 'b'])
  })
})

describe('para recontactar', () => {
  const vivo = lead('v')
  const vencido = lead('r', { funnel_stage_id: 'descartado', recontact_at: '2026-09-30' })
  const porVenir = lead('p', { funnel_stage_id: 'descartado', recontact_at: '2026-10-01' })
  const sinFecha = lead('s', { funnel_stage_id: 'descartado' })
  it('apagado no cambia nada: los descartados siguen escondidos', () => {
    expect(filterLeads([vivo, vencido, porVenir, sinFecha], f({}), ctx()).map(l => l.id)).toEqual(['v'])
  })
  it('prendido muestra solo los descartados con la fecha cumplida (hoy incluido)', () => {
    expect(filterLeads([vivo, vencido, porVenir, sinFecha], f({ paraRecontactar: true }), ctx()).map(l => l.id)).toEqual(['r'])
  })
  it('skip lo apaga (para el contador)', () => {
    expect(filterLeads([vivo, vencido], f({ paraRecontactar: true }), ctx(), ['recontactar']).map(l => l.id)).toEqual(['v'])
  })
})

describe('etapa y tareas', () => {
  const sinEtapa = lead('s', { funnel_stage_id: null })
  const verde = lead('v')
  it('filtrar por etapa deja afuera al que no tiene etapa (Review Focus 2)', () => {
    expect(filterLeads([sinEtapa, verde], f({ stageFilter: new Set(['nuevo']) }), ctx()).map(l => l.id)).toEqual(['v'])
    expect(filterLeads([sinEtapa, verde], f({}), ctx())).toHaveLength(2)
  })
  it('tareas vencidas: solo los del conjunto', () => {
    expect(filterLeads([verde, sinEtapa], f({ overdueOnly: true }), ctx({ overdueLeadIds: new Set(['s']) })).map(l => l.id)).toEqual(['s'])
  })
  it('skip apaga una dimensión (para los contadores)', () => {
    expect(filterLeads([verde], f({ overdueOnly: true }), ctx(), ['overdue'])).toHaveLength(1)
  })
  it('con tareas: solo los que tienen alguna pendiente', () => {
    expect(filterLeads([verde, sinEtapa], f({ conTareas: true }), ctx({ leadIdsConTareas: new Set(['v']) })).map(l => l.id)).toEqual(['v'])
    expect(filterLeads([verde, sinEtapa], f({ conTareas: true }), ctx(), ['tareas'])).toHaveLength(2)
  })
  it('con tareas no levanta el descarte', () => {
    const descartado = lead('d', { funnel_stage_id: 'descartado' })
    expect(filterLeads([descartado], f({ conTareas: true }), ctx({ leadIdsConTareas: new Set(['d']) }))).toEqual([])
  })
  it('sin tareas: solo los que no tienen ninguna pendiente', () => {
    expect(filterLeads([verde, sinEtapa], f({ sinTareas: true }), ctx({ leadIdsConTareas: new Set(['v']) })).map(l => l.id)).toEqual(['s'])
    expect(filterLeads([verde, sinEtapa], f({ sinTareas: true }), ctx({ leadIdsConTareas: new Set(['v']) }), ['tareas'])).toHaveLength(2)
  })
  it('sin tareas tampoco levanta el descarte', () => {
    const descartado = lead('d', { funnel_stage_id: 'descartado' })
    expect(filterLeads([descartado], f({ sinTareas: true }), ctx())).toEqual([])
  })
})

describe('pendiente agendar tarea', () => {
  const etapas = new Map<string, CrmStage>([
    ...ETAPAS,
    ['seguimiento', etapa('seguimiento', { management_type: 'por_tarea' })],
    ['primer', etapa('primer', { management_type: 'sin_contactar' })],
  ])
  const sinTarea = lead('s', { funnel_stage_id: 'seguimiento' })
  const conTarea = lead('c', { funnel_stage_id: 'seguimiento' })
  const primerContacto = lead('p', { funnel_stage_id: 'primer' })
  const todos = [sinTarea, conTarea, primerContacto, lead('n')]
  // `s` tiene tareas, pero de otro: para la obligación cuentan solo las mías (4/11/2026).
  const c = ctx({ etapas, leadIdsConTareas: new Set(['c', 's']), leadIdsConTareasMias: new Set(['c']) })

  it('deja solo los de seguimiento sin tarea pendiente mía', () => {
    expect(filterLeads(todos, f({ pendienteAgendar: true }), c).map(l => l.id)).toEqual(['s'])
  })
  it('una tarea de otro no lo saca: la obligación es de cada uno', () => {
    const soloDeOtro = ctx({ etapas, leadIdsConTareas: new Set(['c']), leadIdsConTareasMias: new Set() })
    expect(filterLeads(todos, f({ pendienteAgendar: true }), soloDeOtro).map(l => l.id)).toEqual(['s', 'c'])
  })
  it('apagado no cambia nada', () => {
    expect(filterLeads(todos, f({}), c)).toHaveLength(4)
  })
  it('skip lo apaga (para el contador)', () => {
    expect(filterLeads(todos, f({ pendienteAgendar: true }), c, ['agendar'])).toHaveLength(4)
  })
  describe('faltaTareaMia (la pregunta al irse del lead)', () => {
    const tarea = (over: Partial<{ assigned_to: string; completed: boolean; deleted_at: string | null }> = {}) =>
      ({ assigned_to: 'yo', completed: false, deleted_at: null, ...over })
    it('en seguimiento sin tareas, falta', () => {
      expect(faltaTareaMia(sinTarea, etapas, [], 'yo')).toBe(true)
    })
    it('con una pendiente mía, no falta', () => {
      expect(faltaTareaMia(sinTarea, etapas, [tarea()], 'yo')).toBe(false)
    })
    it('una de otro, una completada o una borrada no cuentan', () => {
      const ajenas = [tarea({ assigned_to: 'otro' }), tarea({ completed: true }), tarea({ deleted_at: '2026-11-01' })]
      expect(faltaTareaMia(sinTarea, etapas, ajenas, 'yo')).toBe(true)
    })
    it('fuera de seguimiento no pide nada', () => {
      expect(faltaTareaMia(primerContacto, etapas, [], 'yo')).toBe(false)
    })
    it('sin saber quién mira, no pide nada', () => {
      expect(faltaTareaMia(sinTarea, etapas, [], null)).toBe(false)
    })
  })
  it('no cuenta a los de una etapa donde no se agendan tareas', () => {
    const sinTareas = new Map(etapas).set('seguimiento', etapa('seguimiento', { management_type: 'por_tarea', allows_tasks: false }))
    expect(filterLeads(todos, f({ pendienteAgendar: true }), { ...c, etapas: sinTareas })).toEqual([])
  })
})

describe('tareas para hoy y vencidas', () => {
  const conHoy = lead('h')
  const sinNada = lead('n')
  const descartado = lead('d', { funnel_stage_id: 'descartado' })
  const c = ctx({ leadIdsParaHoy: new Set(['h', 'd']) })

  it('deja solo los que tienen una tarea para hoy o vencida', () => {
    expect(filterLeads([conHoy, sinNada], f({ paraHoy: true }), c).map(l => l.id)).toEqual(['h'])
  })
  it('no levanta el descarte', () => {
    expect(filterLeads([descartado], f({ paraHoy: true, stageFilter: new Set(['descartado']) }), c)).toEqual([])
  })
  it('skip lo apaga (para el contador)', () => {
    expect(filterLeads([conHoy, sinNada], f({ paraHoy: true }), c, ['hoy'])).toHaveLength(2)
  })
})

describe('leadsDeCarteras', () => {
  it('se queda con los de las carteras elegidas', () => {
    expect(leadsDeCarteras([lead('a'), lead('b', { assigned_to: 'otro' })], ['otro']).map(l => l.id)).toEqual(['b'])
  })
  it('suma los que dice `ademas` (los del Account Executive), sin repetir', () => {
    const leads = [lead('a'), lead('b', { assigned_to: 'otro' }), lead('c', { assigned_to: 'sdr' })]
    expect(leadsDeCarteras(leads, ['otro'], l => l.assigned_to === 'sdr' || l.id === 'b').map(l => l.id)).toEqual(['b', 'c'])
  })
})

describe('objetivo (los números de «Objetivos semanales»)', () => {
  const leads = [lead('a'), lead('b'), lead('d', { funnel_stage_id: 'descartado' })]

  it('deja solo los leads del objetivo, descartados incluidos', () => {
    const r = filterLeads(leads, f({ objetivo: 'contestadas' }), ctx({ leadsDelObjetivo: new Set(['a', 'd']) }))
    expect(r.map(l => l.id)).toEqual(['a', 'd'])
  })

  it('mientras no llegaron los datos no pasa ninguno', () => {
    expect(filterLeads(leads, f({ objetivo: 'demos' }), ctx())).toEqual([])
  })
})
