import { WebGLRenderer, type WebGLRendererParameters } from 'three'

/**
 * Creates a WebGL renderer, or returns null when the browser cannot provide a
 * WebGL context (hardware acceleration off, a blocklisted GPU, some remote or
 * headless browsers). The decorative hero canvases skip rendering in that case.
 * Letting the constructor throw inside a React effect would otherwise replace
 * the whole page with the Next.js error screen.
 */
export function createWebGLRenderer(parameters: WebGLRendererParameters): WebGLRenderer | null {
  try {
    return new WebGLRenderer(parameters)
  } catch {
    return null
  }
}
