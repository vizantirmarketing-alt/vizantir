import posthog from 'posthog-js'

import { resumeClarity, stopClarity } from '@/lib/analytics/clarity'
import { setGoogleAnalyticsBlocked } from '@/lib/analytics/google'
import { installPrivateRouteGuard, isPrivatePath } from '@/lib/analytics/private-routes'

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
let posthogStarted = false

function doNotTrack(): boolean {
  const nav = window.navigator as Navigator & { msDoNotTrack?: string }
  const win = window as Window & { doNotTrack?: string }
  return [nav.doNotTrack, nav.msDoNotTrack, win.doNotTrack].some((value) => value === '1' || value === 'yes')
}

const PREV_PAGEVIEW_PREFIX = '$prev_pageview_'

/**
 * PostHog runs on the public site only (private routes: lib/analytics/private-routes.ts).
 * - It is not started on a private route. A visit that begins on one starts PostHog
 *   after client-side navigation reaches a public URL.
 * - After it starts, navigation can still move into a private route, so before_send
 *   drops every event while the current page is private, and removes the
 *   $prev_pageview_* properties (path, duration, scroll depth) a public pageview
 *   carries about a private page viewed before it.
 * - With Do Not Track on, it is not started at all. respect_dnt alone stops events
 *   but still fetches remote config and extension scripts through /ingest.
 */
function startPostHog() {
  if (!posthogKey || posthogStarted || doNotTrack() || isPrivatePath(window.location.pathname)) return
  posthogStarted = true
  posthog.init(posthogKey, {
    api_host: '/ingest',
    ui_host: 'https://us.posthog.com',
    defaults: '2025-05-24',
    capture_pageview: 'history_change',
    capture_pageleave: true,
    respect_dnt: true,
    before_send: (event) => {
      if (!event || isPrivatePath(window.location.pathname)) return null
      const props = event.properties
      const prev = props?.[`${PREV_PAGEVIEW_PREFIX}pathname`]
      if (typeof prev === 'string' && isPrivatePath(prev)) {
        for (const key of Object.keys(props)) if (key.startsWith(PREV_PAGEVIEW_PREFIX)) delete props[key]
      }
      return event
    },
  })
}

startPostHog()

setGoogleAnalyticsBlocked(isPrivatePath(window.location.pathname))

installPrivateRouteGuard({
  enteringPrivate: () => {
    setGoogleAnalyticsBlocked(true)
    stopClarity()
  },
  enteredPublic: () => {
    setGoogleAnalyticsBlocked(false)
    resumeClarity()
    startPostHog()
  },
})
