import { describe, expect, mock, test } from 'claude-code/testing'

import { grew, lost } from '../hooks/fix'
import { cell, CONTEXT, GREEN, left, LIMIT, line, RED, ring, share, stretches, YELLOW } from '../hooks/gauge'
import { ask, clean, parts } from '../hooks/master'

const BAND = {
  plugin: 'prompt-bar',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 9 },
    view: {},
  },
} as const
const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const MINUTE = 60_000

type World = {
  draft: string
  calls: { model: string; prompt: string; system: string }[]
  toasts: string[]
  copied: string[]
  logs: string[]
  usage: Record<string, unknown>
  answer: () => unknown
  store: Record<string, unknown>
  release: string
  asked: string[]
}

// Stands for the engine: the session's numbers, the prompt box and the model.
function world(on: Parameters<Parameters<typeof test>[1] & ((...a: any[]) => unknown)>[1], over: Partial<World> = {}): World {
  const w: World = {
    draft: 'make a landing page',
    calls: [],
    toasts: [],
    copied: [],
    logs: [],
    usage: {
      startedAt: 0,
      context: { tokens: 24_000, window: 200_000, percent: 12 },
      rateLimits: [
        { kind: 'five_hour', percentUsed: 73.5 },
        { kind: 'seven_day', percentUsed: 95 },
      ],
      promptCache: { isWarm: true, expiresAt: 53 * MINUTE, ttl: '1h' },
    },
    answer: () => ({ isAnswered: true, text: 'Build an outstanding landing page.', usage: {} }),
    store: {},
    release: 'v0.4.0',
    asked: [],
    ...over,
  }
  const hook = on as any
  hook('session.usage', () => ({ value: w.usage }))
  hook('session.messages', () => ({ value: [{ role: 'user', text: 'It is for my bakery', toolUses: [] }] }))
  hook('prompt.read', () => ({ value: { text: w.draft, cursor: w.draft.length } }))
  hook('prompt.fill', (_: unknown, e: { text: string }) => {
    w.draft = e.text
    return { isFilled: true }
  })
  hook('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  hook('model.complete', async (_: unknown, e: any) => {
    w.calls.push(e)
    return { value: await w.answer() }
  })
  hook('ui.toast', (_: unknown, e: { text: string }) => {
    w.toasts.push(e.text)
    return { value: undefined }
  })
  hook('ui.copy', (_: unknown, e: { text: string }) => {
    w.copied.push(e.text)
    return { value: { isCopied: true } }
  })
  hook('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  hook('ui.log', (_: unknown, e: { text: string }) => {
    w.logs.push(e.text)
    return { value: undefined }
  })
  mock.store(on, w.store)
  mock.env(on, {})
  // The release on GitHub and this copy's own manifest.
  hook('http.fetch', (_: unknown, e: { url: string }) => {
    w.asked.push(e.url)
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify({ tag_name: w.release }) } }
  })
  hook('fs.read', () => ({ value: JSON.stringify({ version: '0.4.0' }) }))
  return w
}

const BESIDE = {
  plugin: 'prompt-bar',
  component: 'BesidePrompt',
  props: { maxColumns: 14, floatRows: 14, floatColumns: 100, isWorking: false, view: {} },
} as const
// Which Undo is lit: the white square in the app, the arrow at full strength elsewhere.
const lit = async (ui: any) => {
  const undos = (await ui.findAll({ type: 'Button' })).filter((one: any) => one.key.startsWith('undo-'))
  const pictures = (await ui.findAll({ type: 'Svg' })).filter((one: any) => /ndo/.test(JSON.stringify(one)))
  if (pictures.length === 0) return undos.filter((one: any) => !one.props.dimColor).map((one: any) => one.key)
  return undos.filter((_: unknown, i: number) => JSON.stringify(pictures[i]).includes('#f4f4f4')).map((one: any) => one.key)
}

const words = async (ui: any) => {
  const all = await Promise.all([/context/, /5h/, /7d/, /cache/].map(text => ui.find({ type: 'Text', text })))
  return all.map((one: any) => one?.text)
}

