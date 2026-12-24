import type { EngineInterface, ModelEffort, Register, RenderSurface } from 'claude-code'

import { askFix, FIX_SYSTEM, grew, lost } from './fix'
import { cell, CELLS, CONTEXT, DIVIDER, level, LIMIT, line, LINE_HEIGHT, LINE_WIDTH, type Marks, ring, share, UNDO_SIZE, undoSquare } from './gauge'
import { ask, clean, parts, SYSTEM } from './master'
import { apply, check, load } from './update'

const TICK_MS = 15_000
const CHECK_AFTER_MS = 3_000 // looking for a release waits until the session is up
const UPDATE_COLUMNS = 17 // what the Update button takes of the line
// Columns of the bar under which it gives something up: first the words "context" and "cache", then the long
// button labels and a third of the cache line. What still does not fit wraps to another line: nothing is cut.
// VS Code and the phones count columns of a proportional font, so their numbers are their own: measured
// with VS Code's styles, one line takes 98 columns with every word, 91 without the two, 74 with short labels.
const FIT = {
  terminal: { words: 84, labels: 0 },
  desktop: { words: 86, labels: 62 },
  vscode: { words: 99, labels: 91 },
  mobile: { words: 99, labels: 91 },
} as const

// The side chat button, in cells of the app's code font (16 pixels to a row): the bar is 68 pixels tall.
const SIDE = { columns: 9, rows: 4.25, gap: 0.4 }

// A ring where the surface draws pictures; the terminal has a character for each quarter.
const quarter = (percent: number | undefined) =>
  percent === undefined || percent < 12.5 ? '○' : percent < 37.5 ? '◔' : percent < 62.5 ? '◑' : percent < 87.5 ? '◕' : '●'

const shown = (percent: number | undefined) => (percent === undefined ? '–' : `${Math.round(percent)}%`)

type Job = 'fix' | 'master'
const NAME = { fix: 'Fix Text', master: 'Master prompt' } as const
const SHORT = { fix: 'Fix', master: 'Master' } as const
const BUSY = { fix: 'Fixing…', master: 'Rewriting…' } as const

let working: Job | undefined
let replaced: { job: Job; draft: string }[] = [] // the drafts that rewrites took the place of, newest last
let ticking: { cancel: () => void } | undefined
let latest: string | undefined // the released version that is ahead of this copy
let updating = false
let isInstalled = false // the update is on disk, and this session cannot reload it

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

async function rewrite($: EngineInterface, surface: RenderSurface, job: Job, model: string, effort: ModelEffort) {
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
          // Thinking spends from the same cap, and the higher levels take minutes.
          maxTokens: 32_000,
          effort,
          thinking: effort !== 'low',
          timeoutMs: effort === 'xhigh' || effort === 'max' ? 600_000 : 180_000,
        }))
    if (!reply.isAnswered) {
      const why = reply.reason === 'api-error' ? `${reply.error}${reply.status === null ? '' : ` ${reply.status}`}` : reply.reason
      $.ui.toast(`${name} failed (${why}). Your draft is unchanged.`, { timeoutMs: 8000 })
      return
    }
    const { notes, prompt } = job === 'master' ? parts(reply.text) : { notes: undefined, prompt: reply.text }
    const text = clean(prompt, draft)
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
    // A line in the chat for the person to read; it is not sent to the model.
    if (notes) $.ui.log(`How a pro would take this:\n${notes}`)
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

async function update($: EngineInterface, surface: RenderSurface) {
  const version = latest // a check can finish while the update runs
  if (updating || version === undefined) return
  updating = true
  $.ui.invalidate('ui.render')
  try {
    await apply($, version)
    isInstalled = !(await load($, surface, working !== undefined || replaced.length > 0))
    $.ui.toast(isInstalled ? `Prompt Bar ${version} is installed. A new chat uses it.` : `Prompt Bar ${version} is installed.`, { timeoutMs: 8000 })
    if (!isInstalled) latest = undefined
  } catch (error) {
    $.ui.toast(`Update failed: ${error instanceof Error ? error.message : 'unknown'}.`, { timeoutMs: 8000 })
  } finally {
    updating = false
    $.ui.invalidate('ui.render')
  }
}

