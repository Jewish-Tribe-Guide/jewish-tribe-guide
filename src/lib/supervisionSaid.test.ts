import { describe, it, expect } from 'vitest'
import { supervisionSaid } from './supervisionSaid'

// Made-up pages, worded the ways a kosher place says who certifies it.
describe('who certifies a place, as its site says', () => {
  it('reads the agency from the sentence that says it', () => {
    expect(supervisionSaid('Welcome to our grill.\nWe are under the strict supervision of the Springfield Kosher Commission. Open Sunday to Friday.')).toEqual({ agency: 'Springfield Kosher Commission', quote: 'We are under the strict supervision of the Springfield Kosher Commission.' })
    expect(supervisionSaid('Certified kosher by the Vaad HaKashrus of Springfield, glatt meat only.')?.agency).toBe('Vaad HaKashrus of Springfield')
    expect(supervisionSaid('Kosher certification: SKC (Springfield Kosher Council)')?.agency).toBe('SKC')
    expect(supervisionSaid('All food is prepared under the hashgacha of the Springfield Vaad.')?.agency).toBe('Springfield Vaad')
  })

  it('reads the agency when it comes before the word', () => {
    expect(supervisionSaid('The Olive Tree is proudly kosher under Springfield Kosher supervision.')).toEqual({ agency: 'Springfield Kosher', quote: 'The Olive Tree is proudly kosher under Springfield Kosher supervision.' })
    expect(supervisionSaid('We are under the Vaad of Springfield certification.')?.agency).toBe('Vaad of Springfield')
    expect(supervisionSaid('All meat is prepared under strict supervision.')).toBeNull()
    expect(supervisionSaid('Under Rabbinical supervision at all times.')).toBeNull()
    expect(supervisionSaid('Always under Rabbinical supervision.')).toBeNull()
    expect(supervisionSaid('Our kitchen is under Orthodox supervision.')).toBeNull()
  })

  it('says nothing where the site names no one', () => {
    expect(supervisionSaid('Kosher style deli. Our certification is on display by the register.')).toBeNull()
    expect(supervisionSaid('We serve burgers, fries and shakes.')).toBeNull()
    expect(supervisionSaid('Strictly kosher under the supervision of our own mashgiach.')).toBeNull()
  })
})
