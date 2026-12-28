import { describe, expect, it } from 'vitest'
import { READER_VERSIONS, withReaderVersion } from './readerVersion'

describe('withReaderVersion', () => {
  it('version 1 is the fingerprint as it was, so adding versions re-read nothing', () => {
    expect(withReaderVersion('abc', 'list', 1)).toBe('abc')
    expect(withReaderVersion('abc', 'times', 1)).toBe('abc')
  })

  it('a raised version changes every fingerprint of that reader, once', () => {
    const two = withReaderVersion('abc', 'list', 2)
    expect(two).not.toBe('abc')
    expect(withReaderVersion('abc', 'list', 2)).toBe(two)
    expect(withReaderVersion('abc', 'list', 3)).not.toBe(two)
    // Each reader's own: raising one leaves the others' pages alone.
    expect(withReaderVersion('abc', 'times', 2)).not.toBe(two)
  })

  // Raising a number here reads every page of that reader again on the
  // next night, on every community, and a page read again with nothing
  // changed on it is where wrong cards come from. Change this line in the
  // same commit, and say in it which fix the re-read is for.
  it('the versions as they stand', () => {
    expect(READER_VERSIONS).toEqual({ list: 1, times: 1, hours: 1 })
  })
})