for (const surface of SURFACES) {
  describe(surface, () => {
    test('shows the session numbers and calls no model', async ($, on) => {
      const clock = mock.clock(on)
      const w = world(on)
      await $.session.start({ cwd: '/', surface, isInteractive: true })
      const ui = await $.ui.mount({ ...BAND, surface })
      expect(await words(ui)).toEqual(['12% context', '74% 5h', '95% 7d', 'warm 53m cache'])
      await clock.advance(10 * MINUTE)
      expect((await words(ui))[3]).toBe('warm 43m cache')
      await clock.advance(43 * MINUTE)
      expect((await words(ui))[3]).toBe('cold cache')
      expect(w.calls.length).toBe(0)
      await ui.unmount()
    })

    test('a fresh session has no numbers yet', async ($, on) => {
      mock.clock(on)
      world(on, { usage: { startedAt: 0, context: { window: 200_000 }, rateLimits: [] } })
      const ui = await $.ui.mount({ ...BAND, surface })
      expect(await words(ui)).toEqual(['– context', '– 5h', '– 7d', 'cold cache'])
      await ui.unmount()
    })

    test('Master prompt rewrites the draft in the box, Undo brings it back', async ($, on) => {
      mock.clock(on)
      const w = world(on)
      const ui = await $.ui.mount({ ...BAND, surface })
      expect(await lit(ui)).toEqual([])
      await ui.press({ key: 'master' })
      expect(w.calls.length).toBe(1)
      expect(w.calls[0]!.model).toBe('opus')
      expect(w.calls[0]!.prompt).toContain('make a landing page')
      expect(w.calls[0]!.prompt).toContain('It is for my bakery')
      expect(w.draft).toBe('Build an outstanding landing page.')
      expect(await lit(ui)).toEqual(['undo-master'])
      await ui.press({ key: 'undo-master' })
      expect(w.draft).toBe('make a landing page')
      expect(w.calls.length).toBe(1)
      await ui.unmount()
    })

    test('Fix Text tidies the draft with the small model and sends only the draft', async ($, on) => {
      mock.clock(on)
      const w = world(on, { draft: 'fix teh menu and make the button 20px', answer: () => ({ isAnswered: true, text: '1. Fix the menu.\n2. Make the button 20px.', usage: {} }) })
      const ui = await $.ui.mount({ ...BAND, surface })
      const buttons = (await ui.findAll({ type: 'Button' })).map((one: any) => one.key).filter((key: string) => !key.startsWith('undo-'))
      expect(buttons.indexOf('fix')).toBe(buttons.indexOf('master') - 1)
      expect((await ui.find({ key: 'fix' }))?.text).toContain('Fix Text')
      await ui.press({ key: 'fix' })
      expect(w.calls.length).toBe(1)
      expect(w.calls[0]!.model).toBe('sonnet')
      expect(w.calls[0]!.prompt).not.toContain('bakery')
      expect(w.draft).toBe('1. Fix the menu.\n2. Make the button 20px.')
      await ui.unmount()
    })

    test('Undo goes back one press at a time', async ($, on) => {
      mock.clock(on)
      const w = world(on, { draft: 'teh page' })
      const ui = await $.ui.mount({ ...BAND, surface })
      w.answer = () => ({ isAnswered: true, text: 'The page.', usage: {} })
      await ui.press({ key: 'fix' })
      w.answer = () => ({ isAnswered: true, text: 'Build an excellent page.', usage: {} })
      await ui.press({ key: 'master' })
      expect(w.draft).toBe('Build an excellent page.')
      expect(await lit(ui)).toEqual(['undo-master'])
      await ui.press({ key: 'undo-master' })
      expect(w.draft).toBe('The page.')
      expect(await lit(ui)).toEqual(['undo-fix'])
      await ui.press({ key: 'undo-fix' })
      expect(w.draft).toBe('teh page')
      expect(await lit(ui)).toEqual([])
      await ui.unmount()
    })

    test('each button has its own Undo, and outside the terminal nothing moves when it lights up', async ($, on) => {
      mock.clock(on)
      const w = world(on, { draft: 'teh page', answer: () => ({ isAnswered: true, text: 'The page.', usage: {} }) })
      const ui = await $.ui.mount({ ...BAND, surface })
      const buttons = async () => (await ui.findAll({ type: 'Button' })) as any[]
      const keys = async () => (await buttons()).map(one => one.key).filter(key => key !== 'fold')
      const all = ['undo-fix', 'fix', 'undo-master', 'master']
      // Only the terminal hides an Undo that cannot act.
      const isTerminal = surface === 'terminal'
      expect(await keys()).toEqual(isTerminal ? ['fix', 'master'] : all)
      if (!isTerminal) {
        await ui.press({ key: 'undo-fix' })
        await ui.press({ key: 'undo-master' })
        expect(w.draft).toBe('teh page')
      }
      await ui.press({ key: 'fix' })
      expect(w.draft).toBe('The page.')
      expect(await keys()).toEqual(isTerminal ? ['undo-fix', 'fix', 'master'] : all)
      expect(await lit(ui)).toEqual(['undo-fix'])
      if (!isTerminal) {
        await ui.press({ key: 'undo-master' })
        expect(w.draft).toBe('The page.')
      }
      const asDrawn = JSON.stringify(await buttons())
      expect((asDrawn.match(/"hotkey":"."/g) ?? []).length).toBe(surface === 'terminal' ? 4 : 0)
      expect(asDrawn.includes('"variant":"primary"')).toBe(surface !== 'desktop')
      await ui.press({ key: 'undo-fix' })
      expect(w.draft).toBe('teh page')
      expect(await lit(ui)).toEqual([])
      await ui.unmount()
    })

    test('Fix Text that changes a number or answers the text leaves the draft alone', async ($, on) => {
      mock.clock(on)
      const w = world(on, { draft: 'set it too 45 pls' })
      const ui = await $.ui.mount({ ...BAND, surface })
      w.answer = () => ({ isAnswered: true, text: 'Set it to 54, please.', usage: {} })
      await ui.press({ key: 'fix' })
      expect(w.draft).toBe('set it too 45 pls')
      expect(w.toasts[0]).toContain('"45"')
      w.answer = () => ({ isAnswered: true, text: `Sure, 45 it is. ${'Here is how. '.repeat(20)}`, usage: {} })
      await ui.press({ key: 'fix' })
      expect(w.draft).toBe('set it too 45 pls')
      w.answer = () => ({ isAnswered: true, text: 'set it too 45 pls', usage: {} })
      await ui.press({ key: 'fix' })
      expect(w.toasts[2]).toBe('Nothing to fix.')
      expect(await lit(ui)).toEqual([])
      await ui.unmount()
    })

    test('an empty box or a command never reaches the model', async ($, on) => {
      mock.clock(on)
      const w = world(on, { draft: '  ' })
      const ui = await $.ui.mount({ ...BAND, surface })
      await ui.press({ key: 'master' })
      w.draft = '/compact'
      await ui.press({ key: 'master' })
      expect(w.calls.length).toBe(0)
      expect(w.toasts.length).toBe(2)
      expect(w.draft).toBe('/compact')
      await ui.unmount()
    })

    test('a draft edited meanwhile is kept; the rewrite goes to the clipboard', async ($, on) => {
      mock.clock(on)
      const w = world(on)
      w.answer = () => {
        w.draft = 'make a landing page, in blue'
        return { isAnswered: true, text: 'Better.', usage: {} }
      }
      const ui = await $.ui.mount({ ...BAND, surface })
      await ui.press({ key: 'master' })
      expect(w.draft).toBe('make a landing page, in blue')
      expect(w.copied).toEqual(['Better.'])
      await ui.unmount()
    })

    test('a failed call leaves the draft alone and the button ready', async ($, on) => {
      mock.clock(on)
      const w = world(on, { answer: () => ({ isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded', usage: {} }) })
      const ui = await $.ui.mount({ ...BAND, surface })
      await ui.press({ key: 'master' })
      expect(w.draft).toBe('make a landing page')
      expect(w.toasts[0]).toContain('overloaded 529')
      expect((await ui.find({ key: 'master' }))?.text).toContain('Master prompt')
      await ui.unmount()
    })
  })
}

test('the model in the settings is the one asked', { options: { model: 'haiku' } }, async ($, on) => {
  mock.clock(on)
  const w = world(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master' })
  expect(w.calls[0]!.model).toBe('haiku')
  await ui.unmount()
})

test('attachments the model dropped are put back, fences go', () => {
  expect(clean('```\nDo it well.\n```', 'fix [Image #1] now')).toBe('Do it well.\n\n[Image #1]')
  expect(clean('Look at [Image #1].', 'fix [Image #1]')).toBe('Look at [Image #1].')
  expect(ask('x', [])).not.toContain('recent_conversation')
})

test('links, paths, code, mentions and numbers must survive a fix', () => {
  expect(lost('see https://a.co/x1, ok', 'See https://a.co/x1. OK?')).toBeUndefined()
  expect(lost('see https://a.co/Ab', 'See https://a.co/ab')).toBe('https://a.co/Ab')
  expect(lost('open C:\\Games\\pb.log now', 'Open the log now')).toBe('C:\\Games\\pb.log')
  expect(lost('run `npm tst` for @src/a.ts', 'Run `npm test` for @src/a.ts')).toBe('`npm tst`')
  expect(lost('a 5hour limit', 'A 5-hour limit')).toBeUndefined()
  expect(grew('fix it', '1. Fix it.')).toBe(false)
})

test('in the terminal a mark stands where the cache is now', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const drawn = async () => (await ui.find({ type: 'Text', text: /┃/ }))?.text
  expect(await drawn()).toBe('━━━━━━━━━━┃─')
  await clock.advance(43 * MINUTE)
  w.usage = { ...w.usage }
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(MINUTE)
  expect(await drawn()).toBe('━┃──────────')
  await ui.unmount()
})

test('a ring goes green, yellow, red along its length', () => {
  const colors = (percent: number, at: typeof LIMIT) => stretches(percent, at).map(one => one.color)
  expect(stretches(12, LIMIT)).toEqual([{ from: 0, to: 12, color: GREEN }])
  expect(colors(69, LIMIT)).toEqual([GREEN])
  expect(colors(74, LIMIT)).toEqual([GREEN, YELLOW])
  expect(colors(82, CONTEXT)).toEqual([GREEN, YELLOW, RED])
  expect(stretches(100, LIMIT)).toEqual([
    { from: 0, to: 70, color: GREEN },
    { from: 70, to: 90, color: YELLOW },
    { from: 90, to: 100, color: RED },
  ])
  expect(ring(undefined, LIMIT).match(/<circle/g)?.length).toBe(1)
})

test('the cache line loses its green end first; red is what remains', () => {
  const colors = (minutes: number) => left(share(minutes, 60)).map(one => one.color)
  expect(colors(60)).toEqual([RED, YELLOW, GREEN])
  expect(colors(26)).toEqual([RED, YELLOW, GREEN])
  expect(colors(25)).toEqual([RED, YELLOW])
  expect(colors(10)).toEqual([RED])
  expect(colors(0)).toEqual([])
  expect([0, 1, 2, 4, 5, 11].map(cell)).toEqual([RED, RED, YELLOW, YELLOW, GREEN, GREEN])
  expect(line(1).match(/<rect/g)?.length).toBe(4)
  // The arrow's tip: the right end when full, the middle at half, none when cold.
  const tip = (part: number) => /L([\d.]+) 7Z/.exec(line(part))?.[1]
  expect([tip(1), tip(0.5), tip(0)]).toEqual(['109.00', '57.00', undefined])
  expect(share(90, 60)).toBe(1)
  expect(share(-3, 60)).toBe(0)
})

test('only green, yellow and red are ever drawn', () => {
  const drawn = [0, 30, 65, 85, 100].flatMap(n => [ring(n, CONTEXT), ring(n, LIMIT), line(n / 100)]).join('')
  const used = new Set(drawn.match(/#[0-9a-f]{6}/g))
  expect([...used].sort()).toEqual([GREEN, YELLOW, RED, '#8a8a8a', '#a6a6a6'].sort()) // and two greys
})

test('Side chat puts /btw before the draft, takes it off again and leaves commands alone', async ($, on) => {
  mock.clock(on)
  const w = world(on, { draft: 'why is the sky blue' })
  const ui = await $.ui.mount({ ...BESIDE, surface: 'desktop' })
  const click = async () => {
    await ui.pointer({ type: 'down', x: 2, y: 1, button: 'left' })
    await ui.pointer({ type: 'up', x: 2, y: 1, button: 'left' })
    await ui.advance(50)
  }
  await click()
  expect(w.draft).toBe('/btw why is the sky blue')
  expect(w.calls.length).toBe(0)
  await click()
  expect(w.draft).toBe('why is the sky blue')
  w.draft = ''
  await click()
  expect(w.draft).toBe('/btw ')
  w.draft = '/model opus'
  await click()
  expect(w.draft).toBe('/model opus')
  await ui.pointer({ type: 'down', x: 2, y: 1, button: 'left' })
  await ui.pointer({ type: 'up', x: 30, y: 1, button: 'left' })
  await ui.advance(50)
  expect(w.draft).toBe('/model opus')
  await ui.unmount()
})

test('Side chat hangs level with the bar, and stays away where there is no room', async ($, on) => {
  mock.clock(on)
  world(on)
  const ui = await $.ui.mount({ ...BESIDE, surface: 'desktop' })
  const drawn = JSON.stringify(await ui.findAll({ type: 'Box' }))
  expect(drawn).toContain('"anchor":"above"')
  expect(drawn).toContain('"bottom":-4.25')
  expect(drawn).toContain('"height":4.25')
  await ui.unmount()
  const tight = await $.ui.mount({ ...BESIDE, props: { ...BESIDE.props, maxColumns: 5 }, surface: 'desktop' }).catch(() => undefined)
  expect(await tight?.find({ type: 'Client' })).toBeUndefined()
})

test('no outlined box of Side chat is left with the padding the app adds, which breaks its words', async ($, on) => {
  mock.clock(on)
  world(on)
  const ui = await $.ui.mount({ ...BESIDE, surface: 'desktop' })
  const outlined = (await ui.findAll({ type: 'Box', in: 'side' })).filter((one: any) => one.props?.borderStyle !== undefined)
  expect(outlined.length).toBe(5)
  expect(outlined.filter((one: any) => one.props.padding !== 0)).toEqual([])
  const region = (await ui.find({ type: 'Client' })) as any
  expect((outlined[0] as any).props.width).toBeLessThan(region.props.width)
  await ui.unmount()
})

// The bar at a width: its texts, its button labels, and everything as drawn.
const at = async ($: any, surface: string, bodyColumns: number) => {
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns }, surface })
  const texts = (await ui.findAll({ type: 'Text' })).map((one: any) => one.text)
  const labels = (await ui.findAll({ type: 'Button' })).map((one: any) => one.props.label)
  const drawn = JSON.stringify(await ui.drawn())
  await ui.unmount()

  return { texts, labels, drawn }
}

for (const [surface, wide, middle, narrow] of [
  ['desktop', 90, 70, 50],
  ['vscode', 110, 95, 45],
  ['mobile', 110, 95, 45],
] as const) {
  test(`${surface} gives up words, then long labels, and never cuts a text`, async ($, on) => {
    mock.clock(on)
    world(on)
    const big = await at($, surface, wide)
    expect(big.texts).toContain('12% context')
    expect(big.labels).toContain('Master prompt')
    expect(big.drawn).toContain('"width":114')
    const some = await at($, surface, middle)
    expect(some.texts).toContain('12%')
    expect(some.texts).toContain('74% 5h')
    expect(some.texts).toContain('warm 53m')
    expect(some.labels).toContain('Master prompt')
    const small = await at($, surface, narrow)
    expect(small.labels).toContain('Fix')
    expect(small.labels).toContain('Master')
    expect(small.drawn).toContain('"width":76')
    for (const one of [big, some, small]) expect(one.drawn).not.toContain('truncate')
  })
}

for (const surface of ['vscode', 'mobile'] as const) {
  // These draw a picture button as its name in letters, which is what crowded the bar.
  test(`${surface} has no picture buttons, and Undo is the arrow beside each button`, async ($, on) => {
    mock.clock(on)
    world(on)
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 120 }, surface })
    const buttons = async () => (await ui.findAll({ type: 'Button' })) as any[]
    const labels = ['▾', '↶', 'Fix Text', '↶', 'Master prompt']
    expect((await buttons()).map(one => one.props.label)).toEqual(labels)
    await ui.press({ key: 'master' })
    expect((await buttons()).map(one => one.props.label)).toEqual(labels)
    expect((await buttons()).filter(one => (one.children ?? []).some((child: any) => child?.type === 'Svg'))).toEqual([])
    await ui.unmount()
  })
}

