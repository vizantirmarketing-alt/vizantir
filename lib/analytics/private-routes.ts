/**
 * Routes that third-party analytics (PostHog, Microsoft Clarity) must never see:
 * the owner dashboard, the Sanity studio, client report links, admin and the
 * schema debugger. The public site is everything else.
 */
export const PRIVATE_PATH_PREFIXES = ['/intel', '/studio', '/r', '/admin', '/schema-debug'] as const

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

/**
 * The referrer to record: the given URL, unless it is a private page on this site.
 * A private referrer (for example an /r/ report link the visitor came from) becomes
 * an empty string.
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

type RouteHandlers = {
  /** Runs before the URL changes to a private route. */
  enteringPrivate: () => void
  /** Runs after the URL has changed to a public route. */
  enteredPublic: () => void
}

/**
 * Calls the handlers on client-side navigation, at the right moment for analytics:
 * before the URL becomes private (so a tool can stop before it sees the page) and
 * after it becomes public (so a tool starting then reads the public URL).
 *
 * - pushState and replaceState are wrapped. Install this before any analytics tag
 *   loads, so a tag that wraps history itself (Clarity does) wraps this one and
 *   finds itself already stopped.
 * - Back and forward: popstate fires after the URL has already changed, and a tag
 *   that flushes when stopped (Clarity does) would label that last upload with the
 *   private URL. Where the browser has the Navigation API, its navigate event fires
 *   before the URL changes, so a traversal to a private route is handled there.
 *   The popstate capture listener, registered now so it runs before any listener a
 *   tag adds later, covers browsers without it. Handlers may run twice for one
 *   navigation and must be safe to repeat.
 *
 * Call once, from instrumentation-client.ts.
 */
export function installPrivateRouteGuard({ enteringPrivate, enteredPublic }: RouteHandlers) {
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = window.history[method].bind(window.history)
    window.history[method] = (data: unknown, unused: string, url?: string | URL | null) => {
      const toPrivate = url != null && isPrivatePath(new URL(url, window.location.href).pathname)
      if (toPrivate) enteringPrivate()
      original(data, unused, url)
      if (url != null && !toPrivate) enteredPublic()
    }
  }

  type NavigateEvent = Event & { navigationType: string; destination: { url: string } }
  const navigation = (window as Window & { navigation?: EventTarget }).navigation
  navigation?.addEventListener('navigate', (event) => {
    const { navigationType, destination } = event as NavigateEvent
    if (navigationType === 'traverse' && isPrivatePath(new URL(destination.url).pathname)) enteringPrivate()
  })

  window.addEventListener(
    'popstate',
    () => {
      if (isPrivatePath(window.location.pathname)) enteringPrivate()
      else enteredPublic()
    },
    { capture: true },
  )
}
