import { createClient } from 'next-sanity'

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID!
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production'
const apiVersion = process.env.NEXT_PUBLIC_SANITY_API_VERSION || '2025-12-05'

// Standard client (uses CDN in production)
const client = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: process.env.NODE_ENV === 'production',
})

// Fresh client (bypasses CDN — use for sitemap, critical paths)
const freshClient = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: false,
})

interface FetchOptions {
  tags?: string[]
  revalidate?: number | false
  fresh?: boolean
}

/**
 * Primary fetch function with cache tag support
 * Tags enable instant on-demand revalidation via webhook
 */
export async function sanityFetch<T>(
  query: string,
  params: Record<string, unknown> = {},
  options: FetchOptions = {}
): Promise<T> {
  const { tags = [], revalidate = 3600, fresh = false } = options
  // A tagged fetch is re-run by the revalidation webhook seconds after a write.
  // Sanity's API CDN can still hold the previous version at that moment, and the
  // old result would then be cached for the full revalidate window. Tagged
  // fetches read the live API instead; Next caches the result either way.
  const selectedClient = fresh || tags.length > 0 ? freshClient : client

  return selectedClient.fetch<T>(query, params, {
    next: {
      revalidate: revalidate === false ? 0 : revalidate,
      tags,
    },
  })
}



