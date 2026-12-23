# Prompt bar for Claude Code

One bar above the prompt box, in the terminal and in the desktop app's Code tab.

![The prompt bar: usage rings, cache timer, Fix Text, Master prompt and Side chat](images/prompt-bar.png)

## What it shows

- **Rings**: how full the context window is, and how much of your 5-hour and 7-day limits is used. Green, then yellow, then red.
- **Prompt cache**: warm with the minutes left, or cold.

## What the buttons do

- **Fix Text** fixes spelling and grammar and splits several requests into clear points. It adds nothing.
- **Master prompt** rewrites your draft into a stronger prompt.
- **Undo**, to the left of each, turns white when there is something to take back.
- **Side chat** (desktop app) puts `/btw` in front of your draft, so it opens in a side chat.

No button sends your message. You read it first, then press Enter.

## Install

You need an up-to-date Claude Code (made with 2.1.355).

**Desktop app:** click **+** next to the prompt box, then **Plugins**, **Add marketplace**, enter `LegacyGH7/claude-prompt-bar`, then **Add plugin**.

**Terminal:**

```
claude plugin install prompt-bar --marketplace LegacyGH7/claude-prompt-bar
```

Then close Claude Code and open it again.

Turn it off: `claude plugin disable prompt-bar@prompt-bar-share`

Remove it: `claude plugin uninstall prompt-bar@prompt-bar-share`

## Your text

Nothing is sent to a model until you press a button. **Fix Text** sends your draft to Claude. **Master prompt** sends your draft and up to six recent messages of the chat. Both use your own Claude plan.

More detail: [prompt-bar/README.md](prompt-bar/README.md). Licence: [MIT](LICENSE).

This is a community project, not made or endorsed by Anthropic.
