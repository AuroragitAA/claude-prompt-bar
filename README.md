# Prompt bar for Claude Code

![A messy prompt is typed, one click on Fix Text turns it into a clean list, and Undo brings it back](images/demo.gif)

[Watch it with sound on TikTok](https://www.tiktok.com/@randomaimods/video/7722600892507180309)

I type fast and my prompts come out messy, so I made a bar that sits above the prompt box in Claude Code. One click cleans up the text before I send it. It also shows how much of my usage I've gone through.

## Install

```
claude plugin install prompt-bar --marketplace LegacyGH7/claude-prompt-bar
```

Restart Claude Code and it's there, in the terminal, the desktop app's Code tab and VS Code. If the install mentions an option that isn't set, ignore it. The bar works without it.

No terminal? In the desktop app, click + next to the prompt box, then Plugins, Add marketplace, and enter `LegacyGH7/claude-prompt-bar`. Then click Add plugin.

If nothing shows up, update Claude Code. I built this on 2.1.355.

## Fix Text

It turns this:

> i like the new menu, can the font be bigger and whats the diffrence betwen the to builds

into this:

> I like the new menu.
> 1. Can the font be bigger?
> 2. What's the difference between the two builds?

It fixes what you wrote and doesn't add requests of its own.

## Everything else on the bar

![The prompt bar](images/prompt-bar.png)

| On the bar | What it does |
|---|---|
| context | how full the current chat is |
| 5h and 7d | how much of your usage limits you've used |
| cache | minutes left before the prompt cache goes cold |
| Master prompt | rewrites your draft into a deeper prompt; its model and reasoning level are options |
| Undo arrows | put your old text back |
| ▾ / ▸ (▴ in VS Code) | folds the bar away and brings it back |
| ↑ Update | shows when there's a new version; one click installs it |
| Side chat | puts `/btw` before your draft, so it opens in a side chat (desktop app only) |

The buttons only change what's in the box. You still press Enter yourself.

Fix Text and Master prompt run on your own Claude plan, and only when you click them. Fix Text sends Claude your draft. Master prompt also sends up to six recent messages, so it knows what you're talking about.

## Update

From 0.5.0 the bar shows **↑ Update** when a new version is out. To do it by hand:

```
claude plugin marketplace update prompt-bar-share
claude plugin update prompt-bar@prompt-bar-share
```

To release a version, raise `version` in `prompt-bar/.claude-plugin/plugin.json` and merge it into main. GitHub Actions makes the release.

## Remove it

```
claude plugin uninstall prompt-bar@prompt-bar-share
```

Found a bug or want something added? [Open an issue](https://github.com/LegacyGH7/claude-prompt-bar/issues).

New versions and other mods: [@randomaimods on TikTok](https://www.tiktok.com/@randomaimods).

MIT licence. Not made by Anthropic.
