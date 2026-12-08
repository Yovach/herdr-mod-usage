"""The Mistral account's plan and monthly budgets, as JSON.

Uses Vibe's own platform credentials (API key or signed-in user), so it reads
exactly what the CLI reads and never handles a secret itself. Two GETs, no
writes: /v1/billing/budget and /v1/billing/subscription.
"""

import asyncio
import json

from vibe.core.platform_auth import MistralPlatformHTTPClient
from vibe.core.platform_auth._mistral import default_platform_credentials

API_BASE = "https://api.mistral.ai"
TIMEOUT = 8.0


async def _get(client, path):
    response = await client.get(path)
    if response.status_code != 200:
        return None
    return response.json()


def _budget(detail, product):
    if not isinstance(detail, dict):
        return None
    amount = detail.get("initial_budget")
    percent = detail.get("usage_percentage")
    if not isinstance(amount, (int, float)) or not isinstance(percent, (int, float)):
        return None
    return {
        "product": product,
        "amount": round(float(amount), 2),
        "used_percent": round(float(percent), 2),
        "remaining": round(max(0.0, float(amount) * (1.0 - float(percent) / 100.0)), 2),
        "currency": detail.get("currency"),
        "resets_at": detail.get("reset_at"),
        "payg": bool(detail.get("payg_enabled")),
    }


async def main():
    credentials = default_platform_credentials("MISTRAL_API_KEY")
    async with MistralPlatformHTTPClient(
        base_url=API_BASE, credentials=credentials, timeout=TIMEOUT
    ) as client:
        budget, subscription = await asyncio.gather(
            _get(client, "v1/billing/budget"),
            _get(client, "v1/billing/subscription"),
        )

    budgets = []
    for product, key in (("api", "api_budget"), ("vibe_code", "vibe_budget")):
        view = _budget((budget or {}).get(key), product)
        if view:
            budgets.append(view)

    if not budgets:
        print(json.dumps({"error": "budget unavailable (permission or network)"}))
        return

    subscription = subscription or {}
    print(json.dumps({
        "plan": subscription.get("plan_name"),
        "enterprise": bool(subscription.get("enterprise")),
        "payg": bool(subscription.get("payg_enabled")),
        "currency": budgets[0].get("currency"),
        "resets_at": budgets[0].get("resets_at"),
        "budgets": budgets,
    }))


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as exc:  # noqa: BLE001 - the panel shows the reason
        print(json.dumps({"error": f"{type(exc).__name__}: {str(exc)[:160]}"}))
