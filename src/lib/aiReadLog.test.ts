import { describe, expect, it, vi } from 'vitest'
import { aiReadRows, aiReadsDuring, aiReadsFor, noteAiRead, type AiRead } from './aiReadLog'

// Nov 29: the nightly jobs cap their AI reads, and nobody knew what a read
// costs. Each read a run makes is kept with its tokens (ai_read, migration
// 121), so a cap can be set from numbers.

const read = (over: Partial<AiRead> = {}) => ({ reader: 'menu' as const, model: 'm', ms: 1200, ok: true, usage: { prompt_tokens: 3000, completion_tokens: 400, prompt_tokens_details: { cached_tokens: 1000 } }, ...over })

describe('the AI reads a run makes', () => {
  it('keeps each read made inside the run, and none outside one', async () => {
    noteAiRead(read())
    const save = vi.fn(async (_reads: AiRead[]) => {})
    await aiReadsDuring(async () => {
      noteAiRead(read({ url: 'https://a.example/menu' }))
      await Promise.resolve()
      noteAiRead(read({ reader: 'schedule' }))
    }, save)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0].map((r: AiRead) => r.reader)).toEqual(['menu', 'schedule'])
  })

  it('gives a read without its page the page being read, each its own side by side', async () => {
    const save = vi.fn(async (_reads: AiRead[]) => {})
    await aiReadsDuring(
      () =>
        Promise.all([
          aiReadsFor('https://shul.example/times', async () => {
            await new Promise((r) => setTimeout(r, 5))
            noteAiRead(read({ reader: 'schedule' }))
          }),
          aiReadsFor('https://mikvah.example/hours', async () => noteAiRead(read({ reader: 'schedule' }))),
          aiReadsFor('https://grill.example', async () => noteAiRead(read({ url: 'https://grill.example/menu.pdf' }))),
        ]),
      save,
    )
    expect(save.mock.calls[0][0].map((r) => r.url).sort()).toEqual(['https://grill.example/menu.pdf', 'https://mikvah.example/hours', 'https://shul.example/times'])
  })

  it('keeps the reads of a run that threw, and the error goes on', async () => {
    const save = vi.fn(async () => {})
    await expect(aiReadsDuring(async () => (noteAiRead(read()), Promise.reject(new Error('boom'))), save)).rejects.toThrow('boom')
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('saves nothing when the run made no reads, and a failed save never fails the run', async () => {
    const save = vi.fn(async () => {})
    await aiReadsDuring(async () => 1, save)
    expect(save).not.toHaveBeenCalled()
    const broken = vi.fn(async () => Promise.reject(new Error('no table')))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(aiReadsDuring(async () => (noteAiRead(read()), 7), broken)).resolves.toBe(7)
    err.mockRestore()
  })

  it('stores the tokens the model reported, with its run', () => {
    expect(aiReadRows([{ ...read(), url: 'https://a.example' }], { id: 'run-1', job: 'watches', community: 'philly' })).toEqual([
      { run_id: 'run-1', job: 'watches', community_id: 'philly', url: 'https://a.example', reader: 'menu', model: 'm', ms: 1200, ok: true, input_tokens: 3000, cached_tokens: 1000, output_tokens: 400 },
    ])
    expect(aiReadRows([{ ...read({ ok: false, usage: undefined }), url: null }], { id: null, job: 'read-menus' })[0]).toMatchObject({ community_id: null, ok: false, input_tokens: null, output_tokens: null })
  })
})
