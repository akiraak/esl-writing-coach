import { hasJapanese } from '../../shared/counting.js'
import {
  MAX_PRACTICE_ANSWER,
  needsStock,
  nextPractice,
  PRACTICE_KINDS,
  PRACTICE_TAGS,
  type PracticeKind,
  type PracticeQuestion,
  practicePhrases,
  shapeOf,
  targetsOf,
} from '../../shared/practice.js'
import { routeHash } from '../../shared/route.js'
import {
  createPractice,
  deletePractice,
  readPractice,
  reviewPractice,
  savePracticeAnswer,
} from '../api.js'
import { h, replace } from '../dom.js'
import { getLang, t } from '../i18n.js'
import { ROLE_KEY } from '../role-list.js'
import { errorBox, errorText, fixLine, formatDate, header } from '../ui.js'
import { STATIC_VIEW, type View } from '../view.js'

/**
 * パーツの練習（`docs/plans/archive/parts-practice.md`）。
 *
 * - `#/practice` = 種類のカードと今までに書いたお題、`#/practice/<番号>` = お題
 * - お題は AI が作る。まだ書いていないお題があればそれを出し、無ければ作るのを待つ。
 *   まだ書いていないお題を開いたら、次の 1 つを裏で作っておく（`needsStock`）
 * - 答えは「お手本と比べる」「AI に見てもらう」を押したときに保存する。押す前の書きかけはブラウザに覚える
 */

const questionHash = (id: number) => routeHash({ name: 'practice-question', id })

/** 種類の色（抜く所の役割の色）。 */
function kindColor(kind: PracticeKind): string {
  const target = targetsOf(kind)[0]
  const role = target && shapeOf(kind)[target.paragraph]?.[target.sentence]
  return ROLE_KEY[role ?? 'topic']
}

/** その種類の次のお題（まだ書いていないもの。無ければ作る）。 */
async function obtainNext(
  kind: PracticeKind,
  except: number | null = null,
): Promise<PracticeQuestion> {
  const { questions } = await readPractice()
  return nextPractice(questions, kind, except) ?? (await createPractice(kind))
}

const draftKey = (id: number) => `esl-writing.practice.${id}`

function loadDraft(id: number): string | null {
  try {
    return localStorage.getItem(draftKey(id))
  } catch {
    return null
  }
}

/** 書きかけを覚える（null なら消す）。 */
function storeDraft(id: number, text: string | null): void {
  try {
    if (text === null) localStorage.removeItem(draftKey(id))
    else localStorage.setItem(draftKey(id), text)
  } catch {
    // 覚えられなくても、この画面を開いている間は書ける
  }
}

function verdict(ok: boolean): HTMLElement {
  return h(
    'span',
    { class: `pr-verdict ${ok ? 'ok' : 'ng'}` },
    ok ? t().practice.ok : t().practice.notYet,
  )
}

function crumb(...rest: (Node | string)[]): HTMLElement {
  return h('span', { class: 'crumb' }, '／ ', ...rest)
}

