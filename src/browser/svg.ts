/**
 * 街の絵（`src/shared/diorama.ts` が作る SVG の文字列）を DOM にする。文字列は XML として読むので、形が壊れていれば気付ける。
 * 外から来る文字は、文字列を作るときに逃がしてある（`diorama-parts.ts` の `escapeText`）。
 */
export function svgNode(width: number, height: number, body: string, label = ''): SVGSVGElement {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${body}</svg>`,
    'image/svg+xml',
  )
  if (doc.querySelector('parsererror') !== null) throw new Error('SVG parse error')
  const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement
  if (label === '') svg.setAttribute('aria-hidden', 'true')
  else {
    svg.setAttribute('role', 'group')
    svg.setAttribute('aria-label', label)
  }
  return svg
}
