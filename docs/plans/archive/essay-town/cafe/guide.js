// 資料の移動と、PC 画面に合わせた縮尺を扱う。
const pages = [...document.querySelectorAll('.page')]
const links = [...document.querySelectorAll('nav a')].slice(1)
let current = 0

function resize() {
  const scale = Math.max(.71, Math.min(1, (innerWidth - 56) / 1280, (innerHeight - 132) / 815))
  document.documentElement.style.setProperty('--zoom', scale)
  highlight()
}
function highlight() {
  current = Math.max(0, pages.findLastIndex(page => page.getBoundingClientRect().top < innerHeight * .4))
  links.forEach((link, i) => {
    if (i === current) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  })
}
window.addEventListener('scroll', highlight, { passive: true })
window.addEventListener('resize', resize)
window.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]')) return
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
  const next = links[current + (event.key === 'ArrowRight' ? 1 : -1)]
  if (next) {
    event.preventDefault()
    next.click()
  }
})
resize()
