import { after, NextResponse } from 'next/server'

import { matchKnownBot, recordCrawlerHit } from '@/lib/intel/crawlers'
import { sanityFetch } from '@/lib/sanity/client'
import { siteSettingsQuery } from '@/lib/sanity/queries'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const userAgent = request.headers.get('user-agent') ?? ''
  const bot = matchKnownBot(userAgent)
  if (bot !== null) {
    after(() => recordCrawlerHit({ bot, userAgent }))
  }

  const body = await buildRobotsTxt()
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/plain',
      'Cache-Control': 'no-store',
    },
  })
}

async function buildRobotsTxt(): Promise<string> {
  let settings: { siteUrl: string } | null = null
  try {
    settings = await sanityFetch<{ siteUrl: string } | null>(
      siteSettingsQuery,
      {},
      { tags: ['siteSettings'] },
    )
  } catch {
    settings = null
  }

  const siteUrl =
    settings?.siteUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://www.vizantir.com'

  const aiCrawlers = [
    'GPTBot',
    'ChatGPT-User',
    'PerplexityBot',
    'ClaudeBot',
    'Claude-Web',
    'Google-Extended',
    'CCBot',
  ]

  // A crawler that matches a named group ignores the * group, so every group
  // repeats the same private paths.
  const privateDisallows = [
    'Disallow: /api/',
    'Disallow: /admin/',
    'Disallow: /studio/',
    'Disallow: /intel/',
    'Disallow: /r/',
    'Disallow: /schema-debug/',
  ]

  const aiCrawlerBlocks = aiCrawlers.flatMap((agent) => [
    `User-Agent: ${agent}`,
    'Allow: /',
    ...privateDisallows,
    '',
  ])

  return [
    '# AI context: /llms.txt',
    '',
    'User-Agent: *',
    'Allow: /',
    ...privateDisallows,
    '',
    ...aiCrawlerBlocks,
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n')
}