const NOTED = '<notes>\n1. A pro would also: test on a phone.\n2. Start from: the source.\n</notes>\n<prompt>\nBuild the page.\n</prompt>'

test('the notes go to the chat and only the prompt goes in the box', async ($, on) => {
  mock.clock(on)
  const w = world(on, { answer: () => ({ isAnswered: true, text: NOTED, usage: {} }) })
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  await ui.press({ key: 'master' })
  expect(w.draft).toBe('Build the page.')
  expect(w.logs.length).toBe(1)
  expect(w.logs[0]).toContain('test on a phone')
  await ui.unmount()
})

test('a reply without the tags is still the prompt, and tags inside a prompt stay', () => {
  expect(parts('Just do it.')).toEqual({ notes: undefined, prompt: 'Just do it.' })
  expect(parts(NOTED).prompt.trim()).toBe('Build the page.')
  expect(parts('<prompt>\nKeep the <notes> tag in a.xml\n</prompt>').prompt.trim()).toBe('Keep the <notes> tag in a.xml')
  expect(parts('<prompt>\nKeep <notes>mine</notes>\n</prompt>').prompt.trim()).toBe('Keep <notes>mine</notes>')
  // A fence, a greeting or a sign-off around the two blocks stays out of the box.
  for (const wrapped of ['```\n' + NOTED + '\n```', 'Here it is:\n' + NOTED, NOTED + '\nHope this helps.']) {
    expect(parts(wrapped).prompt.trim()).toBe('Build the page.')
    expect(parts(wrapped).notes).toContain('test on a phone')
  }
  expect(parts('<notes>n</notes>\nDo X').prompt.trim()).toBe('Do X')
})

