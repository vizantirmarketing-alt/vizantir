'use client'

import { Card } from '@/components/ui/Card'
import { Section } from '@/components/ui/Section'
import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { trackFormSubmission, trackPhoneClick } from '@/lib/analytics'
import SectionDivider from '@/components/ui/SectionDivider'
import { Honeypot } from '@/components/forms/Honeypot'
import { TurnstileWidget } from '@/components/forms/TurnstileWidget'
import {
  captureClientAttribution,
  type ClientAttribution,
} from '@/lib/forms/attribution'
import {
  CONTACT_BUDGETS,
  CONTACT_INTENTS,
  CONTACT_LANDING_PAGE_BUDGETS,
  serviceForIntent,
} from '@/lib/forms/contact-fields'
import { contactDetails } from '@/data/contact'

/** Ongoing monthly work. The budget bands are one-time project amounts, so the field is hidden for it. */
const MONTHLY_SERVICE = 'Website Care / Retainer'

function scrollAndFocus(el: HTMLElement | null) {
  if (!el) return
  requestAnimationFrame(() => {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el.focus({ preventScroll: true })
  })
}

export default function ContactPageClient() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    service: '',
    budget: '',
    message: ''
  })

  // The visible choice. formData.service holds the API value it maps to.
  const [intent, setIntent] = useState('')
  const [websiteHoneypot, setWebsiteHoneypot] = useState('')
  const [startedAt] = useState(() => Date.now())
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const attributionRef = useRef<ClientAttribution | null>(null)
  const successRef = useRef<HTMLDivElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    attributionRef.current = captureClientAttribution()
  }, [])

  useEffect(() => {
    if (!isSubmitted) return
    scrollAndFocus(successRef.current)
  }, [isSubmitted])

  useEffect(() => {
    if (!submitError) return
    scrollAndFocus(errorRef.current)
  }, [submitError])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target

    if (name === 'intent') {
      setIntent(value)
      const previousService = formData.service
      const nextService = serviceForIntent(value)
      const wasLandingPage = previousService === 'Landing Page'
      const isLandingPage = nextService === 'Landing Page'
      // Clear budget only when crossing the Landing Page boundary (Cases A/B).
      // Same-scale transitions keep the selection (Cases C/D). Monthly work has
      // no project budget, so choosing it clears any band already picked.
      const shouldClearBudget = wasLandingPage !== isLandingPage || nextService === MONTHLY_SERVICE

      setFormData({
        ...formData,
        service: nextService,
        ...(shouldClearBudget ? { budget: '' } : {}),
      })
      return
    }

    setFormData({ ...formData, [name]: value })
  }

  const budgetOptions =
    formData.service === 'Landing Page'
      ? CONTACT_LANDING_PAGE_BUDGETS
      : CONTACT_BUDGETS

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          company: formData.company,
          service: formData.service,
          budget: formData.budget,
          message: formData.message,
          website: websiteHoneypot,
          startedAt,
          turnstileToken,
          landing_page: attributionRef.current?.landing_page ?? null,
          referrer: attributionRef.current?.referrer ?? null,
          utm_source: attributionRef.current?.utm_source ?? null,
          utm_medium: attributionRef.current?.utm_medium ?? null,
          utm_campaign: attributionRef.current?.utm_campaign ?? null,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      }

      if (res.ok && data.ok) {
        trackFormSubmission('contact_form')
        setIsSubmitted(true)
        return
      }

      if (res.status === 429) {
        setSubmitError('Too many attempts. Please try again later.')
        return
      }

      if (
        res.status === 400 &&
        data.error === 'Verification failed. Please try again.'
      ) {
        setSubmitError('Verification failed. Please try again.')
        return
      }

      setSubmitError(
        typeof data.error === 'string' && data.error.length > 0
          ? data.error
          : 'Something went wrong. Please try again.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const inputStyle = {
    background: '#FFFFFF',
    border: `1px solid rgba(0,0,0,0.08)`,
  }

  if (isSubmitted) {
    return (
      <div
        ref={successRef}
        tabIndex={-1}
        className="min-h-screen flex items-center justify-center"
        style={{ background: 'var(--background)', transition: 'background-color 0.5s ease' }}
      >
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center px-4 max-w-lg"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="w-20 h-20 mx-auto mb-8 rounded-full flex items-center justify-center"
            style={{ background: 'rgba(34, 197, 94, 0.15)' }}
          >
            <svg className="w-10 h-10 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </motion.div>
          <h1 className="md:text-4xl font-bold mb-4 text-foreground">
            Message Sent!
          </h1>
          <p className="text-lg mb-[var(--cta-gap)] text-muted-foreground">
            Thank you for reaching out. We&apos;ll get back to you within 24 hours.
          </p>
          <Link
            href="/"
            className="bg-cobalt-gradient inline-flex items-center gap-2 px-6 py-3 font-semibold rounded-lg"
          >
            Back to Home
          </Link>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--background)', transition: 'background-color 0.5s ease' }}>
      
      {/* Hero Section */}
      <Section size="sm" hero className="relative overflow-hidden px-4">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: 'radial-gradient(ellipse at top left, rgba(0, 112, 243, 0.05) 0%, transparent 60%)',
          }}
          aria-hidden
        />
        <div className="relative z-10 max-w-6xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto"
          >
            <h1 className="md:text-5xl lg:text-6xl font-bold mb-6 text-foreground">
              Start the Conversation
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground">
              Tell us what you&apos;re working on. We&apos;ll let you know if we&apos;re a good fit and what the next step looks like
            </p>
          </motion.div>
        </div>
      </Section>

      <SectionDivider />

      {/* Contact Section */}
      <Section size="lg" edge="bottom" className="px-4">
        <div className="max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-5 gap-12 lg:gap-16">
            
            {/* Contact Info */}
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="lg:col-span-2 space-y-8"
            >
              <div>
                <h2 className="md:text-2xl font-bold mb-6 text-foreground">
                  Contact Information
                </h2>
                <div className="space-y-6">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(0, 112, 243, 0.15)' }}>
                      <svg className="w-6 h-6" style={{ color: 'var(--cobalt-text)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-semibold mb-1 text-foreground">Email</p>
                      <a href={`mailto:${contactDetails.email}`} className="link-ui" style={{ color: 'var(--cobalt-text)' }}>
                        {contactDetails.email}
                      </a>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(0, 112, 243, 0.15)' }}>
                      <svg className="w-6 h-6" style={{ color: 'var(--cobalt-text)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-semibold mb-1 text-foreground">Phone</p>
                      <a 
                        href={`tel:${contactDetails.phoneTel}`} 
                        onClick={trackPhoneClick}
                        className="link-ui text-body"
                      >
                        {contactDetails.phoneDisplay}
                      </a>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(0, 112, 243, 0.15)' }}>
                      <svg className="w-6 h-6" style={{ color: 'var(--cobalt-text)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-semibold mb-1 text-foreground">Location</p>
                      <p className="text-body">
                        {contactDetails.location}
                      </p>
                      <p className="text-sm mt-1 text-meta">
                        {contactDetails.serviceArea}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Business Hours */}
              <Card variant="plain" pad="sm" badge={false} className="block h-auto rounded-2xl border border-border bg-muted">
                <h3 className="font-semibold mb-4 text-foreground">Business Hours</h3>
                <div className="space-y-2 text-base md:text-sm text-body">
                  {contactDetails.hours.map((row) => (
                    <div key={row.days} className="flex justify-between">
                      <span>{row.days}</span>
                      <span>{row.hours}</span>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Response Time */}
              <Card variant="plain" pad="sm" badge={false} className="h-auto flex-row items-center gap-3 rounded-2xl border border-border bg-muted">
                <p className="text-base md:text-sm text-body">
                  Average response time: <strong>{contactDetails.responseTimeAverage}</strong>
                </p>
              </Card>
            </motion.div>

            {/* Contact Form */}
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="lg:col-span-3"
            >
              <Card variant="plain" badge={false} className="block h-auto rounded-2xl border border-border bg-muted">
                <h2 className="md:text-2xl font-bold mb-6 text-foreground">
                  Start Your Project
                </h2>
                
                <form onSubmit={handleSubmit} className="relative space-y-6">
                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium mb-2 text-body">Full Name *</label>
                      <input
                        type="text"
                        name="name"
                        required
                        value={formData.name}
                        onChange={handleChange}
                        className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cobalt-focus transition-all text-foreground placeholder:text-muted-foreground"
                        style={inputStyle}
                        placeholder="Full name"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2 text-body">Email Address *</label>
                      <input
                        type="email"
                        name="email"
                        required
                        value={formData.email}
                        onChange={handleChange}
                        className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cobalt-focus transition-all text-foreground placeholder:text-muted-foreground"
                        style={inputStyle}
                        placeholder="name@company.com"
                      />
                    </div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium mb-2 text-body">Phone Number</label>
                      <input
                        type="tel"
                        name="phone"
                        value={formData.phone}
                        onChange={handleChange}
                        className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cobalt-focus transition-all text-foreground placeholder:text-muted-foreground"
                        style={inputStyle}
                        placeholder="(702) 555-0100"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2 text-body">Company Name</label>
                      <input
                        type="text"
                        name="company"
                        value={formData.company}
                        onChange={handleChange}
                        className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cobalt-focus transition-all text-foreground placeholder:text-muted-foreground"
                        style={inputStyle}
                        placeholder="Company name"
                      />
                    </div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <label htmlFor="contact-intent" className="block text-sm font-medium mb-2 text-body">What do you need help with? *</label>
                      <select
                        id="contact-intent"
                        name="intent"
                        required
                        value={intent}
                        onChange={handleChange}
                        className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cobalt-focus transition-all appearance-none cursor-pointer text-foreground"
                        style={inputStyle}
                      >
                        <option value="">Choose the closest fit</option>
                        {CONTACT_INTENTS.map((option) => (
                          <option key={option.key} value={option.key}>{option.label}</option>
                        ))}
                      </select>
                    </div>
                    {formData.service !== MONTHLY_SERVICE ? (
                    <div>
                      <label htmlFor="contact-budget" className="block text-sm font-medium mb-2 text-body">Project Budget</label>
                      <select
                        id="contact-budget"
                        name="budget"
                        value={formData.budget}
                        onChange={handleChange}
                        className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cobalt-focus transition-all appearance-none cursor-pointer text-foreground"
                        style={inputStyle}
                      >
                        <option value="">Select your budget</option>
                        {budgetOptions.map((budget, index) => (
                          <option key={index} value={budget}>{budget}</option>
                        ))}
                      </select>
                    </div>
                    ) : null}
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2 text-body">Tell Us About Your Project *</label>
                    <textarea
                      name="message"
                      required
                      rows={5}
                      value={formData.message}
                      onChange={handleChange}
                      className="w-full px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-cobalt-focus transition-all resize-none text-foreground placeholder:text-muted-foreground"
                      style={inputStyle}
                      placeholder="What are you looking to build?"
                    />
                  </div>
                  <input type="hidden" name="startedAt" value={String(startedAt)} />
                  <Honeypot value={websiteHoneypot} onChange={setWebsiteHoneypot} />
                  <div>
                    <TurnstileWidget
                      onVerify={(token) => setTurnstileToken(token)}
                      onExpire={() => setTurnstileToken(null)}
                      onError={() => setTurnstileToken(null)}
                    />
                  </div>
                  {submitError ? (
                    <p
                      ref={errorRef}
                      tabIndex={-1}
                      className="text-base md:text-sm mt-2 text-body"
                    >
                      {submitError}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    disabled={isSubmitting || turnstileToken === null}
                    className="bg-cobalt-gradient w-full rounded-xl px-8 py-4 text-base font-semibold text-white shadow-cobalt disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Sending...
                      </>
                    ) : (
                      <>
                        Send Message
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                        </svg>
                      </>
                    )}
                  </button>
                  <p className="text-xs text-center text-meta">
                    By submitting this form, you agree to our{' '}
                    <Link href="/privacy" className="link-ui">Privacy Policy</Link>
                    {' '}and{' '}
                    <Link href="/terms" className="link-ui">Terms of Service</Link>.
                  </p>
                </form>
              </Card>
            </motion.div>
      </div>
    </div>
      </Section>

      <SectionDivider />
    </div>
  )
}
