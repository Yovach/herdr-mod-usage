# Usage limits

Mistral Vibe and Claude Code account limits in a Herdr sidebar block: plans,
monthly budgets, and rate-limit windows. A piece you add to your current
layout, not a whole window.

![Usage limits](preview.png)

This file is the brief: enough to build Usage limits from an empty folder. The
files next to it are one build of it. If they don't work on your Herdr, or you
want it different, build it again from here.

## What you see

- A block in the sidebar, under Spaces and Agents, taking the height it is
  given. No popup and no layout of its own.
- A "Limits" heading: a 30px row, 11.5px medium and dim, aligned at 16px like
  the "Agents" heading, with a hairline above.
- "Mistral Vibe" with the plan name on the right. One row per budget (API,
  Vibe Code): its name, a red "exhausted" tag at 100%, the percentage on the
  right, a 4px meter, then "$spent / $total" on the left and "left $x" on the
  right. A footer reads "resets 1 Jan 2027" and "PAYG off" or "PAYG on".
- "Claude Code" with its plan, then "5 hours" and "7 days": the label, the
  percentage, a meter, and "resets 7 Dec 21:39" in the person's timezone.
- Theme colors throughout: the canvas background, accent meters (red at 100%,
  the theme's done color from 75%), muted labels. Text is 8–10px with 16px
  side padding; bars are 4px high.

## How it behaves

- Both providers are read together every 30 seconds. The view keeps a
  signature of everything it prints and calls `cx.notify()` only when that
  signature changes, so a panel whose numbers did not move causes no repaint.
  Meter widths animate over 400ms when a percentage changes.
- Mistral: `/usr/bin/security` reads the Keychain item `ai.mistral.vibe`
  (account `MISTRAL_API_KEY`), then `fetch` calls
  `GET /v1/billing/budget` and `GET /v1/billing/subscription` on
  `api.mistral.ai`.
- Claude: `security` reads `Claude Code-credentials`, the token is taken from
  `claudeAiOauth.accessToken`, and `fetch` calls
  `GET https://api.anthropic.com/api/oauth/usage` with the OAuth beta header.
- A failure stays visible: the section keeps its heading, switches to
  "unavailable" and prints the reason (`keychain item not found`,
  `budget HTTP 404`, `Claude HTTP 401`). No provider is ever hidden silently.
- Nothing is written. `security` is the only external command, two fetches per
  provider per read.

## Built from

- **One mod**, `mods/tokens/`, with `main.js`, `data.js` and `mod.json`. The
  manifest is `{"place":"none","title":"Account limits"}`: no overlay, no
  palette entry, so it only appears where a layout puts it.
- **`main.js`** — the view, the 30s `cx.timer.every`, the display signature,
  the meters (`transition("width", {duration: 400, easing: "ease-out"})`) and
  the theme colors.
- **`data.js`** — the two Keychain reads, the fetches, the mapping to
  `{plan, budgets}` and `{plan, windows}`, and the formatting helpers
  (`formatMoney`, `resetDate`, `resetMoment`).
- **A layout block** added to a clone of `main`:

  ```json
  {
    "type": "block",
    "id": "account-limits",
    "size": { "weight": 1 },
    "content": { "mod": "tokens" }
  }
  ```

  `size` can also be `{ "px": 220 }` for a fixed strip. The preview shows the
  block after Spaces (220px) and Agents (120px), taking the rest.
- **No `keys.json` and no shipped layout**: the mod is a block, not a window.

## Watch out

- macOS only. `security` is the only way a mod can reach the login Keychain;
  the system may ask once whether it may read the item.
- Vibe must have stored its key once (`vibe --setup`). The service name
  `ai.mistral.vibe` is Vibe's; a future Vibe change would need it updated.
- Claude's OAuth token expires: until Claude Code refreshes it, the section
  reads `Claude HTTP 401`. Signing in again with `claude` restores it.
- Claude exposes percentages only. Mistral budgets carry amounts and currency.
- A plan with no budget for a product reads as `no budget in the response` or
  an HTTP status, never as an invented amount.
- Clone `main` before adding the block: Herdr replaces its shipped layouts on
  every start.
- Each read starts two `security` processes and makes two GETs per provider.

## Done when

- `herdr-app check mods/tokens` passes.
- In a cloned layout, the block sits under Agents and shows both plans.
- The budgets match console.mistral.ai and the windows match Claude Code's
  own usage; the reset times are in local time.
- Removing one Keychain item turns only that section to `unavailable` with its
  reason, while the other keeps updating.
- `herdr-app status` reports no error, and an idle minute causes no repaint.