test('one exact model and a reasoning level can be chosen', { options: { model: 'claude-opus-4-8', effort: 'max' } }, async ($, on) => {
  mock.clock(on)
  const w = world(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })
  await ui.press({ key: 'master' })
  expect(w.calls[0]).toMatchObject({ model: 'claude-opus-4-8', effort: 'max', thinking: true })
  await ui.unmount()
})

for (const surface of SURFACES) {
  test(`${surface}: the arrow folds the bar away and brings it back`, async ($, on) => {
    mock.clock(on)
    world(on)
    const ui = await $.ui.mount({ ...BAND, surface })
    const keys = async () => ((await ui.findAll({ type: 'Button' })) as any[]).map(one => one.key)
    const open = await keys()
    expect(open[0]).toBe('fold')
    expect((await ui.find({ key: 'fold' }))?.text).toContain('▾')
    await ui.press({ key: 'fold' })
    // Folded, the arrow is all there is. In VS Code it points up, over the middle of the prompt box.
    expect(await keys()).toEqual(['fold'])
    const isMiddle = surface === 'vscode'
    expect((await ui.find({ key: 'fold' }))?.text).toContain(isMiddle ? '▴' : '▸')
    expect(JSON.stringify(await ui.drawn()).includes('"justifyContent":"center"')).toBe(isMiddle)
    expect(await ui.find({ type: 'Text', text: /context/ })).toBe(undefined)
    await ui.press({ key: 'fold' })
    expect(await keys()).toEqual(open)
    await ui.unmount()
  })
}

