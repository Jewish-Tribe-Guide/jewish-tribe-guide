import { describe, expect, it, vi } from 'vitest'
import { KEYCHAIN_SERVICE, liveWriteKey } from './liveWriteKey.mjs'

// Dec 7: the owner keeps the live write key in the Keychain, so a write
// asks them (macOS's Allow) instead of needing the key pasted each time.
describe('liveWriteKey', () => {
  it('takes a key given on the command line, without asking the Keychain', () => {
    const read = vi.fn(() => 'FROM_KEYCHAIN')
    expect(liveWriteKey({ PROD_SUPABASE_SERVICE_ROLE_KEY: 'GIVEN' }, read)).toBe('GIVEN')
    expect(read).not.toHaveBeenCalled()
  })

  it('otherwise reads the Keychain item, which asks the owner', () => {
    const read = vi.fn(() => 'FROM_KEYCHAIN')
    expect(liveWriteKey({}, read)).toBe('FROM_KEYCHAIN')
    expect(read).toHaveBeenCalledWith(KEYCHAIN_SERVICE)
  })

  it('has no key when none is stored or the owner says Deny', () => {
    expect(liveWriteKey({}, () => undefined)).toBeUndefined()
    expect(liveWriteKey({}, () => '')).toBeUndefined()
  })
})
