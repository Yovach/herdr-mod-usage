# Herdr usage limits

A Herdr sidebar mod showing the account limits of **Mistral Vibe** and
**Claude Code** side by side, in the style of T3 Code's Limits screen.

![Usage limits](preview.png)

- **Mistral Vibe** — plan, API and Vibe Code monthly budgets (spent / total,
  left, exhausted), reset date, pay-as-you-go state.
- **Claude Code** — plan, 5-hour and 7-day windows with utilization and the
  reset time in your own timezone.

Values refresh every 30 seconds. The panel redraws only when something it
prints changes, so an idle minute causes no repaint at all; bar widths animate
when a percentage moves.

## JavaScript only

The mod is plain JavaScript. Its only external command is `/usr/bin/security`,
to read the two login-Keychain items: Herdr mods have no Keychain API, and
neither secret can be fetched without it. Everything else is `fetch`.

Nothing is written, and no other network call is made.

## How it reads them

- **Mistral** — the API key Vibe stores in the Keychain (`ai.mistral.vibe`,
  account `MISTRAL_API_KEY`), sent to `GET /v1/billing/budget` and
  `GET /v1/billing/subscription` on `api.mistral.ai`.
- **Claude** — the OAuth token Claude Code stores in the Keychain
  (`Claude Code-credentials`), sent to
  `GET https://api.anthropic.com/api/oauth/usage`.

Neither secret is printed, logged or stored by the mod.

## Requirements

- macOS (login Keychain via `security`).
- Herdr 2.4.5 or later.
- Mistral Vibe signed in or set up once (`vibe --setup`), so its API key is in
  the Keychain.
- Claude Code installed and signed in (`claude` once).

Tested with Herdr 2.4.5, Vibe 3.2.1 and Claude Code 2.1.337.

macOS may ask once whether `security` may read the Keychain item; allow it.

## Install

Copy the mod folder into Herdr's home, then check it:

```sh
cp -R mods/tokens ~/.config/herdr-app/mods/tokens
herdr-app check ~/.config/herdr-app/mods/tokens
```

A symlink works too:

```sh
ln -s "$PWD/mods/tokens" ~/.config/herdr-app/mods/tokens
```

Then add a block to a layout. Herdr replaces its shipped layouts on every
start, so clone `main` first
(`herdr-app do layout.clone '{"name":"main","as":"main-limits"}'`) and add this
block to its `sidebar-lists` column:

```json
{
  "type": "block",
  "id": "account-limits",
  "size": { "weight": 1 },
  "content": { "mod": "tokens" }
}
```

`size` can be anything a layout accepts: `{ "px": 220 }` for a fixed strip, or
`{ "weight": 1 }` to take the remaining height.

## Notes

- Claude's endpoint is the one its CLI uses; when the OAuth token has expired,
  the section reads `unavailable` until Claude Code refreshes it.
- Only percentages are available for Claude windows; Mistral budgets carry
  amounts and currency.
- A Vibe update that moves its Keychain service name would need the constant in
  `data.js` adjusted.
- Generated files (`gpui-kit.d.ts`, `jsconfig.json`) and `__pycache__` are
  ignored.

## Uninstall

Remove the block from the layout, then delete
`~/.config/herdr-app/mods/tokens` (and the cloned layout).
