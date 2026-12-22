/*
 * Stops and resumes Microsoft Clarity around private routes during client-side
 * navigation. ClarityScript does not load the tag on a private route; these handle
 * moving from a public page into a private one after the tag is running.
 *
 * Clarity reacts to every URL change by stopping and restarting itself 250ms later,
 * so it has to be stopped before its own handlers run. installPrivateRouteGuard
 * (lib/analytics/private-routes.ts) calls stopClarity inside pushState and
 * replaceState, before Clarity's wrapper checks whether it is running, and from a
 * popstate listener that fires before Clarity's. Stopping also removes Clarity's
 * popstate listener, so it never schedules the restart.
 */

type ClarityFn = ((command: string, ...args: unknown[]) => void) & { v?: string }

declare global {
  interface Window {
    clarity?: ClarityFn
  }
}

let stoppedForPrivateRoute = false

export function stopClarity() {
  if (stoppedForPrivateRoute || typeof window.clarity !== 'function') return
  window.clarity('stop')
  stoppedForPrivateRoute = true
}

export function resumeClarity() {
  if (!stoppedForPrivateRoute || typeof window.clarity !== 'function') return
  stoppedForPrivateRoute = false
  window.clarity('start')
}
