import { describe, expect, it } from 'vitest'
import type { Usuario } from '@/pages/crm/types'
import { candidatosAAe, conAe, filasDeAes, idsDeAes, idsDeSdrs } from './accountExecutives'

const u = (id: string, over: Partial<Usuario> = {}): Usuario =>
  ({ id, email: `${id}@x`, nombre: id, iniciales: id.slice(0, 2).toUpperCase(), color: '#000', rol: 'SDR', activo: true, phone: null, last_name: null, ...over })
const LORO = u('loro', { rol: 'SUPERADMIN' })
const ANA = u('ana')
const BEA = u('bea')
const CIRO = u('ciro', { activo: false })
const USUARIOS = [LORO, BEA, ANA, CIRO]

describe('filasDeAes (las SDR a las que se les elige AE)', () => {
  it('las SDR activas, por nombre', () => {
    expect(filasDeAes(USUARIOS, []).map(x => x.id)).toEqual(['ana', 'bea'])
  })
  it('también quien ya tiene un AE aunque no sea SDR o esté inactivo, para poder sacárselo', () => {
    const aes = [{ sdr_id: 'loro', ae_id: 'ana' }, { sdr_id: 'ciro', ae_id: 'ana' }]
    expect(filasDeAes(USUARIOS, aes).map(x => x.id)).toEqual(['ana', 'bea', 'ciro', 'loro'])
  })
})

describe('candidatosAAe', () => {
  it('cualquier activo menos ella misma (una SDR puede ser AE de otra), por nombre', () => {
    expect(candidatosAAe(USUARIOS, [], 'ana').map(x => x.id)).toEqual(['bea', 'loro'])
  })
  it('un AE ya elegido que se dio de baja sigue apareciendo, para poder sacarlo', () => {
    expect(candidatosAAe(USUARIOS, [{ sdr_id: 'ana', ae_id: 'ciro' }], 'ana').map(x => x.id)).toEqual(['bea', 'ciro', 'loro'])
  })
})

describe('idsDeAes / idsDeSdrs', () => {
  const aes = [{ sdr_id: 'ana', ae_id: 'bea' }, { sdr_id: 'ana', ae_id: 'loro' }, { sdr_id: 'bea', ae_id: 'loro' }]
  it('los AE de una SDR y las SDR de un AE', () => {
    expect([...idsDeAes(aes, 'ana')]).toEqual(['bea', 'loro'])
    expect([...idsDeSdrs(aes, 'loro')]).toEqual(['ana', 'bea'])
    expect(idsDeSdrs(aes, 'ana').size).toBe(0)
  })
})

describe('conAe (el cambio optimista)', () => {
  const aes = [{ sdr_id: 'ana', ae_id: 'bea' }]
  it('agrega el par sin repetirlo', () => {
    expect(conAe(aes, 'ana', 'loro', true)).toEqual([{ sdr_id: 'ana', ae_id: 'bea' }, { sdr_id: 'ana', ae_id: 'loro' }])
    expect(conAe(aes, 'ana', 'bea', true)).toEqual(aes)
  })
  it('lo saca y deja el resto; no muta la entrada', () => {
    expect(conAe(aes, 'ana', 'bea', false)).toEqual([])
    expect(aes).toHaveLength(1)
  })
})
