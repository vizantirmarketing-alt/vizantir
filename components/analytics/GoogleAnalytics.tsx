'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import Script from 'next/script'

import { publicReferrer } from '@/lib/analytics/google'
import { isPrivatePath } from '@/lib/analytics/private-routes'
import { clientEnv } from '@/lib/env/client'

/*
 * GA4 runs on the public site only (private routes: lib/analytics/private-routes.ts).
 * gtag is not loaded until a public page is reached, so a visit that starts on a
 * private route starts GA on the first public page. Once loaded, no page_view is sent
 * for a private route, and lib/analytics/google.ts blocks every other hit while the
 * current page is private. page_referrer is always set explicitly: the previous public
 * page this tracker sent, or on the first hit document.referrer unless it is a private
 * page on this site.
 */
/** The standard gtag queue. gtag.js reads it when it loads, so commands can be queued first. */
function ensureGtag() {
  if (typeof window.gtag === 'function') return
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    // gtag.js expects the arguments object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments)
  }
  window.gtag('js', new Date())
}

function PageViewTracker({ measurementId }: { measurementId: string }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const lastPathRef = useRef<string | null>(null)
  const lastLocationRef = useRef<string | null>(null)

  useEffect(() => {
    if (isPrivatePath(pathname)) {
      return
    }
    ensureGtag()

    const query = searchParams.toString()
    const pagePath = query ? `${pathname}?${query}` : pathname

    if (lastPathRef.current === pagePath) {
      return
    }

    const origin = window.location.origin
    const pageLocation = `${origin}${pagePath}`
    const pageReferrer = lastLocationRef.current ?? publicReferrer(document.referrer, origin)

    if (lastLocationRef.current === null) {
      window.gtag('config', measurementId, { send_page_view: false, page_referrer: pageReferrer })
    }

    lastPathRef.current = pagePath
    lastLocationRef.current = pageLocation

    window.gtag('event', 'page_view', {
      page_path: pagePath,
      page_location: pageLocation,
      page_referrer: pageReferrer,
      page_title: document.title,
      send_to: measurementId,
    })
  }, [measurementId, pathname, searchParams])

  return null
}

export function GoogleAnalytics() {
  const measurementId = clientEnv.NEXT_PUBLIC_GA4_MEASUREMENT_ID
  const pathname = usePathname()
  const onPublicPage = !isPrivatePath(pathname)
  const [started, setStarted] = useState(onPublicPage)

  // Start on the first public page and stay loaded after that.
  if (onPublicPage && !started) {
    setStarted(true)
  }

  if (measurementId === undefined || !started) {
    return null
  }

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />
      <Suspense fallback={null}>
        <PageViewTracker measurementId={measurementId} />
      </Suspense>
    </>
  )
}
