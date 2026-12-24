import { expect, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'

import { apply, installed, isNewer, load } from '../hooks/update'

const CACHE = 'C:\\Users\\a\\.claude\\plugins\\cache\\prompt-bar-share\\prompt-bar\\0.4.0'
const DONE = { exitCode: 0, stdout: '', stderr: '' }

// Stands for the engine: where the mod sits, and what the commands it starts answer.
function engine(root: string, windows: boolean, parent: string, fail?: string, installedAfter = '0.5.0') {
  const ran: string[][] = []
  const from: (string | undefined)[] = []
  const $ = {
    plugin: { name: 'prompt-bar', root },
    env: { get: async () => (windows ? 'Windows_NT' : undefined) },
    process: {
      run: async (argv: string[], init?: { cwd?: string }) => {
        ran.push(argv)
        from.push(init?.cwd)
        if (argv[0] === 'powershell' || argv[0] === 'sh') return { ...DONE, stdout: `${parent}\n` }
        if (argv.includes('list')) {
          return { ...DONE, stdout: JSON.stringify([{ id: 'prompt-bar@prompt-bar-share', version: installedAfter }]) }
        }

        return fail && argv.includes(fail) ? { exitCode: 1, stdout: '', stderr: 'no network' } : DONE
      },
    },
  }

  return { $: $ as unknown as EngineInterface, ran, from }
}

test('only a copy installed from a marketplace can be updated', () => {
  expect(installed(CACHE, 'prompt-bar')).toEqual({ market: 'prompt-bar-share', id: 'prompt-bar@prompt-bar-share' })
  expect(installed('/home/a/.claude/plugins/cache/mine/prompt-bar/0.4.0/', 'prompt-bar')?.market).toBe('mine')
  expect(installed('C:\\code\\claude-prompt-bar\\prompt-bar', 'prompt-bar')).toBe(undefined)
})

test('versions compare by number, and anything else is not newer', () => {
  expect(isNewer('v0.10.0', '0.9.9')).toBe(true)
  expect(isNewer('v0.4.0', '0.4.0')).toBe(false)
  expect(isNewer('v0.3.9', '0.4.0')).toBe(false)
  expect(isNewer('', '0.4.0')).toBe(false)
  expect(isNewer('nightly', '0.4.0')).toBe(false)
})

test('an update refreshes the marketplace, then the plugin, with the program that is running', async () => {
  const exe = 'C:\\x\\native-binary\\claude.exe'
  const { $, ran, from } = engine(CACHE, true, exe)
  await apply($, '0.5.0')
  expect(ran.slice(1)).toEqual([
    [exe, 'plugin', 'marketplace', 'update', 'prompt-bar-share'],
    [exe, 'plugin', 'update', 'prompt-bar@prompt-bar-share'],
    [exe, 'plugin', 'list', '--json'],
  ])
  // A claude.exe or powershell.exe lying in the project's folder must not be the one that runs.
  expect(from).toEqual([CACHE, CACHE, CACHE, CACHE])
  // Windows PowerShell writes its own code page, which spoils a user name with accents.
  expect(ran[0]!.at(-1)).toContain('OutputEncoding=[Text.Encoding]::UTF8')
})

test('a marketplace that lags the release is not called installed', async () => {
  const behind = engine(CACHE, false, '', undefined, '0.4.0')
  await expect(apply(behind.$, '0.5.0')).rejects.toThrow('0.5.0 yet')
  const ahead = engine(CACHE, false, '', undefined, '0.5.1')
  await apply(ahead.$, '0.5.0')
})

test('the running program is found on macOS and Linux, and a stranger parent falls back to claude', async () => {
  const native = engine(CACHE, false, '/home/a/.local/share/claude/versions/2.1.356')
  await apply(native.$, '0.5.0')
  expect(native.ran[1]![0]).toBe('/home/a/.local/share/claude/versions/2.1.356')
  const npm = engine(CACHE, false, '/usr/bin/node')
  await apply(npm.$, '0.5.0')
  expect(npm.ran[1]![0]).toBe('claude')
})

test('only a terminal can reload, so nothing else is asked to', async () => {
  const asked: string[] = []
  const session = (refused: boolean) =>
    ({ command: { run: async ({ command }: { command: string }) => {
      asked.push(command)
      if (refused) throw new Error('unknown command')
    } } }) as unknown as EngineInterface
  expect(await load(session(false), 'terminal')).toBe(true)
  expect(await load(session(true), 'terminal')).toBe(false)
  expect(await load(session(false), 'vscode')).toBe(false)
  expect(await load(session(false), 'desktop')).toBe(false)
  // A reload would forget what Undo still holds.
  expect(await load(session(false), 'terminal', true)).toBe(false)
  expect(asked).toEqual(['reload-plugins', 'reload-plugins'])
})

test('a failed step stops the update and says why, and a folder copy is left alone', async () => {
  const broken = engine(CACHE, false, '', 'marketplace')
  await expect(apply(broken.$, '0.5.0')).rejects.toThrow('no network')
  expect(broken.ran.length).toBe(2)
  const folder = engine('/code/prompt-bar', false, '')
  await expect(apply(folder.$, '0.5.0')).rejects.toThrow('folder')
  expect(folder.ran.length).toBe(0)
})
