import type { EngineInterface, Register, RenderSurface } from 'claude-code'

import { askFix, FIX_SYSTEM, grew, lost } from './fix'
import { cell, CELLS, CONTEXT, DIVIDER, level, LIMIT, line, LINE_HEIGHT, LINE_WIDTH, type Marks, ring, share, UNDO_SIZE, undoSquare } from './gauge'
import { ask, clean, SYSTEM } from './master'

const TICK_MS = 15_000
const ROOMY = 82 // columns of the app's bar below which the small words go
const TINY = 58 // and below which it may take a second line after all, as the buttons no longer fit

// The side chat button, in cells of the app's code font (16 pixels to a row): the bar is 68 pixels tall.
const SIDE = { columns: 9, rows: 4.25, gap: 0.4 }

// A ring where the surface draws pictures; the terminal has a character for each quarter.
const quarter = (percent: number | undefined) =>
  percent === undefined || percent < 12.5 ? '○' : percent < 37.5 ? '◔' : percent < 62.5 ? '◑' : percent < 87.5 ? '◕' : '●'

const shown = (percent: number | undefined) => (percent === undefined ? '–' : `${Math.round(percent)}%`)

type Job = 'fix' | 'master'
const NAME = { fix: 'Fix Text', master: 'Master prompt' } as const

let working: Job | undefined
let replaced: { job: Job; draft: string }[] = [] // the drafts that rewrites took the place of, newest last
let ticking: { cancel: () => void } | undefined

async function keep($: EngineInterface, surface: RenderSurface, text: string, why: string) {
  // The rewrite is paid for: it is never thrown away.
  const copied = await $.ui.copy({ text, surface }).catch(() => undefined)
  if (copied?.isCopied) {
    $.ui.toast(`${why} The new text is on your clipboard.`, { timeoutMs: 8000 })
  } else {
    $.ui.toast(`${why} The new text is in the chat above.`, { timeoutMs: 8000 })
    $.ui.log(text)
  }
}

async function rewrite($: EngineInterface, surface: RenderSurface, job: Job, model: string) {
  if (working !== undefined) return
  working = job
  const name = NAME[job]
  try {
    const draft = (await $.prompt.read()).text
    if (draft.trim() === '') {
      $.ui.toast(`Type a draft first, then press ${name}.`)
      return
    }
    if (/^\s*[/!]\S/.test(draft)) {
      $.ui.toast(`That is a command, so ${name} left it as it is.`)
      return
    }
    $.ui.invalidate('ui.render')
    const reply = await (job === 'fix'
      ? $.model.complete({ model, system: FIX_SYSTEM, prompt: askFix(draft), maxTokens: 8000, effort: 'low', timeoutMs: 60_000 })
      : $.model.complete({
          model,
          system: SYSTEM,
          prompt: ask(draft, await recent($)),
          maxTokens: 8000,
          effort: 'medium',
          timeoutMs: 180_000,
        }))
    if (!reply.isAnswered) {
      const why = reply.reason === 'api-error' ? `${reply.error}${reply.status === null ? '' : ` ${reply.status}`}` : reply.reason
      $.ui.toast(`${name} failed (${why}). Your draft is unchanged.`, { timeoutMs: 8000 })
      return
    }
    const text = clean(reply.text, draft)
    if (text === '') {
      $.ui.toast(`${name} came back empty. Your draft is unchanged.`)
      return
    }
    if (job === 'fix') {
      const gone = lost(draft, text)
      if (gone !== undefined || grew(draft, text)) {
        const why = gone === undefined ? 'added to your text' : `changed "${gone}"`
        $.ui.toast(`Fix Text ${why}, so your draft was left as it is. Press it again to retry.`, { timeoutMs: 8000 })
        return
      }
      if (text === draft.trim()) {
        $.ui.toast('Nothing to fix.')
        return
      }
    }
    if ((await $.prompt.read()).text !== draft) {
      await keep($, surface, text, 'You changed the draft meanwhile, so it was left alone.')
      return
    }
    const filled = await $.prompt.fill({ text, mode: 'replace' })
    if (!filled.isFilled) {
      await keep($, surface, text, 'The prompt box did not take it.')
      return
    }
    replaced.push({ job, draft })
    $.ui.toast(job === 'fix' ? 'Text fixed. Read it, then send.' : 'Master prompt is in the box. Read it, then send.')
  } catch (error) {
    $.ui.toast(`${name} failed (${error instanceof Error ? error.message : 'unknown'}).`, { timeoutMs: 8000 })
  } finally {
    working = undefined
    $.ui.invalidate('ui.render')
  }
}

