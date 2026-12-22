'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { captureClientAttribution } from '@/lib/forms/attribution'

/**
 * Runs on every route change. Capture stores once per tab and skips private routes,
 * so a visit that starts on a private route records its first public page.
 */
export function AttributionCapture() {
  const pathname = usePathname()

  useEffect(() => {
    captureClientAttribution()
  }, [pathname])

  return null
}
