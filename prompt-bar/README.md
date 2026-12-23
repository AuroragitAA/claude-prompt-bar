# prompt-bar

One bar above the Claude Code prompt box, in the terminal and the Desktop app's Code tab.

- Rings: how full the context window is, and how much of the 5-hour and 7-day limits is used. They fill green, then yellow, then red: context from 60% and 80%, the two limits from 70% and 90%. A dash means Claude Code has no number yet.
- Prompt cache: `warm` with the minutes left, or `cold`. The line above it is as long as the time left: green, yellow from 25 minutes, red from 10. The time comes from Claude Code itself.
- **Fix Text**: fixes spelling and grammar and splits several requests into clear points. Adds nothing. If a link, path, number or piece of code would change, your draft stays as it is.
- **Master prompt**: rewrites the draft in the box into a stronger prompt and puts it back for you to read.

Neither button sends anything. Each has its own **Undo** square on its left: white when that button's rewrite can be taken back, grey otherwise (`↶` in the terminal, only while there is something to take back). It goes back one press at a time until you send.

**Side chat**, beside the bar in the desktop app, puts `/btw` in front of your draft; press Enter and it opens in a side chat. A second press takes `/btw` off again. It needs free room to the right of the prompt box; Ctrl+; opens a side chat too.

Only a press of a button calls a model. Fix Text uses Sonnet and sends your draft alone. Master prompt sends your draft and up to six recent messages of the conversation, so words like "it" are understood. The model is Opus; the `model` option also takes Sonnet or Haiku.

In the terminal, click the button, or press Ctrl+X then Tab, then `f` for Fix Text, `m` for Master prompt or `u` for Undo.

Install:

```
claude plugin install prompt-bar --marketplace LegacyGH7/claude-prompt-bar
```
