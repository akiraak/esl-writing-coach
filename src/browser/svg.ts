/** 街のアイコン用。固定の SVG を XML として読み、形が壊れていれば知らせる。 */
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
