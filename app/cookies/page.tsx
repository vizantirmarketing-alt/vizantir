'use client'

import { Section } from '@/components/ui/Section'
import { motion } from 'framer-motion'
import { useState } from 'react'

interface Subsection {
  subtitle?: string
  content?: string
  list?: string[]
  contactEmail?: string
  phone?: string
}

interface Section {
  title: string
  subsections: Subsection[]
}

export default function CookiePolicy() {

  const sections: Section[] = [
    {
      title: "What Are Cookies?",
      subsections: [
        {
          content: "Cookies are small text files that are placed on your device when you visit a website. Websites can also keep similar information in your browser's local storage, which stays until you clear it, or session storage, which is removed when you close the tab. This policy covers all three."
        }
      ]
    },
    {
      title: "Types of Cookies We Use",
      subsections: [
        {
          subtitle: "1. Signed-in Areas",
          content: "The public website does not need any cookies to work. Cookies are only required in signed-in areas:",
          list: [
            "Signed-in areas: Vizantir's internal dashboard and content editor use their own sign-in and preference cookies and browser storage. They are set only for people who sign in there, never on the public website"
          ]
        },
        {
          subtitle: "2. Performance and Analytics Cookies",
          content: "These cookies help us understand how visitors interact with our website:",
          list: [
            "Vercel Analytics: Aggregate traffic and web vitals metrics",
            "Google Analytics 4: Cookies that count visits and show which pages are viewed and how visitors found the site",
            "Microsoft Clarity: Cookies that support session recordings and heatmaps of clicks, scrolling, and mouse movement. Clarity also keeps a _cltk session storage entry and sets a third-party CLID cookie on www.clarity.ms",
            "PostHog: The ph_[project key]_posthog cookie holds a random visitor identifier and a session identifier that resets after 30 minutes of inactivity, and lasts 1 year from your last visit. A local storage entry with the same name keeps PostHog's other settings, such as the referring site and campaign tags, until you clear it. Four session storage entries, ph_[project key]_window_id, ph_[project key]_primary_window_exists, ph_[project key]_posthog and ph_[project key]_session_registered_properties, tell browser tabs apart and hold the current session's settings, and are removed when you close the tab"
          ]
        },
        {
          subtitle: "3. Functionality Storage",
          content: "These keep features working the way you left them:",
          list: [
            "Game settings: If you play the games on the site, the vizantir.arcade.v1 local storage entry keeps your sound setting, best scores, last game played and difficulty on your device until you clear it",
            "Game hints: Session storage entries (vizantir.arcade.intro, vizantir.arcade.opened, and on touch screens vizantir.arcade.paddle-drag and vizantir.arcade.stack-gesture) remember that you have already seen an intro or hint during this visit, and are removed when you close the tab"
          ]
        },
        {
          subtitle: "4. Lead Source",
          content: "We do not use advertising cookies. One session storage entry helps us understand where inquiries come from:",
          list: [
            "Lead Source: The vizantir:attribution session storage entry remembers the page you first landed on, the referring site and any campaign tags during your visit, so a contact form submission can show how you found us. It is removed when you close the tab"
          ]
        }
      ]
    },
    {
      title: "Third-Party Cookies",
      subsections: [
        {
          subtitle: "Analytics Services",
          list: [
            "Vercel Analytics: Web analytics provided by our hosting platform",
            "Google Analytics 4: Website traffic and usage analytics provided by Google",
            "Microsoft Clarity: Session recordings and heatmaps provided by Microsoft",
            "PostHog: Product analytics and heatmaps provided by PostHog, processed in the United States"
          ]
        }
      ]
    },
    {
      title: "How We Use Cookies",
      subsections: [
        {
          content: "We use cookies and browser storage to:",
          list: [
            "Analyze website traffic and user behavior",
            "Improve user experience and website performance",
            "Measure the effectiveness of our marketing campaigns",
            "See how visitors who contact us found the site",
            "Remember your game settings and scores",
            "Keep you signed in to signed-in areas"
          ]
        }
      ]
    },
    {
      title: "Cookie Duration",
      subsections: [
        {
          subtitle: "Session Storage",
          content: "Removed when you close the tab: vizantir:attribution, the game hint entries, PostHog's tab and session entries, and Clarity's _cltk."
        },
        {
          subtitle: "Persistent Cookies",
          content: "Remain on your device for a set period or until you delete them:",
          list: [
            "1 day: Clarity's _clsk",
            "1 year: Clarity's _clck and CLID, and PostHog's ph_[project key]_posthog",
            "400 days: Google Analytics' _ga and _ga_[measurement ID]"
          ]
        },
        {
          subtitle: "Local Storage",
          content: "Stays until you clear it: PostHog's ph_[project key]_posthog entry and the vizantir.arcade.v1 game settings entry."
        }
      ]
    },
    {
      title: "Managing Your Cookie Preferences",
      subsections: [
        {
          subtitle: "Browser Settings",
          content: "You can control cookies through your browser settings in Chrome, Firefox, Safari, or Edge under Privacy/Security settings."
        },
        {
          subtitle: "Opt-Out Options",
          content: "You can opt out of specific tracking:",
          list: [
            "Google Analytics: Google Analytics Opt-out Browser Add-on",
            "Microsoft Clarity: Microsoft Privacy Dashboard",
            "PostHog: Honors your browser's Do Not Track setting, and can be blocked by clearing or blocking cookies and site data for vizantir.com"
          ]
        },
        {
          subtitle: "Managing Cookies",
          content: "You control cookies through your browser settings, and you can clear cookies and site data for vizantir.com at any time. The site honors your browser's Do Not Track setting for PostHog: when it is turned on, PostHog does not run."
        }
      ]
    },
    {
      title: "Impact of Disabling Cookies",
      subsections: [
        {
          content: "The public website works without cookies or browser storage. If you block them:",
          list: [
            "The site's games will not remember your sound setting or best scores",
            "Analytics tools will treat each visit as a new visitor",
            "Signed-in areas will not keep you signed in"
          ]
        }
      ]
    },
    {
      title: "Data Protection and Privacy",
      subsections: [
        { subtitle: "Data Security", content: "We implement appropriate security measures to protect cookie data." },
        { subtitle: "Data Retention", content: "Cookies and storage entries last for the periods listed under Cookie Duration. Data that analytics providers collect is kept according to each provider's own retention policy." },
        { subtitle: "International Transfers", content: "Some third-party services may transfer data internationally in compliance with applicable privacy laws." }
      ]
    },
    {
      title: "Children's Privacy",
      subsections: [
        {
          content: "Our website is not intended for children under 18, and we do not knowingly collect personal information from children through cookies."
        }
      ]
    },
    {
      title: "Updates to This Policy",
      subsections: [
        {
          content: "We may update this Cookie Policy periodically. Changes will be posted on this page with an updated effective date. We encourage you to review this policy regularly."
        }
      ]
    },
    {
      title: "Contact Us",
      subsections: [
        {
          content: "If you have questions about our Cookie Policy or privacy practices, please contact us:",
          contactEmail: "info@vizantir.com",
          phone: "(702) 289-0758"
        }
      ]
    }
  ]

  return (
    <div className="min-h-screen" style={{ background: 'var(--background)', transition: 'background-color 0.5s ease' }}>
      <Section size="sm" hero className="px-4">
        <div className="max-w-4xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <h1 className="md:text-5xl lg:text-6xl font-bold mb-6 text-foreground">Cookie Policy</h1>
            <p className="text-lg text-muted-foreground">Effective Date: January 1, 2025</p>
          </motion.div>
        </div>
      </Section>

      <Section size="sm" edge="bottom" className="px-4">
        <div className="max-w-4xl mx-auto">
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="text-lg leading-relaxed text-body">
            This Cookie Policy explains how Vizantir.com (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) uses cookies and similar tracking technologies when you visit our website.
          </motion.p>
        </div>
      </Section>

      <Section size="lg" edge="bottom" className="px-4">
        <div className="max-w-4xl mx-auto">
          {sections.map((section, sectionIndex) => (
            <motion.div key={sectionIndex} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 + sectionIndex * 0.05 }} className="mb-[var(--heading-gap)]">
              <h2 className="md:text-3xl font-bold mb-6 text-foreground">{section.title}</h2>
              {section.subsections.map((subsection, subIndex) => (
                <div key={subIndex} className="mb-6">
                  {subsection.subtitle && <h3 className="text-xl font-semibold mb-3 text-foreground">{subsection.subtitle}</h3>}
                  {subsection.content && <p className="leading-relaxed mb-[var(--para-gap)] text-body">{subsection.content}</p>}
                  {subsection.list && (
                    <ul className="space-y-2 ml-6">
                      {subsection.list.map((item, itemIndex) => (
                        <li key={itemIndex} className="flex items-start gap-3 text-body">
                          <span className="mt-2 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: 'var(--cobalt-primary)' }} />
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}
                  {subsection.contactEmail && (
                    <div className="mt-3">
                      <a href={`mailto:${subsection.contactEmail}`} className="font-medium transition-colors hover:opacity-80 block" style={{ color: 'var(--cobalt-text)' }}>{subsection.contactEmail}</a>
                      {subsection.phone && <p className="mt-1 text-body">{subsection.phone}</p>}
                    </div>
                  )}
                </div>
              ))}
            </motion.div>
          ))}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.8 }} className="pt-8 border-t" style={{ borderColor: 'rgba(0,0,0,0.1)' }}>
            <p className="text-sm text-meta">Last Updated: December 22, 2026</p>
          </motion.div>
        </div>
      </Section>
    </div>
  )
}

