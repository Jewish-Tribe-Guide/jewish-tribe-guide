import sharp from 'sharp'
import { cacheLife, cacheTag } from 'next/cache'
import { getSiteSettings } from '@/lib/siteSettingsStore'
import { listCommunities } from '@/lib/communityStore'
import { TAGS } from '@/lib/cacheTags'
import { cutOutWhite } from '@/lib/logoCutout'

// The phone header's logo, bare (board phone-layout-7, Dec 11): the
// community's uploaded logo, trimmed to its artwork, with the white around it
// made see-through (src/lib/logoCutout.ts), 132px tall (44 at 3x). Made here
// rather than asking for a see-through upload because the same file makes the
// app icons (/icons/[size]), which want their background.
//
// Cached with the site settings' tag, as the app icons are, so a new logo
// re-renders it; the header's URL carries the logo's version as well.

/** 44pt drawn at 3x. */
const HEIGHT = 132

async function renderHeaderLogo(community: string): Promise<ArrayBuffer | null> {
  'use cache'
  cacheTag(TAGS.siteSettings(community))
  cacheLife('days')

  const settings = await getSiteSettings(community).catch(() => null)
  const logoUrl = settings?.logoUrl?.trim()
  if (!logoUrl) return null
  try {
    const res = await fetch(logoUrl)
    if (!res.ok) return null
    const source = Buffer.from(await res.arrayBuffer())
    const trimmed = await sharp(source).trim().toBuffer().catch(() => source)
    const { data, info } = await sharp(trimmed)
      .resize({ height: HEIGHT, width: HEIGHT * 2, fit: 'inside' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const pixels = cutOutWhite(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), info.width, info.height)
    const png = await sharp(Buffer.from(pixels), { raw: { width: info.width, height: info.height, channels: 4 } })
      .png()
      .toBuffer()
    const out = new ArrayBuffer(png.byteLength)
    new Uint8Array(out).set(png)
    return out
  } catch (err) {
    console.error(`[icons] could not render the header logo for ${community}:`, err)
    return null
  }
}

export async function GET(_request: Request, ctx: RouteContext<'/icons/header/[community]'>) {
  const { community } = await ctx.params
  // Only a real community: a made-up slug shouldn't start a render.
  const known = (await listCommunities()).some((c) => c.slug === community)
  const png = known ? await renderHeaderLogo(community) : null
  // No logo, or it couldn't be fetched: the header falls back to the
  // uploaded file in a white circle.
  if (!png) return new Response('Not found', { status: 404 })
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  })
}
