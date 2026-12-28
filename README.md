![CachePulse: see whether your prompt cache was reused, and why not](assets/readme-banner.png)

# CachePulse

See whether your prompt cache was reused, and why not.

Made by [Byterive](https://byterive.com).

NetSuite and integration studio. We connect business systems and share our tools.

Status: early. CachePulse is a Claude Code mod. Mods are on by default from Claude Code 2.1.287, but Anthropic's docs do not promise a stable API, so it can break between releases.

## Why it exists

Claude Code keeps your conversation in a prompt cache so each request does not pay full price to re-read it. The cache expires, and it breaks in quiet ways: a model switch, a `/clear`, a compaction, a long pause. You rarely see it happen. You see a slow turn or a larger bill.

CachePulse puts the answer next to the prompt. It shows how much of the last request was read from the cache, how long the cache may last, and, after a miss, the most likely cause with the evidence behind it.

![How CachePulse works: each request, its cache read and write, the cache age, the likely miss cause, and the evidence label on every figure](assets/workflow.png)

## Install

```
/plugin marketplace add Byterive/kit
/plugin install cachepulse@byterive-kit
```

## Try it

1. Send a few requests, then look at the band above the prompt
   It shows the cache read share as a bar, the cache state and the TTL with its source, and the last request's read, wrote and new tokens.
2. `/cachepulse why`
   After a miss or a partial hit, it gives the likely cause with its evidence.
3. `/cachepulse config`
   It prints the full list of TTL sources with the winner marked, plus the subagent TTL.

![Example CachePulse band and panel with sample values: 99.6% cache read, Warm, about 48 minutes left; the latest partial hit caused by a model change; the TTL from the account default](assets/panel.png)

## What you get

**A band above the prompt.** Two rows: the cache read share with a bar, the cache state and the TTL with its source, and the last request's read, wrote and new tokens. The bar's length is the read share. Its colour is the time left on the cache.

**A side panel.** Where the TTL comes from, plan usage, recent requests, the latest miss with its cause, and a trend of read share against context size. Subagent requests count in the panel's totals. The band follows the main conversation only.

**A cache health grade.** Healthy, Drifting or Poor, worked out from the read share of your last 10 main-conversation requests, with a Cliff flag when one request's read share drops 50 points or more. Expected rebuilds (the first request, a new session, a compact, a model switch, a gap longer than the TTL) are left out and counted. The panel shows the grade; the band shows a short word only when it is not Healthy or a Cliff is flagged. It is inferred from CachePulse's own samples, and it says so.

**What a miss costs.** For a miss or partial hit, the tokens that were re-cached, and the next message's context size. With the Cost estimate switch on, also the extra dollars against reading from cache, and the next message's cost if the cache has expired or is still warm. These are list-price estimates labelled with the TTL basis and the price date.

**An expiry toast.** One minute before a 5m cache may expire. For a 1h cache, ten minutes before as well. It says "may", never "will".

**A model-switch warning.** Switching model rewrites the cache. When Claude Code says the cache was warm, CachePulse warns you at the switch.

**Text commands.** `/cachepulse`, `/cachepulse why`, `/cachepulse theme [name]` and `/cachepulse config`. Details are in Commands below.

## Commands

**`/cachepulse`**
- Use it to open or close the details panel, or to see recent requests as text.
- Arguments: none. Any text it does not recognise is treated the same way.
- Where Claude Code shows a panel, it opens the panel and replies with how many requests are recorded, or closes it if it is open. Where there is none, it replies with a text timeline of the latest requests, plus the cost lines if the Cost estimate switch is on.
- It stores nothing.
- Example: `/cachepulse`

**`/cachepulse why`**
- Use it after a miss or a partial hit, to see the likely cause and its evidence.
- Arguments: none.
- It prints the cause of the latest miss, marked observed or likely, and the miss cost when the Cost estimate switch is on. Before the first request it says no requests are recorded yet.
- It changes nothing and stores nothing.
- Example: `/cachepulse why`

**`/cachepulse theme [name]`**
- Use it to list the looks or to switch the band and panel to one.
- Arguments: optional name, such as a theme's full name, its short key or the start of its name.
- Without a name it lists the themes, marks the current one and names the default. With a name it switches and confirms; an unknown name gets the list again.
- The choice is saved in the plugin's store and is used the next time you start Claude Code. The panel's Theme buttons set the same choice.
- Example: `/cachepulse theme`

**`/cachepulse config`**
- Use it to see where the shown TTL comes from.
- Arguments: none.
- It prints every TTL source in the order applied, with the one in use marked, what Claude Code reported if anything, and the subagent TTL.
- It changes nothing and stores nothing.
- Example: `/cachepulse config`

## How it reads a request

| Result | Meaning |
|---|---|
| Hit | 80% or more of the input was read from the cache (or some was read and nothing was written) |
| Partial | Some read, under 80%, with something written to the cache |
| Miss | Nothing was read |

After a miss or a partial hit, `/cachepulse why` and the panel give the likely cause: first request since CachePulse loaded, a new session, a `/clear`, a compaction, a model change, caching that appears to be off, a cache lifetime that ran out, new content after the cached part, or no cause found. Each one lists its evidence.

## Where the TTL comes from

CachePulse shows one TTL and says where it came from. It takes the first source that has a value, in this order:

1. Your pick in CachePulse (display only)
2. Timing proof of 1h (inferred)
3. `FORCE_PROMPT_CACHING_5M` (configured)
4. `CLAUDE_CODE_PROMPT_CACHE_TTL` (configured)
5. The `promptCacheTtl` setting (configured)
6. `ENABLE_PROMPT_CACHING_1H` (configured)
7. Timing hint of 5m, the weaker one (inferred)
8. Your account default (inferred)

`/cachepulse config` prints the full list with the winner marked, plus the subagent TTL.

## Honest by design

Every figure carries a label: observed (reported by Claude Code), configured (set in a setting or variable), inferred (a guess from timing or defaults), estimate, or unknown. Values marked inferred are guesses. Nothing is shown as certain unless Claude Code reported it.

## Privacy

- CachePulse uses token counts and timestamps from Claude Code's events. To show where the TTL comes from, it also reads the settings and variables listed under "Where the TTL comes from", plus the subagent TTL variable `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` and the `subagentPromptCacheTtl` setting.
- For the Plugins and MCP servers section it reads the context breakdown Claude Code reports (names and estimated token counts of skills and MCP tools), and the names of the tools and skills the model calls, to mark a plugin or server as seen. It keeps those names in memory only, never a tool's arguments or results.
- For plan usage, the account default and the cost line, it reads the usage Claude Code reports for the session: plan usage windows and, when given, the session cost.
- Request data is kept in memory for the session, 200 requests at most. Claude Code's plugin store keeps a few small values between sessions: your theme, TTL pick and on or off choices, the last model name, the last reported TTL and the account kind. If that file cannot be read, CachePulse uses its defaults and says so once.
- It makes no network requests, starts no processes and writes no files of its own.
- None of the settings or variables it reads is a token, key or password, and none of them leaves your computer.
- It listens to three Claude Code events that share a name with a call: closing its own pane (`ui.close`, to redraw the band's Open button), a compact (`session.compact`, to mark it on the timeline) and its own `/cachepulse` command. It passes the first two on unchanged and answers only its own command.
- It does not change Claude Code's settings, files or variables.
- The full policy is in [PRIVACY.md](PRIVACY.md).

## Limits

- It is a Claude Code mod. Mods are on by default from Claude Code 2.1.287, but Anthropic's docs make no stability promise, so the API may change between releases without notice. Anthropic can also turn installed mods off remotely. A Claude Code update can break CachePulse until it is updated.
- The cache health grade and the miss and next-message costs are estimates from CachePulse's own samples, not Claude Code's verdict. CachePulse could not read Claude Code's own cache figures through the plugin API.
- The cost line is a list-price estimate, not your bill. Prices come from a table in the plugin, dated 2026-11-10. Only the Sonnet 5.5 row has been checked against Anthropic's pricing page; every other model's dollar figure is labelled "price unverified". Check Anthropic's published prices for current figures. After a compaction, the extra cost is shown as an upper bound, because the new summary has to be written either way. Models without a price in the table are left out.
- It works only with what the mods API provides: the events and panes Claude Code gives to plugins.

## Support

Ask a question or report a problem on the [issues page](https://github.com/Byterive/cachepulse/issues). Don't put private data in a public issue.

## Licence

License: MIT. Copyright (c) 2026 Junaid Iqbal (Byterive). See LICENSE.

NetSuite is a trademark of its owner; this project is not affiliated with it.

*Independent project by Byterive. Not affiliated with or endorsed by Anthropic.* · [byterive.com](https://byterive.com)