export function renderPractice(app: HTMLElement): View {
  const m = t().practice
  let alive = true
  const body = h('div', {}, h('p', { class: 'muted' }, t().loading))
  replace(
    app,
    header([crumb(h('b', {}, t().header.practice))]),
    h(
      'main',
      { class: 'gpage' },
      h(
        'div',
        { class: 'gin' },
        h('h1', {}, m.title),
        h('p', { class: 'muted rv-lead' }, m.lead),
        body,
      ),
    ),
  )

  function draw(questions: readonly PracticeQuestion[], aiConfigured: boolean): void {
    const message = h('p', { class: 'error pr-message' })
    const status = h('p', { class: 'muted pr-message' })
    const buttons: HTMLButtonElement[] = []
    const answered = questions.filter((q) => q.answer !== null)
    const cards = PRACTICE_KINDS.map((kind) => {
      const button = h('button', { class: 'btn pri', type: 'button' }, m.start)
      // AI が使えなくても、作り置きがあれば練習できる
      button.disabled = !aiConfigured && nextPractice(questions, kind) === null
      const usable = !button.disabled
      if (usable) buttons.push(button)
      button.addEventListener('click', async () => {
        for (const b of buttons) b.disabled = true
        replace(message)
        replace(status, nextPractice(questions, kind) === null ? m.creating : t().loading)
        try {
          const next = await obtainNext(kind)
          if (alive) location.hash = questionHash(next.id)
        } catch (e) {
          replace(message, m.createFailed(errorText(e)))
          replace(status)
          for (const b of buttons) b.disabled = false
        }
      })
      return h(
        'div',
        { class: `part p-${kindColor(kind)} pr-kind` },
        h('h3', {}, m.kinds[kind].name),
        h('p', {}, m.kinds[kind].desc),
        h(
          'div',
          { class: 'pr-kind-foot' },
          h('small', { class: 'muted' }, m.done(answered.filter((q) => q.kind === kind).length)),
          button,
        ),
      )
    })
    replace(
      body,
      aiConfigured ? null : h('p', { class: 'muted' }, m.noAi),
      h('div', { class: 'pr-kinds' }, ...cards),
      status,
      message,
      h(
        'section',
        { class: 'rv-section' },
        h('h2', {}, m.history),
        answered.length === 0
          ? h('p', { class: 'muted' }, m.noHistory)
          : h(
              'ul',
              { class: 'pr-history' },
              ...answered
                .toSorted((a, b) => (b.answeredAt ?? '').localeCompare(a.answeredAt ?? ''))
                .map((q) =>
                  h(
                    'li',
                    {},
                    h('span', { class: `chip c-${kindColor(q.kind)}` }, m.kinds[q.kind].name),
                    h('a', { href: questionHash(q.id), lang: 'en' }, q.theme),
                    q.review === null ? null : verdict(q.review.ok),
                    h('small', { class: 'muted' }, formatDate(q.answeredAt ?? q.createdAt)),
                  ),
                ),
            ),
      ),
    )
  }

  readPractice().then(
    (state) => draw(state.questions, state.aiConfigured),
    (e: unknown) => replace(body, errorBox(e)),
  )
  return {
    ...STATIC_VIEW,
    dispose() {
      alive = false
    },
  }
}

/** 文章（抜く所は枠だけ）。 */
function passage(q: PracticeQuestion): HTMLElement {
  const m = t().practice
  return h(
    'section',
    { class: 'pr-passage' },
    h('h1', { lang: 'en' }, q.theme),
    ...q.paragraphs.map((sentences, p) =>
      h(
        'div',
        { class: 'pr-paragraph' },
        q.paragraphs.length > 1 ? h('small', { class: 'muted' }, m.paragraph(p + 1)) : null,
        ...sentences.map((s, i) => {
          const blank = p === q.target.paragraph && i === q.target.sentence
          return h(
            'div',
            { class: `pr-sentence p-${ROLE_KEY[s.role]}${blank ? ' blank' : ''}` },
            h('span', { class: `chip c-${ROLE_KEY[s.role]}` }, PRACTICE_TAGS[i]),
            blank ? h('p', {}, m.blank) : h('p', { lang: 'en' }, s.text),
          )
        }),
      ),
    ),
  )
}

