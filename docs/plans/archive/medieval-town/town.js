const $ = selector => document.querySelector(selector)
const medieval = [
  { art: 'mill', smooth: [[622, 236], [700, 372], [1174, 323]], people: [[630, 246], [705, 382], [1171, 335]] },
  { art: 'keep', smooth: [[711, 878], [386, 637], [794, 752]], people: [[725, 905], [395, 660], [786, 768]] },
  { art: 'harbor', smooth: [[484, 290], [1157, 428], [1069, 425]], people: [[502, 305], [1143, 441], [1074, 435]] },
]
const modern = [
  { art: 'homes', title: '桜の住宅街', heads: [[574, 323], [835, 317], [1120, 323]] },
  { art: 'cafe', title: '水辺のカフェ通り', heads: [[624, 497], [812, 490], [1020, 496]] },
  { art: 'park', title: '森の図書館公園', heads: [[583, 327], [833, 315], [1100, 320]] },
]
const versions = {
  modern: modern.map(place => '#' + place.art),
  smooth: ['#a', '#b', '#c'],
  pixel: ['#pixel-a', '#pixel-b', '#pixel-c'],
}
const people = [
  ['Mia', 'この国に来たばかりの人', 'Should towns offer free language classes?', '町は無料の語学教室を開くべきですか？'],
  ['Leo', 'お金に余裕のない大学生', 'Should college students work part-time?', '大学生はアルバイトをするべきですか？'],
  ['Sam', '夜に働く看護師', 'Should buses run all night?', 'バスは夜通し運行するべきですか？'],
]
// B は 3 人のカードを並べる。「また今度」で、その人の次のお題に替える。
const cafeTopics = [
  [['Is cooking at home better than eating out?', '自炊は外食より良いですか？'], people[0].slice(2)],
  [people[1].slice(2), ['Should textbooks be free for college students?', '大学の教科書は無料にするべきですか？']],
  [people[2].slice(2), ['Is it healthy to drink coffee every day?', 'コーヒーを毎日飲むのは健康に良いですか？']],
]
const tabs = [...document.querySelectorAll('nav a')]
const game = $('#game')
const version = $('#version')
const modal = $('#game dialog')
let town = 0
let guest = 0

function selectGuest(i) {
  guest = i
  const [name, life, english, ja] = people[i]
  $('#name').textContent = name
  $('#life').textContent = life
  $('#question').textContent = english
  $('#translation').textContent = ja
  $('.portrait').style.backgroundPositionX = i * 50 + '%'
  for (const list of [$('#markers'), $('#roster')]) {
    Array.from(list.children).forEach((el, index) => el.setAttribute('aria-pressed', i === index))
  }
}

function addCard(i, pin) {
  const [name, life] = people[i]
  let turn = 0
  const card = document.createElement('article')
  card.setAttribute('aria-label', name)
  card.innerHTML = '<span class="face"></span><div class="who"><b></b><span></span></div><button class="later">また今度</button>' +
    '<h3 lang="en" aria-live="polite"></h3><p></p><button class="build"><svg aria-hidden="true"><use href="#cottage"/></svg>家を建てる</button>'
  card.querySelector('.who b').textContent = name
  card.querySelector('.who span').textContent = life
  const show = () => {
    const [english, ja] = cafeTopics[i][turn]
    card.querySelector('h3').textContent = english
    card.querySelector('p').textContent = ja
  }
  card.querySelector('.later').onclick = () => {
    turn = (turn + 1) % cafeTopics[i].length
    show()
  }
  card.querySelector('.build').onclick = () => showSizes(cafeTopics[i][turn][0], i)
  // 広場の人とカードは、片方に重ねるともう片方も目立つ。
  const mark = on => {
    if (!game.classList.contains('cafe')) return
    card.classList.toggle('on', on)
    pin.setAttribute('aria-pressed', on)
  }
  for (const el of [card, pin]) {
    el.addEventListener('mouseenter', () => mark(true))
    el.addEventListener('mouseleave', () => mark(false))
    el.addEventListener('focusin', () => mark(true))
    el.addEventListener('focusout', () => mark(false))
  }
  show()
  $('.guests').append(card)
}

people.forEach(([name, life], i) => {
  const pin = document.createElement('button')
  pin.setAttribute('aria-label', name + ' のお題')
  pin.innerHTML = '<svg aria-hidden="true"><use href="#cursor"/></svg>'
  const row = document.createElement('button')
  row.innerHTML = '<span class="portrait"></span><b></b><small></small>'
  row.firstChild.style.backgroundPositionX = i * 50 + '%'
  row.querySelector('b').textContent = name
  row.querySelector('small').textContent = life
  row.onclick = () => selectGuest(i)
  pin.onclick = () => {
    if (game.classList.contains('cafe')) $('.guests').children[i].querySelector('.build').focus()
    else selectGuest(i)
  }
  $('#markers').append(pin)
  addCard(i, pin)
  $('#roster').append(row)
  $('#reader').add(new Option(name, i))
})