async function recent($: EngineInterface) {
  const said = await $.session.messages({ last: 12 }).catch(() => [])

  return Array.isArray(said) ? said : []
}

async function undo($: EngineInterface, job: Job) {
  const last = replaced[replaced.length - 1]
  if (working !== undefined || last?.job !== job) return
  const filled = await $.prompt.fill({ text: last.draft, mode: 'replace' })
  if (filled.isFilled) replaced.pop()
  else $.ui.toast('The prompt box did not take your draft back. Try again.')
  $.ui.invalidate('ui.render')
}

// The app opens a side chat for a prompt that starts with /btw. The draft is kept behind it, and a second press takes it off again.
async function side($: EngineInterface) {
  if (working !== undefined) return
  const draft = (await $.prompt.read()).text
  const isAside = /^\s*\/btw(\s|$)/i.test(draft)
  if (!isAside && /^\s*[/!]\S/.test(draft)) {
    $.ui.toast('That is a command, so Side chat left it as it is.')
    return
  }
  const text = isAside ? draft.replace(/^\s*\/btw\s?/i, '') : `/btw ${draft}`
  const filled = await $.prompt.fill({ text, mode: 'replace' })
  if (!filled.isFilled) $.ui.toast('The prompt box did not take it. Ctrl+; opens a side chat too.')
  else if (!isAside) $.ui.toast(draft.trim() === '' ? 'Type your question, then press Enter: it opens in a side chat.' : 'Press Enter: your text opens in a side chat.')
}

