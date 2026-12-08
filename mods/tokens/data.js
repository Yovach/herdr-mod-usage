// Account limits for the two providers this machine uses, in plain JS:
// - Mistral Vibe: /v1/billing/budget and /v1/billing/subscription, with the
//   API key Vibe stores in the login Keychain.
// - Claude Code: Anthropic's OAuth usage endpoint, with the token Claude Code
//   stores in the login Keychain.
// The Keychain is only reachable through `security`; everything else is fetch.
// Each provider fails on its own: one error leaves the other readable.

import { exec } from "herdr";

const SECURITY = "/usr/bin/security";
const MISTRAL_KEY = "ai.mistral.vibe";
const MISTRAL_ACCOUNT = "MISTRAL_API_KEY";
const CLAUDE_KEY = "Claude Code-credentials";

/** One Keychain secret, read with security and never logged. */
async function secret(service, account) {
  const args = ["find-generic-password", "-s", service];
  if (account) args.push("-a", account);
  args.push("-w");
  const result = await exec(SECURITY, args, { timeout: 10000 });
  const value = result.stdout.trim();
  if (result.code !== 0 || !value) {
    throw new Error(`keychain item not found: ${service}`);
  }
  return value;
}

async function mistralLimits() {
  const key = await secret(MISTRAL_KEY, MISTRAL_ACCOUNT);
  const headers = { Authorization: `Bearer ${key}`, Accept: "application/json" };
  const [budgetResponse, subscriptionResponse] = await Promise.all([
    fetch("https://api.mistral.ai/v1/billing/budget", { headers }),
    fetch("https://api.mistral.ai/v1/billing/subscription", { headers }),
  ]);
  if (!budgetResponse.ok) {
    throw new Error(`budget HTTP ${budgetResponse.status}`);
  }
  const budget = await budgetResponse.json();
  const subscription = subscriptionResponse.ok ? await subscriptionResponse.json() : null;

  const budgets = [];
  for (const [product, key_] of [
    ["api", "api_budget"],
    ["vibe_code", "vibe_budget"],
  ]) {
    const detail = budget?.[key_];
    const amount = Number(detail?.initial_budget);
    const percent = Number(detail?.usage_percentage);
    if (!Number.isFinite(amount) || !Number.isFinite(percent)) continue;
    budgets.push({
      product,
      amount,
      used_percent: Math.round(percent * 100) / 100,
      remaining: Math.max(0, Math.round(amount * (1 - percent / 100) * 100) / 100),
      currency: detail?.currency ?? null,
      resets_at: detail?.reset_at ?? null,
      payg: Boolean(detail?.payg_enabled),
    });
  }
  if (budgets.length === 0) throw new Error("no budget in the response");

  return {
    plan: subscription?.plan_name ?? null,
    enterprise: Boolean(subscription?.enterprise),
    payg: subscription ? Boolean(subscription.payg_enabled) : null,
    currency: budgets[0].currency ?? "USD",
    resets_at: budgets[0].resets_at ?? null,
    budgets,
  };
}

async function claudeLimits() {
  const credentials = JSON.parse(await secret(CLAUDE_KEY));
  const token = credentials?.claudeAiOauth?.accessToken;
  if (!token) throw new Error("Claude token missing");

  const response = await fetch("https://api.anthropic.com/api/oauth/usage", {
    headers: {
      Authorization: `Bearer ${token}`,
      "anthropic-version": "2023-06-01",
      "anthropic-beta": "oauth-2025-04-20",
    },
  });
  if (!response.ok) throw new Error(`Claude HTTP ${response.status}`);
  const usage = await response.json();

  const windows = [];
  for (const [id, label] of [
    ["five_hour", "5 hours"],
    ["seven_day", "7 days"],
    ["seven_day_opus", "7 days Opus"],
    ["seven_day_sonnet", "7 days Sonnet"],
  ]) {
    const window_ = usage?.[id];
    if (!window_) continue;
    const percent = Number(window_.utilization_precise ?? window_.utilization ?? 0);
    windows.push({
      id,
      label,
      pct: Number.isFinite(percent) ? percent : 0,
      resets_at: window_.resets_at ?? null,
    });
  }
  if (windows.length === 0) throw new Error("no window in the response");

  return { plan: credentials?.claudeAiOauth?.subscriptionType ?? null, windows };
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
