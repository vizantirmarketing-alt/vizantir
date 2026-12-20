import { sanityFetch } from '@/lib/sanity/client';
import { seoQuery } from './queries';

export type PageSeo = {
  title?: string | null
  slug?: string | null
  seo?: {
    metaTitle?: string | null
    metaDescription?: string | null
    canonicalUrl?: string | null
    noIndex?: boolean | null
    ogImage?: string | null
  } | null
} | null

// Tagged so the Sanity webhook can refresh page SEO seconds after it is published.
export async function getPageSeo(slug: string) {
  return sanityFetch<PageSeo>(seoQuery, { slug }, { tags: ['page'] });
}
