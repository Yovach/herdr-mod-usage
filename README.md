# Herdr usage limits

A Herdr sidebar mod showing the account limits of **Mistral Vibe** and
**Claude Code** side by side, in the style of T3 Code's Limits screen.

- **Mistral Vibe** — plan, API and Vibe Code monthly budgets (spent / total,
  left, exhausted), reset date, pay-as-you-go state.
- **Claude Code** — plan, 5-hour and 7-day windows with utilization and the
  reset time in your own timezone.

Values refresh every 30 seconds. The panel redraws only when something it
prints changes, so an idle minute causes no repaint at all; bar widths animate
when a percentage moves.

## How it reads them

- **Mistral** — `GET /v1/billing/budget` and `GET /v1/billing/subscription` on
  `api.mistral.ai`, through Vibe's own platform credentials
  (`vibe.core.platform_auth`). No key is copied or stored by the mod; it uses
  the credential Vibe already resolves (API key or signed-in user).
- **Claude** — `GET https://api.anthropic.com/api/oauth/usage` with the OAuth
  token Claude Code stores in the login Keychain (`Claude Code-credentials`).
  The helper reads it with `security` and never prints it.

Nothing is written, and no other network call is made.

## Requirements

- macOS (login Keychain via `security`).
- Herdr 2.4.5 or later.
- Mistral Vibe installed as a uv tool, so that its Python lives at
  `~/.local/share/uv/tools/mistral-vibe/bin/python`.
- Claude Code installed and signed in (`claude` once).
- `curl` and `jq` on `PATH`.

Tested with Herdr 2.4.5, Vibe 3.2.1 and Claude Code 2.1.337.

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
start, so clone `main` first (`herdr-app do layout.clone '{"name":"main","as":"main-limits"}'`)
and add this block to its `sidebar-lists` column:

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

- `limits.py` imports `vibe.core.platform_auth._mistral`, a private module: a
  Vibe update may move it and require a small adjustment.
- Claude's endpoint is the one its CLI uses; if the OAuth token has expired,
  the section reads `unavailable` until Claude Code refreshes it.
- Only percentages are available for Claude windows; Mistral budgets carry
  amounts and currency.
- The mod ignores generated files (`gpui-kit.d.ts`, `jsconfig.json`) and
  `__pycache__`.

## Uninstall

Remove the block from the layout, then delete
`~/.config/herdr-app/mods/tokens` (and the cloned layout).
