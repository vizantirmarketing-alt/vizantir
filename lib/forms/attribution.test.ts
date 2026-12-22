import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import { ATTRIBUTION_STORAGE_KEY, captureClientAttribution } from './attribution'

const ORIGIN = 'https://www.vizantir.com'
const g = globalThis as Record<string, unknown>

function browserAt(path: string, referrer = '') {
  const store = new Map<string, string>()
  const url = new URL(path, ORIGIN)
  g.window = { location: { origin: url.origin, pathname: url.pathname, search: url.search } }
  g.document = { referrer }
  g.sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  }
  return {
    store,
    goTo(next: string) {
      const u = new URL(next, ORIGIN)
      g.window = { location: { origin: u.origin, pathname: u.pathname, search: u.search } }
    },
  }
}

afterEach(() => {
  delete g.window
  delete g.document
  delete g.sessionStorage
})

test('nothing is captured or stored on a private route', () => {
  for (const path of ['/r/abc123token', '/intel/prospects', '/studio', '/admin', '/schema-debug/x']) {
    const { store } = browserAt(path, 'https://mail.example.com/')
    const captured = captureClientAttribution()
    assert.equal(captured.landing_page, null, path)
    assert.equal(store.has(ATTRIBUTION_STORAGE_KEY), false, path)
  }
})

test('a visit that starts on a private route records its first public page', () => {
  const browser = browserAt('/r/abc123token', 'https://mail.example.com/')
  captureClientAttribution()
  browser.goTo('/services?utm_source=newsletter&ref=x')
  const captured = captureClientAttribution()
  assert.equal(captured.landing_page, '/services?utm_source=newsletter')
  assert.equal(captured.referrer, 'https://mail.example.com/')
  assert.equal(captured.utm_source, 'newsletter')
  const stored = JSON.parse(browser.store.get(ATTRIBUTION_STORAGE_KEY) ?? '{}')
  assert.equal(stored.landing_page, '/services?utm_source=newsletter')
  assert.equal(JSON.stringify(stored).includes('/r/'), false)
})

test('a private page on this site is not recorded as the referrer', () => {
  const { store } = browserAt('/services', `${ORIGIN}/r/abc123token`)
  const captured = captureClientAttribution()
  assert.equal(captured.landing_page, '/services')
  assert.equal(captured.referrer, null)
  assert.equal((store.get(ATTRIBUTION_STORAGE_KEY) ?? '').includes('/r/'), false)
})

test('the first public capture is kept for the rest of the tab', () => {
  const browser = browserAt('/', 'https://www.google.com/')
  captureClientAttribution()
  browser.goTo('/contact')
  const captured = captureClientAttribution()
  assert.equal(captured.landing_page, '/')
  assert.equal(captured.referrer, 'https://www.google.com/')
})