export const register: Register = (on, options) => {
  const model = typeof options.model === 'string' && options.model !== '' ? options.model : 'opus'
  on('session.start', ($, e, next) => {
    // Only the minutes move by themselves; this redraws the bar and asks no model.
    ticking?.cancel()
    ticking = $.clock.every(TICK_MS, () => $.ui.invalidate('ui.render'))

    return next(e)
  })

  on('session.measure', ($, e, next) => {
    $.ui.invalidate('ui.render')

    return next(e)
  })

  on('prompt.submit', ($, e, next) => {
    replaced = []
    $.ui.invalidate('ui.render')

    return next(e)
  })

  // Hung from the top edge of the bar, so it stays level with it when the prompt box grows.
  on('ui.render', { component: 'BesidePrompt' }, ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.maxColumns < SIDE.columns + 1) return next(e)
    const { Box, Client } = $.ui.resolve(e)

    return (
      <Box width={0} height={0}>
        <Box position="absolute" anchor="above" left={SIDE.gap} bottom={-SIDE.rows} width={SIDE.columns} height={SIDE.rows}>
          <Client key="side" module="./side.tsx" width={SIDE.columns} height={SIDE.rows} />
        </Box>
      </Box>
    )
  })

  on('ui.message', async ($, e, next) => {
    if (e.element !== 'side') return next(e)
    await side($)

    return {}
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { context, rateLimits, promptCache } = await $.session.usage()
    const now = await $.clock.now()
    const used = (kind: string) => rateLimits.find(limit => limit.kind === kind)?.percentUsed
    const rings = [
      { name: 'context', percent: context.percent, at: CONTEXT },
      { name: '5h', percent: used('five_hour'), at: LIMIT },
      { name: '7d', percent: used('seven_day'), at: LIMIT },
    ]
    const left = promptCache?.expiresAt === undefined ? 0 : promptCache.expiresAt - now
    const isWarm = left > 0
    const minutes = promptCache?.ttl === '5m' ? 5 : 60
    const part = share(left / 60_000, minutes)
    const { Box, Button, Text } = $.ui.resolve(e)
    const picture = (percent: number | undefined, name: string, at: Marks) => {
      if (e.surface === 'terminal') {
        return <Text color={percent === undefined ? 'inactive' : level(percent, at)}>{quarter(percent)}</Text>
      }
      const { Svg } = $.ui.resolve(e)

      return <Svg source={ring(percent, at)} alt={`${name} ring`} width={18} height={18} />
    }
    const divider = (rows: 1 | 2) => {
      if (e.surface === 'terminal') return <Text dimColor>{rows === 1 ? '│' : '│\n│'}</Text>
      const { Svg } = $.ui.resolve(e)

      return <Svg source={DIVIDER} alt="" width={2} height={26} />
    }
    // As long as the cache still has: full after a request, gone when it is cold. A mark shows where it is now.
    const heatLine = () => {
      if (e.surface === 'terminal') {
        const lit = Math.ceil(part * CELLS)

        return (
          <Text>
            {Array.from({ length: CELLS }, (_, i) => (
              i === lit - 1 ? <Text>┃</Text> : i < lit ? <Text color={cell(i)}>━</Text> : <Text dimColor>─</Text>
            ))}
          </Text>
        )
      }
      const { Svg } = $.ui.resolve(e)

      return <Svg source={line(part)} alt={`cache heat: ${Math.ceil(part * minutes)} of ${minutes} minutes left`} width={LINE_WIDTH} height={LINE_HEIGHT} />
    }
    // The app draws every hotkey as a small box of its own, which pushed the buttons onto a second line: keys are the terminal's alone.
    const hotkey = (key: string) => (e.surface === 'terminal' ? key : undefined)
    // One Undo for each button. In the app its square is always there, so nothing moves when it lights up.
    const undoOf = (job: Job) => {
      const isLit = working === undefined && replaced[replaced.length - 1]?.job === job
      if (e.surface === 'terminal') return isLit && <Button key={`undo-${job}`} label="↶" hotkey="u" onPress={() => undo($, job)} />
      const { Svg } = $.ui.resolve(e)

      return (
        <Button key={`undo-${job}`} plain label={`Undo ${NAME[job]}`} onPress={() => undo($, job)}>
          <Svg source={undoSquare(isLit)} alt={isLit ? `Undo ${NAME[job]}` : 'Nothing to undo'} width={UNDO_SIZE} height={UNDO_SIZE} />
        </Button>
      )
    }
    // One line in the app: in a narrow window the small words shorten, then go, and the bar keeps its height.
    const isOneLine = e.surface !== 'terminal' && e.props.bodyColumns >= TINY
    const wrap = isOneLine ? 'nowrap' : 'wrap'
    const cut = isOneLine ? 'truncate-end' : undefined
    const word = (name: string) => (e.surface !== 'terminal' && e.props.bodyColumns < ROOMY ? '' : <Text dimColor> {name}</Text>)
    const between = e.surface === 'terminal' ? 1 : 1.1

    return (
      <Box width="100%" flexDirection="row" flexWrap={wrap} alignItems={e.surface === 'terminal' ? 'flex-end' : 'center'} gap={e.surface === 'terminal' ? 2 : 'sm'}>
        <Box flexDirection="row" flexWrap={wrap} flexShrink={1} minWidth={0} alignItems={e.surface === 'terminal' ? 'flex-end' : 'center'} gap={between}>
          {rings.map(({ name, percent, at }, i) => [
            i > 0 && divider(1),
            <Box key={name} flexDirection="row" flexShrink={1} minWidth={0} alignItems="center" gap={e.surface === 'terminal' ? 1 : 'xs'}>
              {picture(percent, name, at)}
              <Text tabular wrap={cut}>
                {shown(percent)}{word(name)}
              </Text>
            </Box>,
          ])}
          {divider(2)}
          <Box flexDirection="column" alignItems="center" gap={e.surface === 'terminal' ? 0 : 'xs'}>
            {heatLine()}
            <Text tabular wrap={cut}>
              {isWarm ? `warm ${Math.ceil(left / 60_000)}m` : 'cold'}{word('cache')}
            </Text>
          </Box>
          {divider(2)}
        </Box>
        <Box flexGrow={1} flexShrink={0} flexDirection="row" justifyContent="flex-end" alignItems="center" gap={e.surface === 'terminal' ? 2 : 'sm'}>
          <Box flexDirection="row" alignItems="center" gap={e.surface === 'terminal' ? 1 : 0.75}>
            {undoOf('fix')}
            <Button
              key="fix"
              label={working === 'fix' ? 'Fixing…' : NAME.fix}
              hotkey={hotkey('f')}
              onPress={press => rewrite($, press.surface, 'fix', 'sonnet')}
            />
          </Box>
          <Box flexDirection="row" alignItems="center" gap={e.surface === 'terminal' ? 1 : 0.75}>
            {undoOf('master')}
            <Button
              key="master"
              label={working === 'master' ? 'Rewriting…' : NAME.master}
              hotkey={hotkey('m')}
              variant={e.surface === 'terminal' ? 'primary' : undefined}
              onPress={press => rewrite($, press.surface, 'master', model)}
            />
          </Box>
        </Box>
      </Box>
    )
  })
}
