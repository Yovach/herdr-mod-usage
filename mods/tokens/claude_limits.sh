#!/bin/bash
# Claude Code subscription limits, from Anthropic's OAuth usage endpoint.
# Reads the token Claude Code stores in the login Keychain; prints JSON only.
# No secret is printed, and nothing is written.

cred=$(security find-generic-password -s "Claude Code-credentials" -w 2>/dev/null)
if [ -z "$cred" ]; then
  echo '{"error":"Claude credentials not found"}'
  exit 0
fi

token=$(printf '%s' "$cred" | jq -r '.claudeAiOauth.accessToken // empty' 2>/dev/null)
plan=$(printf '%s' "$cred" | jq -r '.claudeAiOauth.subscriptionType // empty' 2>/dev/null)
if [ -z "$token" ]; then
  echo '{"error":"Claude token missing"}'
  exit 0
fi

body=$(curl -sS --max-time 8 -w '\n%{http_code}' \
  https://api.anthropic.com/api/oauth/usage \
  -H "Authorization: Bearer $token" \
  -H "anthropic-version: 2023-06-01" \
  -H "anthropic-beta: oauth-2025-04-20" 2>/dev/null)

code=$(printf '%s' "$body" | tail -n 1)
json=$(printf '%s' "$body" | sed '$d')

if [ "$code" != "200" ]; then
  echo "{\"error\":\"HTTP $code\"}"
  exit 0
fi

printf '%s' "$json" | jq -c --arg plan "$plan" '
  def window($id; $label):
    .[$id] as $w
    | if $w == null then empty
      else {
        id: $id,
        label: $label,
        pct: ($w.utilization_precise // $w.utilization // 0),
        resets_at: $w.resets_at
      }
      end;
  {
    plan: $plan,
    windows: [
      (window("five_hour"; "5 hours")),
      (window("seven_day"; "7 days")),
      (window("seven_day_opus"; "7 days Opus")),
      (window("seven_day_sonnet"; "7 days Sonnet"))
    ]
  }' 2>/dev/null || echo '{"error":"Claude response unreadable"}'