export function renderPracticeQuestion(app: HTMLElement, id: number): View {
  const m = t().practice
  let alive = true
  const body = h('div', {}, h('p', { class: 'muted' }, t().loading))
  replace(
    app,
    header([crumb(h('a', { href: '#/practice' }, t().header.practice))]),
    h('main', { class: 'gpage' }, h('div', { class: 'pr-wrap' }, body)),
  )

  function draw(initial: PracticeQuestion, aiConfigured: boolean): void {
    let question = initial
    let comparing = false
    let busy: 'compare' | 'review' | 'next' | null = null
    let error = ''
    const { kind } = question

    const input = h('textarea', {
      class: 'pr-input',
      lang: 'en',
      rows: 4,
      maxlength: MAX_PRACTICE_ANSWER,
      spellcheck: 'false',
      'aria-label': m.answer,
    })
    input.value = loadDraft(id) ?? question.answer ?? ''
    const warn = h('p', { class: 'draft-warn' })
    const compare = h('button', { class: 'btn', type: 'button' }, m.compare)
    const review = h('button', { class: 'btn pri', type: 'button' }, m.review)
    const next = h('button', { class: 'btn', type: 'button' })
    const message = h('p', { class: 'error pr-message' })
    const status = h('p', { class: 'muted pr-message' })
    const stale = h('p', { class: 'ai-stale' })
    const modelBox = h('div', { class: 'pr-result' })
    const reviewBox = h('div', { class: 'pr-result' })
    const text = () => input.value.trim()

    function sync(): void {
      const locked = busy !== null || text() === ''
      compare.disabled = locked
      review.disabled = locked || !aiConfigured
      next.disabled = busy !== null
      // 答えを待つ間に書き換えると、どの文を見てもらったのか分からなくなる
      input.readOnly = busy !== null
      replace(review, busy === 'review' ? m.reviewing : m.review)
      replace(next, question.answer === null ? m.another : m.next)
      replace(warn, hasJapanese(input.value) ? m.japanese : '')
      replace(message, error)
      replace(status, busy === 'next' ? m.creating : aiConfigured ? m.sends : t().ai.notConfigured)
      replace(stale, question.review !== null && question.review.answer !== text() ? m.stale : '')
    }

    function drawResults(): void {
      const model = question.paragraphs[question.target.paragraph]?.[question.target.sentence]
      modelBox.hidden = !comparing
      replace(
        modelBox,
        h('h3', {}, m.yours),
        h('p', { class: 'pr-en', lang: 'en' }, question.answer ?? ''),
        h('h3', {}, m.model),
        h('p', { class: 'pr-en sample', lang: 'en' }, model?.text ?? ''),
        h('h3', {}, m.check),
        h('p', {}, m.kinds[kind].check),
      )
      const r = question.review
      reviewBox.hidden = r === null
      if (r === null) return
      replace(
        reviewBox,
        h('div', {}, verdict(r.ok)),
        stale,
        h('p', { lang: 'ja' }, r.comment),
        r.findings.length === 0
          ? null
          : h(
              'ol',
              { class: 'findings' },
              ...r.findings.map((f) =>
                h(
                  'li',
                  {},
                  f.quote === '' ? null : h('q', { lang: 'en' }, f.quote),
                  h('p', { lang: 'ja' }, f.hint),
                  fixLine(f.fix),
                ),
              ),
            ),
      )
    }

    async function run(action: 'compare' | 'review' | 'next', work: () => Promise<void>) {
      if (busy !== null) return
      busy = action
      error = ''
      sync()
      try {
        await work()
      } catch (e) {
        error = action === 'next' ? m.createFailed(errorText(e)) : m.failed(errorText(e))
      } finally {
        busy = null
        drawResults()
        sync()
      }
    }

    input.addEventListener('input', () => {
      storeDraft(id, text() === (question.answer ?? '') ? null : input.value)
      sync()
    })
    compare.addEventListener('click', () =>
      run('compare', async () => {
        question = await savePracticeAnswer(id, text())
        storeDraft(id, null)
        comparing = true
      }),
    )
    review.addEventListener('click', () =>
      run('review', async () => {
        question = await reviewPractice(id, text())
        storeDraft(id, null)
      }),
    )
    next.addEventListener('click', () =>
      run('next', async () => {
        const following = await obtainNext(kind, id)
        // まだ書いていなければ「別のお題にする」。次が用意できてから消す
        if (question.answer === null) {
          await deletePractice(id)
          storeDraft(id, null)
        }
        if (alive) location.hash = questionHash(following.id)
      }),
    )

    drawResults()
    sync()
    replace(
      body,
      h(
        'div',
        { class: 'pr-page' },
        passage(question),
        h(
          'section',
          { class: 'pr-work' },
          h(
            'h2',
            {},
            h('span', { class: `chip c-${kindColor(kind)}` }, m.kinds[kind].name),
            h('small', { class: 'muted' }, m.kinds[kind].desc),
          ),
          input,
          warn,
          h('div', { class: 'pr-actions' }, review, compare, h('span', { class: 'sp' }), next),
          status,
          message,
          reviewBox,
          modelBox,
          h(
            'details',
            { class: 'pr-fold' },
            h('summary', {}, m.hint),
            h('p', { lang: 'ja' }, question.hint),
          ),
          h(
            'details',
            { class: 'pr-fold' },
            h('summary', {}, m.phrases),
            ...practicePhrases(kind).map((group) =>
              h(
                'div',
                { class: 'phrases', title: group.title[getLang()] },
                ...group.phrases.map((phrase) =>
                  h(
                    'span',
                    { class: 'phrase' },
                    h('code', { lang: 'en' }, phrase.en),
                    h('small', { lang: 'ja' }, phrase.ja),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    )
    input.focus()
  }

  readPractice().then(
    ({ questions, aiConfigured }) => {
      const question = questions.find((q) => q.id === id)
      if (question === undefined) {
        replace(body, h('p', {}, m.missing), h('a', { href: '#/practice' }, m.toList))
        return
      }
      draw(question, aiConfigured)
      // 次のお題で待たないように 1 つだけ作っておく。失敗しても、次へ進むときにもう一度作る
      if (alive && aiConfigured && needsStock(questions, question)) {
        createPractice(question.kind).catch(() => {})
      }
    },
    (e: unknown) => replace(body, errorBox(e)),
  )
  return {
    ...STATIC_VIEW,
    dispose() {
      alive = false
    },
  }
}
