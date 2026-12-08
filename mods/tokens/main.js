import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { checking, theme, window } from "herdr";
import { fetchLimits, formatMoney, resetDate, resetMoment } from "./data.js";

const REFRESH_MS = 30000;

const VIBE_PRODUCTS = { api: "API", vibe_code: "Vibe Code" };

function barColor(t, pct) {
  return pct >= 100 ? t.blocked : pct >= 75 ? t.done : t.accent;
}

/** Everything the panel prints: a redraw happens only when this changes. */
function signature(limits) {
  const mistral = limits?.mistral ?? {};
  const claude = limits?.claude ?? {};
  return JSON.stringify([
    mistral.error ?? null,
    mistral.plan ?? null,
    mistral.payg ?? null,
    resetDate(mistral.resets_at),
    (mistral.budgets ?? []).map((budget) => [
      budget.product,
      Number(budget.used_percent).toFixed(1),
      formatMoney(budget.amount, mistral.currency),
      formatMoney(budget.remaining, mistral.currency),
    ]),
    claude.error ?? null,
    claude.plan ?? null,
    (claude.windows ?? []).map((entry) => [
      entry.id,
      entry.label,
      Number(entry.pct).toFixed(1),
      resetMoment(entry.resets_at),
    ]),
  ]);
}

function planLabel(plan) {
  if (!plan) return "unknown plan";
  const value = String(plan);
  if (value.toLowerCase() === "individual") return "Individual";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Mistral Vibe and Claude Code limits, sized for the sidebar. */
export default class Limits extends View {
  init(_props, cx) {
    this.limits = null;
    this.error = null;
    this.signature = "";
    this.busy = false;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(REFRESH_MS, (cx) => {
      if (window()?.visible === false) return;
      this.refresh(cx);
    });
  }

  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    try {
      cx.spawn(async (cx) => {
        try {
          const next = await fetchLimits();
          const nextSignature = signature(next);
          this.limits = next;
          this.error = null;
          if (nextSignature !== this.signature) {
            this.signature = nextSignature;
            cx.notify();
          }
        } catch (error) {
          const message = String(error?.message ?? error);
          if (message !== this.error) {
            this.error = message;
            cx.notify();
          }
        } finally {
          this.busy = false;
        }
      });
    } catch (error) {
      this.busy = false;
      this.error = String(error?.message ?? error);
    }
  }

  meter(t, pct, id) {
    const value = Number.isFinite(pct) ? pct : 0;
    return div()
      .h(4)
      .w_full()
      .rounded(2)
      .bg(t.raised)
      .child(
        div()
          .id(`meter-${id}`)
          .h(4)
          .w(`${Math.max(1, Math.min(100, value))}%`)
          .rounded(2)
          .bg(barColor(t, value))
          .transition("width", { duration: 400, easing: "ease-out" }),
      );
  }

  header(t, title, plan) {
    return h_flex()
      .justify_between()
      .items_center()
      .child(div().text_size(10).font_semibold().child(title))
      .child(div().text_size(9).text_color(t.dim).child(plan));
  }

  vibeBudget(t, budget, currency) {
    const pct = Number(budget.used_percent) || 0;
    const used = Math.max(0, (budget.amount ?? 0) - (budget.remaining ?? 0));
    const exhausted = pct >= 100;
    return v_flex()
      .gap(2)
      .child(
        h_flex()
          .justify_between()
          .items_center()
          .child(
            h_flex()
              .gap(4)
              .items_center()
              .child(
                div()
                  .text_size(10)
                  .text_color(t.foreground)
                  .child(VIBE_PRODUCTS[budget.product] ?? String(budget.product ?? "?")),
              )
              .when(exhausted, (el) =>
                el.child(div().text_size(8).text_color(t.blocked).child("exhausted")),
              ),
          )
          .child(div().text_size(9).text_color(t.dim).child(`${pct.toFixed(1)}%`)),
      )
      .child(this.meter(t, pct, budget.product))
      .child(
        h_flex()
          .justify_between()
          .items_center()
          .child(
            div()
              .text_size(9)
              .text_color(t.muted)
              .child(
                `${formatMoney(used, currency)} / ${formatMoney(budget.amount, currency)}`,
              ),
          )
          .child(
            div()
              .text_size(9)
              .text_color(t.dim)
              .child(`left ${formatMoney(budget.remaining, currency)}`),
          ),
      );
  }

  vibeSection(t, data) {
    const error = data?.error;
    const plan = error ? "unavailable" : planLabel(data?.plan);
    const currency = data?.currency ?? "USD";
    return v_flex()
      .gap(5)
      .child(this.header(t, "Mistral Vibe", plan))
      .when(error, (el) => el.child(div().text_size(8).text_color(t.blocked).child(error)))
      .when(!error, (el) =>
        el
          .children(
            (data?.budgets ?? []).map((budget) => this.vibeBudget(t, budget, currency)),
          )
          .child(
            h_flex()
              .justify_between()
              .items_center()
              .child(
                div()
                  .text_size(8)
                  .text_color(t.dim)
                  .child(`resets ${resetDate(data?.resets_at)}`),
              )
              .child(
                div()
                  .text_size(8)
                  .text_color(data?.payg ? t.done : t.dim)
                  .child(data?.payg == null ? "PAYG ?" : data.payg ? "PAYG on" : "PAYG off"),
              ),
          ),
      );
  }

  claudeWindow(t, window_) {
    const pct = Number(window_.pct) || 0;
    return v_flex()
      .gap(2)
      .child(
        h_flex()
          .justify_between()
          .items_center()
          .child(div().text_size(10).text_color(t.foreground).child(window_.label))
          .child(div().text_size(9).text_color(t.dim).child(`${pct.toFixed(1)}%`)),
      )
      .child(this.meter(t, pct, window_.id))
      .child(
        div()
          .text_size(8)
          .text_color(t.dim)
          .child(`resets ${resetMoment(window_.resets_at)}`),
      );
  }

  claudeSection(t, data) {
    const error = data?.error;
    const plan = error ? "unavailable" : planLabel(data?.plan);
    return v_flex()
      .gap(5)
      .child(this.header(t, "Claude Code", plan))
      .when(error, (el) => el.child(div().text_size(8).text_color(t.blocked).child(error)))
      .when(!error, (el) =>
        el.children((data?.windows ?? []).map((entry) => this.claudeWindow(t, entry))),
      );
  }

  render(_cx) {
    const t = theme();

    if (!this.limits) {
      return div()
        .p(10)
        .text_size(9)
        .text_color(this.error ? t.blocked : t.dim)
        .child(this.error ?? "Limits: reading…");
    }

    return v_flex()
      .size_full()
      .bg(t.canvas)
      .child(div().h(1).w_full().bg(t.border))
      .child(
        h_flex()
          .h(30)
          .flex_none()
          .px(16)
          .items_center()
          .text_size(11.5)
          .font_medium()
          .text_color(t.dim)
          .child("Limits"),
      )
      .child(
        v_flex()
          .gap(8)
          .px(16)
          .pb(10)
          .child(this.vibeSection(t, this.limits.mistral))
          .child(div().h(1).w_full().bg(t.border))
          .child(this.claudeSection(t, this.limits.claude)),
      );
  }
}
