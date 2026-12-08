// Account limits for the two providers this machine uses:
// - Mistral Vibe: plan and monthly budgets, read by limits.py with Vibe's
//   own credentials.
// - Claude Code: subscription windows, read by claude_limits.sh from the
//   OAuth token Claude Code stores in the login Keychain.
// Each provider fails on its own: one error leaves the other readable.

import { appHome, exec, home } from "herdr";

async function readJson(command, args, timeout) {
  const result = await exec(command, args, { timeout });
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `code ${result.code}`);
  }
  let payload;
  try {
    payload = JSON.parse(result.stdout);
  } catch {
    throw new Error("unreadable response");
  }
  if (payload?.error) throw new Error(payload.error);
  return payload;
}

async function mistralLimits() {
  const python = `${home()}/.local/share/uv/tools/mistral-vibe/bin/python`;
  const script = `${appHome()}/mods/tokens/limits.py`;
  const payload = await readJson(python, [script], 20000);
  if (!Array.isArray(payload?.budgets) || payload.budgets.length === 0) {
    throw new Error("no budget in the response");
  }
  return payload;
}

async function claudeLimits() {
  const script = `${appHome()}/mods/tokens/claude_limits.sh`;
  const payload = await readJson("/bin/bash", [script], 20000);
  if (!Array.isArray(payload?.windows) || payload.windows.length === 0) {
    throw new Error("no window in the response");
  }
  return payload;
}

/** Both providers in parallel; each one carries its own error. */
export async function fetchLimits() {
  const [mistral, claude] = await Promise.all([
    mistralLimits().catch((error) => ({ error: String(error?.message ?? error) })),
    claudeLimits().catch((error) => ({ error: String(error?.message ?? error) })),
  ]);
  return { mistral, claude };
}

export function formatMoney(value, currency) {
  if (!Number.isFinite(value)) return "—";
  const amount = value.toFixed(2);
  return currency === "USD" ? `$${amount}` : `${amount} ${currency ?? ""}`.trim();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A billing date: 1 Jan 2027. */
export function resetDate(iso) {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!match) return String(iso);
  const month = MONTHS[Number(match[2]) - 1] ?? match[2];
  return `${Number(match[3])} ${month} ${match[1]}`;
}

/** A rate-limit reset in the person's own timezone: 7 Dec 21:39. */
export function resetMoment(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${hours}:${minutes}`;
}
