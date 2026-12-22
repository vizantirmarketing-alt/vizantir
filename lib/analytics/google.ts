import { isPrivatePath } from './private-routes'

/*
 * Google Analytics 4 runs on the public site only. GoogleAnalytics.tsx does not load
 * gtag until a public page is reached. Once loaded, gtag keeps running across
 * client-side navigation, so while the current page is private every hit is blocked
 * with Google's own opt-out flag, window['ga-disable-<measurement ID>'], which gtag
 * checks before sending anything (page views, enhanced measurement, custom events).
 * installPrivateRouteGuard sets it before the URL becomes private and clears it after
 * the URL becomes public.
 */

const measurementId = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID

export function setGoogleAnalyticsBlocked(blocked: boolean) {
  if (!measurementId) return
  ;(window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = blocked
}

/**
 * The referrer for a hit: the given URL, unless it is a private page on this site.
 * A private referrer (for example an /r/ report link the visitor came from) becomes
 * an empty string, which tells gtag to send no referrer.
 */
export function publicReferrer(referrer: string, origin: string): string {
  if (!referrer) return ''
  try {
    const url = new URL(referrer)
    return url.origin === origin && isPrivatePath(url.pathname) ? '' : referrer
  } catch {
    return ''
  }
}
