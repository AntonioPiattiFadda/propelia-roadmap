import { describe, expect, it } from 'vitest'
import { diasEntre, ultimaDemoPorLead } from './diasDesdeLaDemo'

const ahora = new Date('2026-12-03T12:00:00')

describe('ultimaDemoPorLead', () => {
  it('keeps the latest demo that already happened per lead', () => {
    const m = ultimaDemoPorLead([
      { lead_id: 'a', starts_at: '2026-11-20T10:00:00', status: 'completed' },
      { lead_id: 'a', starts_at: '2026-11-28T10:00:00', status: 'scheduled' },
      { lead_id: 'b', starts_at: '2026-11-25T10:00:00', status: 'scheduled' },
    ], ahora)
    expect(m.get('a')).toBe('2026-11-28T10:00:00')
    expect(m.get('b')).toBe('2026-11-25T10:00:00')
  })

  it('ignores cancelled demos, future demos and meetings without a lead', () => {
    const m = ultimaDemoPorLead([
      { lead_id: 'a', starts_at: '2026-11-30T10:00:00', status: 'cancelled' },
      { lead_id: 'a', starts_at: '2026-12-10T10:00:00', status: 'scheduled' },
      { lead_id: null, starts_at: '2026-11-30T10:00:00', status: 'completed' },
    ], ahora)
    expect(m.size).toBe(0)
  })
})

describe('diasEntre', () => {
  it('counts calendar days, not 24h blocks', () => {
    expect(diasEntre('2026-12-02T23:30:00', ahora)).toBe(1)
    expect(diasEntre('2026-12-03T09:00:00', ahora)).toBe(0)
    expect(diasEntre('2026-11-03T09:00:00', ahora)).toBe(30)
  })
})
