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

export default function PrivacyPolicy() {

  const sections: Section[] = [
    {
      title: "Information We Collect",
      subsections: [
        {
          subtitle: "Personal Information",
          content: "We may collect personal information that you voluntarily provide, including:",
          list: [
            "Contact Information: Name, email address, phone number, business address",
            "Business Information: Company name, website, industry, job title",
            "Communication Records: Messages, inquiries, support requests",
            "Account Information: Login credentials, user preferences",
            "Payment Information: Billing address, payment method details"
          ]
        },
        {
          subtitle: "Automatically Collected Information",
          content: "We automatically collect certain information when you visit our website:",
          list: [
            "Device Information: IP address, browser type, operating system",
            "Usage Data: Pages visited, time spent, click patterns",
            "Location Data: General geographic location based on IP address",
            "Referral Information: Source of traffic to our website"
          ]
        },
        {
          subtitle: "Cookies and Tracking Technologies",
          content: "We use cookies, web beacons, and similar technologies to collect:",
          list: [
            "Website usage analytics",
            "User preferences and settings",
            "Website analytics and performance data",
            "Performance and functionality metrics",
            "Vercel Analytics: aggregate page views and web performance metrics, such as the page visited, referring site, country, device, and browser type",
            "Google Analytics 4: pages viewed, traffic source, approximate location, device and browser details, and interactions such as form submissions. Google Analytics uses cookies to tell visits apart",
            "Microsoft Clarity: session recordings and heatmaps showing how visitors move through the site, including clicks, scrolling, mouse movement, and pages viewed"
          ]
        },
        {
          subtitle: "PostHog Product Analytics",
          content: "We use PostHog, Inc. to understand how the site is used. PostHog records the pages you view and when you leave them, the links and buttons you click (including their text, but not anything you type into forms), where you click and move your mouse on a page, page load and performance timing, the referring site and campaign tags, and your device, browser, and approximate location based on your IP address. It stores a random identifier in a cookie and in your browser's local storage so it can tell visits apart. We do not connect that identifier to your name or email address, and we do not use PostHog to record sessions. Requests go through our own domain (vizantir.com/ingest) to PostHog's US cloud, and the data is processed in the United States. PostHog keeps this data according to its own retention policy, described at posthog.com/privacy. PostHog runs only on our public website, not on client portals or internal tools. PostHog does not run when your browser sends a Do Not Track signal. You can also stop PostHog from recognizing you across visits by clearing or blocking cookies and site data for vizantir.com, and stop it from collecting usage data by blocking JavaScript or requests to vizantir.com/ingest."
        }
      ]
    },
    {
      title: "How We Use Your Information",
      subsections: [
        {
          subtitle: "Service Delivery",
          list: [
            "Provide and maintain our website design and development services",
            "Process payments and manage accounts",
            "Communicate about services and projects",
            "Provide customer support and technical assistance"
          ]
        },
        {
          subtitle: "Business Operations",
          list: [
            "Analyze website traffic and user behavior",
            "Improve our services and user experience",
            "Develop new features and services",
            "Conduct market research and analysis"
          ]
        },
        {
          subtitle: "Marketing and Communications",
          list: [
            "Provide information about our services",
            "Conduct promotional campaigns",
            "Personalize content and service-related communications"
          ]
        },
        {
          subtitle: "Legal and Security",
          list: [
            "Comply with legal obligations",
            "Protect against fraud and security threats",
            "Enforce our Terms and Conditions",
            "Resolve disputes and legal matters"
          ]
        }
      ]
    },
    {
      title: "Information Sharing and Disclosure",
      subsections: [
        {
          subtitle: "Service Providers",
          content: "We may share information with trusted third parties who assist us:",
          list: [
            "Analytics Providers: Vercel (Vercel Analytics), Google (Google Analytics 4), Microsoft (Clarity session recordings and heatmaps), and PostHog (product analytics and heatmaps)",
            "Hosting and technical providers: Web hosting, deployment, security, and maintenance partners",
            "Communication Tools: Email and client communication systems",
            "Payment Processors: Secure payment handling services",
            "Technical Services: Web hosting, security, and maintenance providers"
          ]
        },
        {
          subtitle: "Business Transfers",
          content: "Information may be transferred in connection with mergers, acquisitions, or sale of business assets."
        },
        {
          subtitle: "Legal Requirements",
          content: "We may disclose information when required by law or to:",
          list: [
            "Comply with legal processes or government requests",
            "Protect our rights, property, or safety",
            "Prevent fraud or illegal activities",
            "Enforce our agreements and policies"
          ]
        }
      ]
    },
    {
      title: "Data Retention",
      subsections: [
        {
          content: "We retain personal information only as long as necessary to fulfill the purposes outlined in this policy, comply with legal obligations, resolve disputes, and enforce agreements.",
          subtitle: "Typical Retention Periods",
          list: [
            "Client Data: Duration of business relationship plus 7 years",
            "Marketing Data: 3 years from last interaction",
            "Website Analytics: Retained according to each analytics provider's policies (Vercel, Google, Microsoft, and PostHog)",
            "Communication Records: 3-7 years depending on type"
          ]
        }
      ]
    },
    {
      title: "Your Privacy Rights",
      subsections: [
        {
          subtitle: "Access and Portability",
          list: ["Request access to your personal information", "Receive a copy of your data in a portable format"]
        },
        {
          subtitle: "Correction and Updates",
          list: ["Correct inaccurate or incomplete information", "Update your preferences and settings"]
        },
        {
          subtitle: "Deletion and Erasure",
          list: ["Request deletion of your personal information", "Exercise 'right to be forgotten' where applicable"]
        },
        {
          subtitle: "Opt-Out and Consent",
          list: ["Unsubscribe from marketing communications", "Withdraw consent for data processing", "Block or clear cookies and site data through your browser settings, and turn on your browser's Do Not Track setting to stop PostHog analytics"]
        }
      ]
    },
    {
      title: "Data Security",
      subsections: [
        {
          subtitle: "Technical Safeguards",
          list: [
            "Encryption of data in transit and at rest",
            "Secure servers and hosting environments",
            "Regular security updates and patches",
            "Access controls and authentication systems"
          ]
        },
        {
          subtitle: "Organizational Measures",
          list: [
            "Access to client and inquiry data is limited to the people who need it",
            "We review and update our security practices as our tools change"
          ]
        }
      ]
    },
    {
      title: "International Data Transfers",
      subsections: [
        {
          content: "If you are located outside the United States, please note that we may transfer your information to and process it in the United States, where privacy laws may differ from your jurisdiction.",
          subtitle: "Transfer Safeguards",
          list: ["When information is transferred to the United States, we rely on the safeguards our service providers use, such as the EU-U.S. Data Privacy Framework or standard contractual clauses, where those apply."]
        }
      ]
    },
    {
      title: "Children's Privacy",
      subsections: [
        {
          content: "Our services are not intended for individuals under 18 years of age. We do not knowingly collect personal information from children. If we become aware of such collection, we will take steps to delete the information."
        }
      ]
    },
    {
      title: "California Privacy Rights (CCPA)",
      subsections: [
        {
          content: "If you are a California resident, you can ask us to tell you what personal information we hold about you, or to delete it, by contacting info@vizantir.com.",
          list: [
            "Right to Know: Request information about personal information collected, used, or shared",
            "Right to Delete: Request deletion of personal information we have collected",
            "Right to Opt-Out: We do not sell personal information. To ask that your information not be shared with analytics providers, turn on Do Not Track and block cookies and site data for vizantir.com, or contact us.",
            "Non-Discrimination: We will not discriminate against you for exercising your privacy rights"
          ]
        }
      ]
    },
    {
      title: "European Privacy Rights (GDPR)",
      subsections: [
        {
          content: "If you are in the European Economic Area, you have rights under GDPR including:",
          list: [
            "Access, rectification, and erasure",
            "Data portability and restriction of processing",
            "Objection to processing and automated decision-making",
            "Withdrawal of consent"
          ]
        },
        {
          subtitle: "Legal Basis for Processing",
          list: ["Contract performance", "Legitimate business interests", "Legal compliance", "Your consent, where we ask for it (for example, when you send us an inquiry)"]
        }
      ]
    },
    {
      title: "Updates to This Privacy Policy",
      subsections: [
        {
          content: "We may update this Privacy Policy periodically to reflect changes in our information practices, legal requirements, business operations, and technology developments. Changes will be posted on this page with an updated effective date."
        }
      ]
    },
    {
      title: "Contact Information",
      subsections: [
        {
          content: "For questions about this Privacy Policy or our privacy practices:",
          contactEmail: "info@vizantir.com"
        }
      ]
    }
  ]

  return (
    <div className="min-h-screen" style={{ background: 'var(--background)', transition: 'background-color 0.5s ease' }}>
      <Section size="sm" hero className="px-4">
        <div className="max-w-4xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <h1 className="md:text-5xl lg:text-6xl font-bold mb-6 text-foreground">Privacy Policy</h1>
            <p className="text-lg text-muted-foreground">Effective Date: January 1, 2025</p>
          </motion.div>
        </div>
      </Section>

      <Section size="sm" edge="bottom" className="px-4">
        <div className="max-w-4xl mx-auto">
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="text-lg leading-relaxed text-body">
            Vizantir.com (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you visit our website and use our services.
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
                  {subsection.contactEmail && <a href={`mailto:${subsection.contactEmail}`} className="inline-block mt-2 font-medium transition-colors hover:opacity-80" style={{ color: 'var(--cobalt-text)' }}>{subsection.contactEmail}</a>}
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