export const register: Register = (on, options) => {
  const setting = (value: unknown, or: string) => (typeof value === 'string' && value !== '' ? value : or)
  const model = setting(options.model, 'opus')
  const effort = setting(options.effort, 'medium') as ModelEffort
  on('session.start', ($, e, next) => {
    // Only the minutes move by themselves; this redraws the bar and asks no model.
    ticking?.cancel()
    ticking = $.clock.every(TICK_MS, () => $.ui.invalidate('ui.render'))
    if (options.updates !== false) {
      $.clock.after(CHECK_AFTER_MS, async () => {
        // Offline or refused: no notice is the right answer, and the next session asks again.
        latest = await check($).catch(() => undefined)
        $.ui.invalidate('ui.render')
      })
    }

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
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.maxColumns < SIDE.columns + 1) return next(e)
    if ((await $.store.get('shut')) === true) return next(e) // Side chat folds away with the bar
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
    const isShut = (await $.store.get('shut')) === true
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
    const isTerminal = e.surface === 'terminal'
    const room = e.props.bodyColumns - (latest === undefined ? 0 : UPDATE_COLUMNS)
    const isRoomy = room >= FIT[e.surface].words
    const isTight = room < FIT[e.surface].labels
    const isTiny = e.props.bodyColumns < 40 // the gauges themselves wrap here, and a divider would be left hanging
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
      const [width, height] = isTight ? [LINE_WIDTH * 2 / 3, LINE_HEIGHT * 2 / 3] : [LINE_WIDTH, LINE_HEIGHT]

      return <Svg source={line(part)} alt={`cache heat: ${Math.ceil(part * minutes)} of ${minutes} minutes left`} width={Math.round(width)} height={Math.round(height)} />
    }
    // The app draws every hotkey as a small box of its own, which pushed the buttons onto a second line: keys are the terminal's alone.
    const hotkey = (key: string) => (isTerminal ? key : undefined)
    // One Undo for each button, the arrow beside it. It is always there, so nothing moves when it lights up.
    // The desktop app draws it as a picture. VS Code and the phones drop pictures, so theirs is the arrow itself.
    // The terminal shows it only when it can act.
    const undoOf = (job: Job) => {
      const isLit = working === undefined && replaced[replaced.length - 1]?.job === job
      if (isTerminal) return isLit && <Button key={`undo-${job}`} label="↶" hotkey="u" onPress={() => undo($, job)} />
      if (e.surface !== 'desktop') return <Button key={`undo-${job}`} label="↶" dimColor={!isLit} onPress={() => undo($, job)} />
      const { Svg } = $.ui.resolve(e)

      return (
        <Button key={`undo-${job}`} plain label={`Undo ${NAME[job]}`} onPress={() => undo($, job)}>
          <Svg source={undoSquare(isLit)} alt={isLit ? `Undo ${NAME[job]}` : 'Nothing to undo'} width={UNDO_SIZE} height={UNDO_SIZE} />
        </Button>
      )
    }
    // "5h" and "7d" stay at any width: without them the rings are unnamed numbers.
    const word = (name: string) => (isRoomy || name.length < 3 ? <Text dimColor> {name}</Text> : '')
    const labelOf = (job: Job) => (working === job ? BUSY[job] : (isTight ? SHORT : NAME)[job])
    // VS Code and the phones fill every button: there the lesser ones are outlined, so one stands out.
    const isFilled = e.surface === 'vscode' || e.surface === 'mobile'
    const between = isTerminal ? 1 : 1.1
    const bottom = isTerminal ? 'flex-end' : 'center'

    // The arrow at the side folds the bar down to itself, and back. It is remembered.
    // In VS Code the folded arrow sits over the middle of the prompt box, pointing up to where the bar opens.
    const isMiddle = isShut && e.surface === 'vscode'
    const fold = (
      <Button
        key="fold"
        plain
        dimColor
        label={isMiddle ? '▴' : isShut ? '▸' : '▾'}
        hotkey={hotkey('c')}
        onPress={async () => {
          await $.store.set('shut', !isShut)
          $.ui.invalidate('ui.render')
        }}
      />
    )
    // Folded, the arrow is all there is.
    if (isShut) return <Box flexDirection="row" justifyContent={isMiddle ? 'center' : 'flex-start'}>{fold}</Box>
    // Once installed it stays as a note: a toast is gone in seconds, and not every surface shows one.
    const updater = latest !== undefined && (
      isInstalled
        ? <Text key="update" dimColor>{isTight ? '✓ new chat' : `✓ ${latest} in a new chat`}</Text>
        : <Button key="update" label={updating ? 'Updating…' : isTight ? '↑ Update' : `↑ Update to ${latest}`} onPress={press => update($, press.surface)} />
    )

    // Each group wraps as whole pieces, so a narrow bar grows a line instead of cutting words.
    return (
      <Box width="100%" flexDirection="row" flexWrap="wrap" alignItems={bottom} gap={isTerminal ? 2 : 'sm'} rowGap={isTerminal ? 0 : 0.25}>
        <Box flexDirection="row" flexWrap="wrap" flexShrink={1} minWidth={0} alignItems={bottom} columnGap={between}>
          {fold}
          {rings.map(({ name, percent, at }, i) => [
            i > 0 && !isTiny && divider(1),
            <Box key={name} flexDirection="row" flexWrap="nowrap" flexShrink={0} alignItems="center" gap={isTerminal ? 1 : 'xs'}>
              {picture(percent, name, at)}
              <Text tabular>
                {shown(percent)}{word(name)}
              </Text>
            </Box>,
          ])}
          {!isTiny && divider(2)}
          <Box flexDirection="column" flexShrink={0} alignItems="center" gap={isTerminal ? 0 : 'xs'}>
            {heatLine()}
            <Text tabular>
              {isWarm ? `warm ${Math.ceil(left / 60_000)}m` : 'cold'}{word('cache')}
            </Text>
          </Box>
          {!isTight && !isTiny && divider(2)}
        </Box>
        <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" flexWrap="wrap" justifyContent="flex-end" alignItems="center" gap={isTerminal ? 2 : 'sm'}>
          {updater}
          <Box flexDirection="row" flexWrap="nowrap" alignItems="center" gap={isTerminal ? 1 : 0.75}>
            {undoOf('fix')}
            <Button
              key="fix"
              label={labelOf('fix')}
              dimColor={isFilled}
              hotkey={hotkey('f')}
              onPress={press => rewrite($, press.surface, 'fix', 'sonnet', effort)}
            />
          </Box>
          <Box flexDirection="row" flexWrap="nowrap" alignItems="center" gap={isTerminal ? 1 : 0.75}>
            {undoOf('master')}
            <Button
              key="master"
              label={labelOf('master')}
              hotkey={hotkey('m')}
              variant={e.surface === 'desktop' ? undefined : 'primary'}
              onPress={press => rewrite($, press.surface, 'master', model, effort)}
            />
          </Box>
        </Box>
      </Box>
    )
  })
}
