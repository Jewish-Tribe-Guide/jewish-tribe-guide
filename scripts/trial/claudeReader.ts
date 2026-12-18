// Claude as the reader, for a watch trial only (step 3 of the watches
// plan, Dec 18). The site's readers ask OpenAI's chat API; this answers
// those same requests from Claude instead, so a trial runs today's reader
// (its prompts, its tidying, everything after the answer) with only the
// model swapped. Nothing in src/ changes: read.mts puts claudeFetch in
// front of fetch for the run.

import Anthropic from '@anthropic-ai/sdk'

type ChatPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } } | { type: 'file'; file: { file_data: string } }
type ChatMessage = { role: string; content: string | ChatPart[] }
type ClaudeBlock = Anthropic.TextBlockParam | Anthropic.ImageBlockParam | Anthropic.DocumentBlockParam

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const

function dataUrl(url: string): { mime: string; data: string } {
  const m = url.match(/^data:([^;,]+);base64,([\s\S]*)$/)
  if (!m) throw new Error(`Claude reader: not a data URL (${url.slice(0, 40)})`)
  return { mime: m[1], data: m[2] }
}

/** A chat request's messages as Claude's: the system message apart, and
 *  each picture or PDF as Claude's own block. */
export function toClaude(messages: ChatMessage[]): { system: string; content: ClaudeBlock[] } {
  const system = messages.filter((m) => m.role === 'system').map((m) => String(m.content)).join('\n\n')
  const content = messages
    .filter((m) => m.role === 'user')
    .flatMap((m): ClaudeBlock[] =>
      typeof m.content === 'string'
        ? [{ type: 'text', text: m.content }]
        : m.content.map((p): ClaudeBlock => {
            if (p.type === 'text') return { type: 'text', text: p.text }
            if (p.type === 'image_url') {
              const { mime, data } = dataUrl(p.image_url.url)
              const media = IMAGE_TYPES.find((t) => t === mime)
              if (!media) throw new Error(`Claude reader: picture type ${mime}`)
              return { type: 'image', source: { type: 'base64', media_type: media, data } }
            }
            return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: dataUrl(p.file.file_data).data } }
          }),
    )
  return { system, content }
}

/** The JSON in Claude's answer. The prompts ask for JSON only, but an
 *  answer can come fenced or with a word before it. */
export function jsonIn(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = fenced ? fenced[1] : text
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  return start >= 0 && end > start ? body.slice(start, end + 1) : 'null'
}

export type ClaudeTally = { calls: number; input: number; output: number; failed: number }

/** A fetch that answers OpenAI chat requests from Claude, and passes every
 *  other request to `next`. */
export function claudeFetch(model: string, next: typeof fetch, tally: ClaudeTally, client = new Anthropic({ baseURL: 'https://api.anthropic.com' })): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (!target.startsWith('https://api.openai.com/v1/chat/completions')) return next(input, init)
    const asked = JSON.parse(String(init?.body ?? '{}')) as { messages: ChatMessage[] }
    const { system, content } = toClaude(asked.messages)
    tally.calls++
    try {
      const res = await client.messages.create({ model, max_tokens: 16000, system, messages: [{ role: 'user', content }] })
      tally.input += res.usage.input_tokens
      tally.output += res.usage.output_tokens
      const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
      const usage = { prompt_tokens: res.usage.input_tokens, completion_tokens: res.usage.output_tokens }
      return Response.json({ choices: [{ message: { content: jsonIn(text) } }], usage })
    } catch (err) {
      tally.failed++
      return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 })
    }
  }) as typeof fetch
}
