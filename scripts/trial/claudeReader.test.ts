import { describe, expect, it, vi } from 'vitest'
import { claudeFetch, jsonIn, toClaude, type ClaudeTally } from './claudeReader'

describe('toClaude', () => {
  it('keeps the system message apart and turns each part into Claude’s own block', () => {
    const { system, content } = toClaude([
      { role: 'system', content: 'Read the times.' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'The shul: Beth Zion.' },
          { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
          { type: 'file', file: { file_data: 'data:application/pdf;base64,BBBB' } },
        ],
      },
    ])
    expect(system).toBe('Read the times.')
    expect(content).toEqual([
      { type: 'text', text: 'The shul: Beth Zion.' },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'BBBB' } },
    ])
  })

  it('reads a message given as words alone', () => {
    expect(toClaude([{ role: 'user', content: 'Shacharis 7:45' }]).content).toEqual([{ type: 'text', text: 'Shacharis 7:45' }])
  })
})

describe('jsonIn', () => {
  it('finds the JSON in a fenced or chatty answer', () => {
    expect(jsonIn('```json\n{"times": []}\n```')).toBe('{"times": []}')
    expect(jsonIn('Here it is: {"times": [{"a": 1}]} Done.')).toBe('{"times": [{"a": 1}]}')
    expect(jsonIn('No JSON here')).toBe('null')
  })
})

describe('claudeFetch', () => {
  const tally = (): ClaudeTally => ({ calls: 0, input: 0, output: 0, failed: 0 })

  it('answers a chat request from Claude in the chat API’s shape', async () => {
    const create = vi.fn().mockResolvedValue({ content: [{ type: 'text', text: '{"times": []}' }], usage: { input_tokens: 10, output_tokens: 5 } })
    const t = tally()
    const f = claudeFetch('claude-haiku-5-5', vi.fn(), t, { messages: { create } } as never)
    const res = await f('https://api.openai.com/v1/chat/completions', { method: 'POST', body: JSON.stringify({ model: 'gpt-6-luna', messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'U' }] }) })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ model: 'claude-haiku-5-5', system: 'S', messages: [{ role: 'user', content: [{ type: 'text', text: 'U' }] }] }))
    expect(await res.json()).toEqual({ choices: [{ message: { content: '{"times": []}' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } })
    expect(t).toEqual({ calls: 1, input: 10, output: 5, failed: 0 })
  })

  it('passes every other request on', async () => {
    const next = vi.fn().mockResolvedValue(new Response('page'))
    await claudeFetch('claude-haiku-5-5', next, tally(), { messages: { create: vi.fn() } } as never)('https://bzbi.org/worship/')
    expect(next).toHaveBeenCalledWith('https://bzbi.org/worship/', undefined)
  })

  it('fails the request, as the chat API would, when Claude fails', async () => {
    const t = tally()
    const f = claudeFetch('claude-haiku-5-5', vi.fn(), t, { messages: { create: vi.fn().mockRejectedValue(new Error('no credits')) } } as never)
    const res = await f('https://api.openai.com/v1/chat/completions', { body: JSON.stringify({ messages: [] }) })
    expect(res.ok).toBe(false)
    expect(t.failed).toBe(1)
  })
})