test('the bar stays folded next time, and Side chat goes with it', async ($, on) => {
  mock.clock(on)
  world(on, { store: { shut: true } })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(((await band.findAll({ type: 'Button' })) as any[]).map(one => one.key)).toEqual(['fold'])
  const side = await $.ui.mount({ ...BESIDE, surface: 'desktop' })
  expect(await side.find({ type: 'Client' })).toBe(undefined)
  await band.unmount()
  await side.unmount()
})

const started = async ($: any, on: any, over: Partial<World> = {}, surface: (typeof SURFACES)[number] = 'vscode') => {
  const clock = mock.clock(on)
  const w = world(on, over)
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  await clock.advance(5_000)
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 120 }, surface })
  return { w, ui }
}

for (const surface of SURFACES) {
  test(`${surface}: a newer release shows an Update button, and pressing it answers`, async ($, on) => {
    const { w, ui } = await started($, on, { release: 'v0.5.0' }, surface)
    expect((await ui.find({ key: 'update' }))?.text).toContain('Update to 0.5.0')
    await ui.press({ key: 'update' })
    // The test's copy sits in a folder, not in the plugin cache.
    expect(w.toasts.at(-1)).toContain('folder')
    await ui.press({ key: 'fold' })
    expect(await ui.find({ key: 'update' })).toBe(undefined)
    await ui.unmount()
  })
}

test('no Update button when this copy is current, and GitHub is asked once a day', async ($, on) => {
  const { w, ui } = await started($, on)
  expect(await ui.find({ key: 'update' })).toBe(undefined)
  expect(w.asked.length).toBe(1)
  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  expect(w.asked.length).toBe(1)
  await ui.unmount()
})

test('update checks can be turned off', { options: { updates: false } }, async ($, on) => {
  const { w, ui } = await started($, on, { release: 'v0.5.0' })
  expect(await ui.find({ key: 'update' })).toBe(undefined)
  expect(w.asked.length).toBe(0)
  await ui.unmount()
})
