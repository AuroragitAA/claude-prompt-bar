// Is there a newer release, and putting it in place with Claude Code's own plugin commands. Nothing else is downloaded or run.

import type { EngineInterface, RenderSurface } from 'claude-code'

const LATEST = 'https://api.github.com/repos/LegacyGH7/claude-prompt-bar/releases/latest'
const DAY = 24 * 60 * 60_000
// The program's own file: `claude`, or a native install's `claude/versions/<version>`.
const OWN = /[\\/](claude(\.exe)?|claude[\\/]versions[\\/][^\\/]+)$/i

type Release = { at: number; tag: string }

/** `<name>@<marketplace>` for an installed copy; a folder loaded by hand has nothing to update. */
export function installed(root: string, name: string): { market: string; id: string } | undefined {
  const found = /[\\/]plugins[\\/]cache[\\/]([^\\/]+)[\\/]([^\\/]+)[\\/][^\\/]+[\\/]?$/.exec(root)

  return found?.[2] === name ? { market: found[1]!, id: `${name}@${found[1]}` } : undefined
}

export function isNewer(latest: string, own: string): boolean {
  const numbers = (version: string) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number)
  const [a, b] = [numbers(latest), numbers(own)]
  if (!a || !b) return false
  const i = a.findIndex((n, at) => n !== b[at])

  return i >= 0 && a[i]! > b[i]!
}

/** The newer version's number, if a release is ahead of this copy. GitHub is asked once a day and told nothing. */
export async function check($: EngineInterface): Promise<string | undefined> {
  if (await $.env.get('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC')) return undefined
  const now = await $.clock.now()
  let release = (await $.store.get('release')) as Release | undefined
  if (!release || now - release.at >= DAY) {
    const reply = await $.http.fetch(LATEST, { headers: { 'user-agent': 'prompt-bar' }, timeoutMs: 10_000 })
    release = { at: now, tag: reply.ok ? String(JSON.parse(reply.text).tag_name) : '' }
    await $.store.set('release', release)
  }
  const { version } = JSON.parse(String(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)))

  return isNewer(release.tag, String(version)) ? release.tag.replace(/^v/, '') : undefined
}

// The program running this session. `claude` is not on PATH everywhere (VS Code ships its own), so ask who started a child.
async function program($: EngineInterface): Promise<string> {
  const argv = (await $.env.get('OS')) === 'Windows_NT'
    ? ['powershell', '-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-Process -Id (Get-CimInstance Win32_Process -Filter "ProcessId=$PID").ParentProcessId).Path']
    : ['sh', '-c', 'readlink "/proc/$PPID/exe" || ps -o comm= -p "$PPID"']
  const found = await $.process.run(argv, { cwd: $.plugin.root, timeoutMs: 20_000 }).catch(() => undefined)
  const path = found?.stdout.trim() ?? ''

  return OWN.test(path) ? path : 'claude'
}

/** Loads the new version into the running session, where a mod can: a terminal. VS Code and the desktop app refuse the command. */
export async function load($: EngineInterface, surface: RenderSurface, holdsUndo = false): Promise<boolean> {
  if (surface !== 'terminal' || holdsUndo) return false

  return $.command.run({ command: 'reload-plugins', args: '' }).then(() => true, () => false)
}

/** Refreshes the marketplace, then the plugin, and checks that `wanted` arrived. It is used once plugins are reloaded. */
export async function apply($: EngineInterface, wanted: string): Promise<void> {
  const copy = installed($.plugin.root, $.plugin.name)
  if (!copy) throw new Error('this copy was loaded from a folder, so update it there')
  const claude = await program($)
  // From the plugin's own folder: Windows looks for a bare program name in the current one first.
  const run = async (...args: string[]) => {
    const ran = await $.process.run([claude, ...args], { cwd: $.plugin.root, timeoutMs: 180_000 })
    if (ran.exitCode !== 0) throw new Error((ran.stderr || ran.stdout).trim().split('\n').pop() || `claude ${args.join(' ')} failed`)

    return ran.stdout
  }
  await run('plugin', 'marketplace', 'update', copy.market)
  await run('plugin', 'update', copy.id)
  // "Already at the latest" also exits 0, when the marketplace is behind the release.
  const list = JSON.parse(await run('plugin', 'list', '--json')) as { id: string; version: string }[]
  if (!list.some(one => one.id === copy.id && !isNewer(wanted, one.version))) {
    throw new Error(`your marketplace does not have ${wanted} yet`)
  }
}