function changeTown() {
  modal.close()
  $('.house-preview').close()
  const mode = Object.keys(versions).find(key => versions[key].includes(location.hash)) ?? 'modern'
  version.value = mode
  const hashes = versions[mode]
  town = hashes.includes(location.hash) ? hashes.indexOf(location.hash) : 1
  const present = mode === 'modern'
  const pixel = mode === 'pixel'
  document.body.classList.toggle('modern', present)
  document.body.classList.toggle('smooth', !pixel)
  const titles = present ? modern.map(place => place.title) : ['水車の村', '王都の広場', '月夜の港町']
  tabs.forEach((tab, index) => {
    tab.href = hashes[index]
    tab.lastChild.textContent = titles[index]
    tab.setAttribute('aria-current', town === index ? 'page' : 'false')
  })
  const { art, heads, people: sprites, smooth } = (present ? modern : medieval)[town]
  const coords = present ? heads : pixel ? sprites : smooth
  game.className = present ? 'mill ' + art : art
  $('#words').textContent = art === 'cafe' ? '419' : '826'
  $('#scene').src = art === 'cafe' ? '../essay-town/cafe/street.png' : (pixel ? '' : mode + '/') + art + '.png'
  $('#scene').alt = titles[town]
  const rounded = { '#home': '#cottage', '#cottage': '#cottage', '#quill': present ? '#pencil' : '#feather', '#cursor': '#pin' }
  for (const icon of document.querySelectorAll('use')) {
    const original = icon.dataset.original ??= icon.getAttribute('href')
    icon.setAttribute('href', pixel ? original : rounded[original])
  }
  // マーカーは原画上の頭の位置に合わせる。
  const [w, h] = art === 'keep' ? [1254, 1254] : [1672, 941]
  coords.forEach(([x, y], i) => {
    const pin = $('#markers').children[i]
    pin.style.left = x / w * 100 + '%'
    pin.style.top = y / h * 100 + '%'
  })
  selectGuest(guest)
  if (art === 'cafe') for (const pin of $('#markers').children) pin.setAttribute('aria-pressed', false)
  fit()
}

function fit() {
  const scale = Math.min($('main').clientWidth / game.offsetWidth, $('main').clientHeight / game.offsetHeight)
  game.style.transform = 'scale(' + scale + ')'
}
version.onchange = () => {
  location.hash = versions[version.value][town]
  version.blur()
}
$('#view').onclick = () => {
  const plain = document.body.classList.toggle('plain')
  $('#view').setAttribute('aria-pressed', plain)
  $('#view').textContent = plain ? '画面に戻す' : '背景のみ'
  fit()
}
window.addEventListener('resize', fit)
window.addEventListener('hashchange', changeTown)
window.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.target === version || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const next = tabs[(town + (e.key === 'ArrowRight' ? 1 : 2)) % 3]
    location.hash = next.hash
    if (document.activeElement.matches('nav a')) next.focus()
  }
})
$('#later').onclick = () => selectGuest((guest + 1) % people.length)

function showSizes(topic, reader) {
  $('#step').textContent = 'どの大きさの家を建てる？'
  $('#custom').hidden = true
  $('#sizes').hidden = false
  $('#writing').hidden = true
  $('#opinion').value = ''
  $('#chosen').textContent = people[reader][0] + '　' + topic
  for (const el of $('.choices').children) el.setAttribute('aria-pressed', false)
  modal.showModal()
}
$('#build').onclick = () => showSizes(people[guest][2], guest)
$('#own').onclick = () => {
  $('#step').textContent = '自分のお題で建てる'
  $('#custom').hidden = false
  $('#sizes').hidden = true
  $('#reader').value = guest
  modal.showModal()
  $('#topic').focus()
}
$('#custom button').onclick = () => {
  const topic = $('#topic')
  topic.value = topic.value.trim()
  if (topic.reportValidity()) showSizes(topic.value, $('#reader').value)
}
$('#topic').onkeydown = e => {
  if (!e.isComposing && e.key === 'Enter') $('#custom button').click()
}
for (const button of $('.choices').children) {
  button.onclick = () => {
    for (const el of $('.choices').children) el.setAttribute('aria-pressed', el === button)
    $('#writing').hidden = false
    $('#opinion').focus()
  }
}
$('#close').onclick = () => modal.close()
changeTown()
