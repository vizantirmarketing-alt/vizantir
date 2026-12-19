import { Metadata } from 'next'
import LasVegasWebDesignClient from './LasVegasWebDesignClient'
import { LasVegasPageSchema } from './_schema'
import { getProjectTier } from '@/data/pricing'

const META_TITLE = 'Las Vegas Web Design Studio: Custom Next.js Sites | Vizantir'
const META_DESCRIPTION =
  `Custom Next.js web design for Las Vegas, Henderson, Summerlin, and Paradise. Fixed-scope projects from ${getProjectTier('essentials').price}. Built by a local studio.`

export const metadata: Metadata = {
  title: {
    absolute: META_TITLE,
  },
  description: META_DESCRIPTION,
  keywords: [
    'las vegas web design',
    'henderson web design',
    'summerlin web design',
    'southern nevada web design',
    'next.js las vegas',
  ],
  alternates: {
    canonical: 'https://www.vizantir.com/las-vegas-web-design',
  },
  openGraph: {
    type: 'website',
    url: 'https://www.vizantir.com/las-vegas-web-design',
    siteName: 'Vizantir',
    locale: 'en_US',
    title: 'Las Vegas Web Design Studio: Custom Next.js Websites',
    description:
      'Custom Next.js web design for Las Vegas businesses. Fixed-scope builds from a local studio serving Henderson, Summerlin, and Paradise.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Vizantir – Las Vegas Web Design Studio',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: META_TITLE,
    description: META_DESCRIPTION,
    images: ['/og-image.png'],
  },
  other: {
    'og:locality': 'Las Vegas',
    'og:region': 'Nevada',
    'og:postal_code': '89139',
    'og:street_address': 'Las Vegas, NV',
    'og:country_name': 'United States',
    'og:phone_number': '+17022890758',
    'place:location:latitude': '36.0395',
    'place:location:longitude': '-115.2511',
    'geo.region': 'US-NV',
    'geo.placename': 'Las Vegas',
    'geo.position': '36.0395;-115.2511',
    ICBM: '36.0395, -115.2511',
  },
}

export default function LasVegasWebDesignPage() {
  return (
    <>
      <LasVegasPageSchema />
      <LasVegasWebDesignClient />
    </>
  )
}
