'use client'

import { usePathname } from 'next/navigation'
import Script from 'next/script'

import { isPrivatePath } from '@/lib/analytics/private-routes'
import { clientEnv } from '@/lib/env/client'

/**
 * Microsoft Clarity runs on the public site only. The tag is not loaded on a
 * private route; moving into one after it has loaded is handled by
 * stopClarity and resumeClarity (lib/analytics/clarity.ts).
 */
export function ClarityScript() {
  const projectId = clientEnv.NEXT_PUBLIC_CLARITY_PROJECT_ID
  const pathname = usePathname()

  if (projectId === undefined || isPrivatePath(pathname)) {
    return null
  }

  return (
    <Script id="microsoft-clarity" strategy="afterInteractive">
      {`
        (function(c,l,a,r,i,t,y){
          c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
          t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
          y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
        })(window, document, "clarity", "script", ${JSON.stringify(projectId)});
      `}
    </Script>
  )
}
