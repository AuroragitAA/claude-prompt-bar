# Prompt bar for Claude Code

**See how much Claude you have left, and fix a messy prompt in one click, right above the box you type in.**

![The prompt bar: usage rings, cache timer, Fix Text, Master prompt and Side chat](images/prompt-bar.png)

Works in the terminal and in the desktop app's Code tab. Free and open source.

## Install

You need an up-to-date Claude Code (made with 2.1.355).

**Desktop app:** click **+** next to the prompt box, then **Plugins**, **Add marketplace**, enter `LegacyGH7/claude-prompt-bar`, then **Add plugin**.

**Terminal:**

```
claude plugin install prompt-bar --marketplace LegacyGH7/claude-prompt-bar
```

Then close Claude Code and open it again.

## What it shows

- **Rings**: how full the context window is, and how much of your 5-hour and 7-day limits is used. Green, then yellow, then red.
- **Prompt cache**: warm with the minutes left, or cold.

## What the buttons do

- **Fix Text** fixes spelling and grammar and splits several requests into clear points. It adds nothing.
- **Master prompt** rewrites your draft into a stronger prompt.
- **Undo**, to the left of each, turns white when there is something to take back.
- **Side chat** (desktop app) puts `/btw` in front of your draft, so it opens in a side chat.

No button sends your message. You read it first, then press Enter.

## Fix Text, before and after

You type:

> i like the new menu, can the font be bigger and whats the diffrence betwen the to builds

You get:

> I like the new menu.
> 1. Can the font be bigger?
> 2. What's the difference between the two builds?

## Turn it off or remove it

Turn it off: `claude plugin disable prompt-bar@prompt-bar-share`

Remove it: `claude plugin uninstall prompt-bar@prompt-bar-share`

## Your text

Nothing is sent to a model until you press a button. **Fix Text** sends your draft to Claude. **Master prompt** sends your draft and up to six recent messages of the chat. Both use your own Claude plan.

Found a problem or have an idea? Open an [issue](https://github.com/LegacyGH7/claude-prompt-bar/issues). If it helps you, a star helps others find it.

More detail: [prompt-bar/README.md](prompt-bar/README.md). Licence: [MIT](LICENSE).

This is a community project, not made or endorsed by Anthropic.
