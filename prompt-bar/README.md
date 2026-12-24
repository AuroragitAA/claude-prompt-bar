# prompt-bar

One bar above the Claude Code prompt box, in the terminal, the Desktop app's Code tab and VS Code. In a narrow window it shortens, then wraps; nothing gets cut off.

- Rings: how full the context window is, and how much of the 5-hour and 7-day limits is used. They fill green, then yellow, then red: context from 60% and 80%, the two limits from 70% and 90%. A dash means Claude Code has no number yet.
- Prompt cache: `warm` with the minutes left, or `cold`. The line above it is as long as the time left: green, yellow from 25 minutes, red from 10. The time comes from Claude Code itself.
- **Fix Text**: fixes spelling and grammar and splits several requests into clear points. Adds nothing. If a link, path, number or piece of code would change, your draft stays as it is.
- **Master prompt**: rewrites the draft into a deeper prompt (what a pro would add, where to start, which tools, how to prove it) and puts it back for you to read. Four short notes on that appear in the chat and are not sent.

Neither button sends anything. Each has its own **Undo** on its left, which goes back one press at a time until you send. In the Desktop app it is a square, white when it can act; in VS Code and on phones it is a `↶` button, dim until it can. The terminal shows `↶` only when it can.

**Side chat**, beside the bar in the desktop app, puts `/btw` in front of your draft; press Enter and it opens in a side chat. A second press takes `/btw` off again. It needs free room to the right of the prompt box; Ctrl+; opens a side chat too.

**▾** at the left folds the bar down to one arrow (**▸**, or a centred **▴** in VS Code); press it to bring the bar back. It is remembered. Folded, nothing else shows, the update button included.

**Updates**: once a day the bar asks GitHub for the latest release, sending nothing about you. When there is one, **↑ Update** installs it with Claude Code's own `plugin update`. A terminal reloads at once; VS Code and the desktop app use it from your next chat. The `updates` option turns this off.

Only a press of a button calls a model. Fix Text uses Sonnet and sends your draft alone. Master prompt sends your draft and up to six recent messages of the conversation, so words like "it" are understood. Two options set it: `model` (the newest Opus by default; Sonnet, Haiku or one exact version such as `claude-opus-4-8`) and `effort`, its reasoning level (`low` to `max`, `medium` by default).

In the terminal, click the button, or press Ctrl+X then Tab, then `f` for Fix Text, `m` for Master prompt, `u` for Undo or `c` to fold the bar.

Install:

```
claude plugin install prompt-bar --marketplace LegacyGH7/claude-prompt-bar
```
