"use strict";
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const today = () => dateKey(new Date());
const engine = window.Device;
let state,
  loadFailed = false;
try {
  const raw = engine ? engine.load() : localStorage.getItem("pulse");
  state = raw ? JSON.parse(raw) : initial(today());
  if (!validate(state)) throw Error();
} catch {
  state = initial(today());
  loadFailed = true;
}
let page = "home",
  week = 0,
  selected = null,
  tab = "Categories",
  filter = {},
  search = "",
  timer,
  formHandler;
const id = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
const colors = [
  "#ff5438",
  "#eeeae4",
  "#8f8d8b",
  "#545356",
  "#a3523d",
  "#c4a493",
];
const heatColors = [
  "#262627",
  "#3e2521",
  "#5f2c23",
  "#8a3526",
  "#c0432d",
  "#ff5438",
];
const short = {
  "Food & dining": "Food",
  Bills: "Bills",
  Shopping: "Shopping",
  Transport: "Transport",
  Health: "Health",
  Other: "Other",
};
const catIcon = {
  "Food & dining": "food",
  Bills: "bolt",
  Shopping: "bag",
  Transport: "car",
  Health: "heart",
  Other: "dots",
};
const budget = () => sum(Object.values(state.limits));
const format = (n, whole = false) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: state.currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: whole && n % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n / 100);
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + format(Math.abs(n));
const stamp = (d, opts = { month: "short", day: "numeric" }) =>
  day(d).toLocaleDateString("en-US", opts);
const caps = (d) => stamp(d, { month: "short", day: "2-digit" }).toUpperCase();
const value = (n) => {
  const [w, f] = format(n).split(".");
  return `<div class="big">${esc(w)}<em>.${f}</em></div>`;
};
const button = (cmd, label, cls = "btn") =>
  `<button type="button" data-action="${esc(cmd)}" class="${cls}">${label}</button>`;
const round = (cmd, s, label) =>
  `<button type="button" class="round" data-action="${esc(cmd)}" aria-label="${label}">${icon(s)}</button>`;
const title = (s, flag = false) =>
  `<div class="eyebrow">${flag ? '<i class="dot"></i>' : ""}${s}</div>`;
const pageHeader = (s, side = "", back = "back") =>
  `<div class="head">${round(back, "back", "Back")}${s}${side || '<span style="width:34px"></span>'}</div>`;
const sec = (s, cls = "") => `<section class="${cls}">${s}</section>`;
const row = (s, v, cmd, sub = "") =>
  `<button type="button" class="listrow" data-action="${esc(cmd)}"><span>${s}${sub ? `<small>${sub}</small>` : ""}</span><span>${v}</span></button>`;
const asset = (cmd, ico, name, sub, right, rightSub = "", hot = false) =>
  `<button type="button" class="asset" data-action="${esc(cmd)}"><span class="tile${hot ? " hot" : ""}">${icon(ico)}</span><span class="grow">${name}<small>${sub}</small></span><span class="right">${right}${rightSub ? `<small>${rightSub}</small>` : ""}</span></button>`;
const options = (values, chosen) =>
  values
    .map((v) => {
      const [val, label] = Array.isArray(v) ? v : [v, v];
      return `<option value="${esc(val)}" ${val === chosen ? "selected" : ""}>${esc(label)}</option>`;
    })
    .join("");
const percent = (now, prev) => {
  const change = ((now - prev) / Math.abs(prev)) * 100;
  return `${change > 0 ? "▲" : change < 0 ? "▼" : ""} ${Math.abs(change).toFixed(2)}%`;
};
function delta(now, prev, label, hasPrev = true) {
  if (!hasPrev) return `<div class="delta"><b>&nbsp;</b>${label}</div>`;
  const cls = now > prev ? "up" : "down";
  const top = prev > 0 ? percent(now, prev) : signed(now - prev);
  return `<div class="delta"><b class="${cls}">${top}</b>${label}</div>`;
}
function notify(msg) {
  $("#toast").textContent = msg;
  $("#toast").className = "show";
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").className = ""), 2400);
}
function commit(change) {
  const next = JSON.parse(JSON.stringify(state));
  change(next);
  if (!validate(next)) throw Error("Check the amounts, dates and details.");
  const data = JSON.stringify(next);
  if (engine) {
    if (!engine.save(data)) throw Error("Could not save this change.");
  } else localStorage.setItem("pulse", data);
  state = next;
}
function go(where) {
  page = where;
  window.scrollTo(0, 0);
  render();
}
function navigate(where) {
  filter = {};
  search = "";
  week = 0;
  selected = null;
  go(where);
}
function details(f) {
  filter = f;
  search = "";
  go("wallet");
}
function weekData(offsetWeeks = week) {
  const now = today(),
    start = offset(weekStart(now, state.weekStart), 7 * offsetWeeks);
  const days = Array.from({ length: 7 }, (_, i) => offset(start, i));
  const end = days[6] > now ? now : days[6],
    entries = range(state.entries, start, end);
  const totals = days.map((d) =>
    sum(entries.filter((e) => e.date === d).map(net)),
  );
  const previous = sum(
    range(state.entries, offset(start, -7), offset(end, -7)).map(net),
  );
  return {
    start,
    end,
    entries,
    days,
    totals,
    previous,
    hasPrev:
      offset(start, -7) >= state.created ||
      state.entries.some((e) => e.date < start),
    total: sum(totals),
    groups: categories.map((c) =>
      sum(entries.filter((e) => e.category === c).map(net)),
    ),
  };
}
function projection() {
  return forecast(
    state,
    today(),
    engine ? (a, b) => engine.rate(a, b) : undefined,
  );
}
function budgetLine(total) {
  if (!budget()) return "Set a monthly budget to compare your forecast.";
  const gap = budget() - total;
  return `~${format(Math.abs(gap), true)} ${gap < 0 ? "over" : "under"} your ${format(budget(), true)} budget.`;
}
function calendar() {
  const now = today(),
    count = day(monthEnd(now)).getDate(),
    at = day(now).getDate();
  const bars = Array.from(
    { length: count },
    (_, i) =>
      `<i style="background:${i < at ? "#e9e7e2" : i > count - 4 ? "#4a2019" : "#7a2c20"}"></i>`,
  ).join("");
  const left = Math.min(78, ((at - 0.5) / count) * 100);
  return `<div class="calendar">${bars}</div><div class="callabels"><span style="left:calc(${left}% - 14px)">TODAY</span><span style="right:0">${caps(monthEnd(now))}</span></div>`;
}
function insight() {
  const now = today(),
    w = weekData(0),
    lines = [];
  const pace = weekPace(state, now, state.weekStart)
    .filter((p) => p.avg > 0)
    .map((p) => ({ ...p, change: (p.now - p.avg) / p.avg }))
    .filter((p) => Math.abs(p.change) >= 0.15)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
  const due = billsDue(state, now, 7);
  const r = rebalance(state, now);
  if (pace)
    lines.push(
      `${short[pace.category]} spend is ${pace.change > 0 ? "up" : "down"} ${Math.round(Math.abs(pace.change) * 100)}% this week.`,
    );
  else if (w.total > 0) {
    const lead = w.groups.indexOf(Math.max(...w.groups));
    lines.push(
      `${short[categories[lead]]} leads this week at ${format(w.groups[lead])}.`,
    );
  }
  if (due.length && lines.length < (r ? 1 : 2))
    lines.push(
      `${due.length} bill${due.length > 1 ? "s" : ""} due this week · ${format(sum(due.map((b) => b.amount)), true)}.`,
    );
  if (r)
    lines.push(
      `Move ${format(r.amount, true)} → ${esc(r.goal ? r.goal.name : short[r.to])}?`,
    );
  if (!lines.length) lines.push("Log your first expense to start insights.");
  return { lines, r, pace, due, w };
}
function home() {
  const now = today(),
    m = monthCompare(state, now),
    due = billsDue(state, now, 14),
    ins = state.snooze === now ? null : insight();
  const agg = {};
  for (const e of state.entries) agg[e.date] = (agg[e.date] || 0) + net(e);
  const days = Array.from({ length: 56 }, (_, i) => offset(now, i - 55)),
    max = Math.max(1, ...days.map((d) => agg[d] || 0));
  const billIcon = (name) => {
    const n = name.toLowerCase();
    return /electric|power|light|gas/.test(n)
      ? "bolt"
      : /internet|wifi|wi-fi|broadband|net/.test(n)
        ? "wifi"
        : /phone|mobile/.test(n)
          ? "phone"
          : /water/.test(n)
            ? "drop"
            : /rent|home|house/.test(n)
              ? "house"
              : "receipt";
  };
  return (
    sec(
      `<div class="head"><div class="row"><div class="avatar">${esc(state.name.slice(0, 2).toUpperCase())}</div><div class="who"><strong>${esc(state.name)}</strong><small>spending pulse · ${state.currency.toLowerCase()}</small></div></div><span class="bellwrap">${round("bills", "bell", "Upcoming bills")}${due.length ? "<i></i>" : ""}</span></div>${title("Spent this month")}<div class="figure">${value(m.now)}${delta(m.now, m.prev, m.hasPrev ? signed(m.now - m.prev) : "first month", m.hasPrev)}</div><div class="actions">${[
        ["expense", "up", "Log expense"],
        ["refund", "down", "Log refund"],
        ["move", "swap", "Move budget"],
      ]
        .map(([cmd, i, l]) => button(cmd, icon(i) + l, ""))
        .join("")}</div>`,
    ) +
    (ins
      ? sec(
          `<div class="between">${title("AI assistant", true)}<span class="live">LIVE</span></div><div class="terminal">${ins.lines
            .map(
              (l, i) =>
                `<div class="${i === ins.lines.length - 1 ? "now" : ""}">&gt; ${l}${i === ins.lines.length - 1 ? '<i class="cursor"></i>' : ""}</div>`,
            )
            .join(
              "",
            )}</div><div class="btnrow">${ins.r ? button("suggest", "Move " + format(ins.r.amount, true), "btn primary") : state.entries.length ? button("analytics", "Weekly analytics", "btn primary") : button("expense", "Log expense", "btn primary")}${button("why", "Why?")}${button("later", "Later")}</div>`,
        )
      : "") +
    sec(
      `<div class="between">${title("Spending pulse")}<small>last 56 days</small></div><div class="heat">${days
        .map((d) => {
          const n = agg[d] || 0,
            level = n > 0 ? Math.max(1, Math.ceil((n / max) * 5)) : 0;
          return `<button type="button" data-action="day:${d}" aria-label="${d}, ${format(n)}" style="background:${heatColors[level]}"></button>`;
        })
        .join(
          "",
        )}</div><div class="between"><div class="scale"><span>less</span>${heatColors
        .slice(1)
        .map((c) => `<i style="background:${c}"></i>`)
        .join(
          "",
        )}<span>more</span></div><small>avg ${format(Math.round(sum(days.map((d) => agg[d] || 0)) / 56), true)}/day</small></div>`,
    ) +
    sec(
      `<div class="between" style="margin-bottom:8px">${title("Upcoming bills")}${button("bills", due.length + " due", "link")}</div>${
        due
          .slice(0, 3)
          .map(
            (b) =>
              `<button type="button" class="billrow" data-action="bill:${b.id}">${icon(billIcon(b.name))}<span class="name">${esc(b.name)}</span><span class="when">${caps(b.date)}</span><span>${format(b.amount)}</span></button>`,
          )
          .join("") || row("Add a recurring bill", icon("plus"), "newbill")
      }`,
    )
  );
}
function nice(x) {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, x)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= x);
}
const compact = (n) => {
  const v = n / 100,
    a = Math.abs(v);
  return a >= 1e6
    ? +(v / 1e6).toFixed(1) + "M"
    : a >= 1e4
      ? +(v / 1e3).toFixed(0) + "k"
      : a >= 1e3
        ? +(v / 1e3).toFixed(1) + "k"
        : String(+v.toFixed(0));
};
function chart(w) {
  const last = w.days.indexOf(w.end) + 1;
  const idx =
    selected === null ? Math.max(0, last - 1) : Math.min(selected, last - 1);
  const step = nice(Math.max(300, ...w.totals) / 3),
    lo = Math.min(0, ...w.totals),
    hi = step * 3;
  const y = (v) => 122 - ((v - lo) / (hi - lo)) * 92,
    base = y(0);
  let path = "";
  w.totals.forEach((v, i) => {
    if (i < last)
      path += (i ? " V" : "M0 ") + y(v).toFixed(1) + " H" + (i + 1) * 48;
  });
  const x = idx * 48 + 24;
  const label =
    stamp(w.days[idx], { weekday: "short" }).toUpperCase() +
    " " +
    format(w.totals[idx]);
  const width = label.length * 6 + 20,
    tip = Math.max(width / 2 + 1, Math.min(335 - width / 2, x));
  const grid = [1, 2, 3]
    .map(
      (k) =>
        `<path d="M0 ${y(step * k)}h336" stroke="#3a3a3c" stroke-dasharray="1.5 4"/><text x="335" y="${y(step * k) - 3}" text-anchor="end" font-size="7.5" fill="#5d5c5a">${compact(step * k)}</text>`,
    )
    .join("");
  return `<svg class="weekplot" role="img" aria-label="Daily spending chart" viewBox="0 0 336 132"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#ff5438" stop-opacity=".32"/><stop offset="1" stop-color="#ff5438" stop-opacity="0"/></linearGradient></defs>${grid}<path d="M0 ${base}h336" stroke="#3a3a3c" stroke-dasharray="1.5 4"/><path d="${path} V${base} H0 Z" fill="url(#fade)"/><path d="${path}" fill="none" stroke="#ff5438" stroke-width="1.8"/><path d="M${x} ${y(w.totals[idx]) + 4}V128" stroke="#8d8b88" stroke-width=".8" stroke-dasharray="2 3"/><rect x="${x - 4}" y="${y(w.totals[idx]) - 4}" width="8" height="8" rx="1" fill="#1b1b1c" stroke="#ff5438" stroke-width="1.6"/><rect x="${tip - width / 2}" y="1" width="${width}" height="19" rx="9.5" fill="#f1efea"/><text x="${tip}" y="14" text-anchor="middle" font-size="9" font-family="Pulse Mono, monospace" fill="#141414">${esc(label)}</text></svg><div class="daytabs">${w.days.map((d, i) => `<button type="button" ${i === idx ? 'class="sel"' : ""} aria-label="${d}" ${i >= last ? "disabled" : ""} data-action="selectday:${i}">${stamp(d, { weekday: "narrow" })}</button>`).join("")}</div>`;
}
function analytics() {
  const w = weekData(),
    p = projection();
  const pace = week === 0 ? weekPace(state, today(), state.weekStart) : null;
  const cat = categories
    .map((c, i) => ({
      c,
      i,
      v: w.groups[i],
      n: w.entries.filter((e) => e.category === c).length,
      pace: pace && pace[i],
    }))
    .filter((x) => x.n);
  const pos = sum(cat.map((x) => Math.max(0, x.v)));
  const periodLabel =
    week === 0
      ? "This week"
      : week === -1
        ? "Last week"
        : caps(w.start) + " – " + caps(w.days[6]);
  return (
    sec(
      pageHeader(
        button("period", periodLabel + " ⌄", "btn pill"),
        round("share", "share", "Share week"),
      ) +
        title("Total spent") +
        `<div class="figure">${value(w.total)}${delta(w.total, w.previous, "vs last week", w.hasPrev)}</div>` +
        chart(w),
    ) +
    sec(
      `<div class="between">${title("Breakdown")}<small>${cat.length} of ${categories.length}</small></div><div class="segments">${cat
        .filter((x) => x.v > 0)
        .sort((a, b) => b.v - a.v)
        .map((x) => `<i style="flex:${x.v};background:${colors[x.i]}"></i>`)
        .join("")}</div>${
        cat
          .map((x) => {
            let sub = `${x.n} ${x.c === "Bills" ? "payment" : "txn"}${x.n > 1 ? "s" : ""}`;
            if (x.pace && x.pace.avg > 0 && x.pace.now !== x.pace.avg)
              sub += ` · ${x.pace.now > x.pace.avg ? "↑" : "↓"} vs avg`;
            return `<button type="button" class="catrow" data-action="category:${x.i}"><i class="swatch" style="background:${colors[x.i]}"></i><span><span class="name">${esc(x.c)}</span><small>${sub}</small></span><i class="lead"></i><span class="amt">${format(x.v)}</span><span class="pct">${pos ? Math.round((Math.max(0, x.v) / pos) * 100) : 0}%</span></button>`;
          })
          .join("") || '<p class="empty">No entries this week.</p>'
      }`,
    ) +
    sec(
      `<button type="button" data-action="forecast" class="summary"><div class="between">${title("AI forecast", true)}${icon("next")}</div><div class="forecastline">&gt; ${p.ready ? "Month-end projection" : "Recorded + bills"}: ${format(p.total, true)}</div><small>${esc(budgetLine(p.total))}</small>${calendar()}</button>`,
    )
  );
}
function forecastView() {
  const p = projection(),
    over = budget() && p.total > budget();
  return (
    sec(
      pageHeader(`<span class="label">Month-end forecast</span>`) +
        title("Projected spend · " + stamp(today(), { month: "long" })) +
        `<div class="figure">${value(p.total)}</div>` +
        `<p class="${budget() ? (over ? "up" : "down") : "muted"}">${esc(budgetLine(p.total))}</p>` +
        calendar(),
    ) +
    sec(
      title("How it adds up") +
        row("Recorded this month", format(p.recorded), "month") +
        row("Unpaid bills", format(p.scheduled), "bills") +
        row(
          `${p.remaining} days × ${format(p.rate)}`,
          format(p.remaining * p.rate),
          "analyticsKeep",
          p.ready ? "estimated everyday spend" : "needs 7 days of history",
        ),
    ) +
    sec(
      title("Forecast basis", true) +
        `<p class="muted" style="font-size:11px">${p.ready ? "Recent days carry more weight in your daily average. Bill payments and one-off entries are excluded from the daily rate." : "Partial projection. After seven days of history with everyday spending, the forecast includes a daily estimate."}</p>` +
        button("analyticsKeep", "Back to weekly analytics", "btn wide"),
    )
  );
}
function wallet() {
  const now = today();
  const entries = state.entries
    .filter(
      (e) =>
        (!filter.from || e.date >= filter.from) &&
        (!filter.to || e.date <= filter.to) &&
        (!filter.cat || e.category === filter.cat) &&
        (!filter.kind || e.kind === filter.kind) &&
        (!search ||
          (e.merchant + " " + e.note + " " + e.category)
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const chip = (cmd, label, on) => button(cmd, label, on ? "on" : "");
  const thisWeek = weekStart(now, state.weekStart),
    thisMonth = now.slice(0, 7) + "-01";
  const custom =
    filter.from &&
    !(filter.from === thisWeek && filter.to === now) &&
    !(filter.from === thisMonth && filter.to === now);
  return (
    sec(
      `<div class="between" style="margin-bottom:12px">${title("Transactions")}${round("expense", "plus", "Log expense")}</div><input id="search" class="search" aria-label="Search transactions" placeholder="Search merchant, note or category" value="${esc(search)}"><div class="chips">${chip("fkind:", "All", !filter.kind)}${chip("fkind:expense", "Expenses", filter.kind === "expense")}${chip("fkind:refund", "Refunds", filter.kind === "refund")}<select id="fcat" aria-label="Category filter" class="${filter.cat ? "on" : ""}">${options([["", "All categories"], ...categories], filter.cat || "")}</select>${chip("fperiod:week", "This week", filter.from === thisWeek && filter.to === now)}${chip("fperiod:month", "This month", filter.from === thisMonth && filter.to === now)}${custom ? chip("fperiod:", (filter.from === filter.to ? caps(filter.from) : caps(filter.from) + "–" + caps(filter.to)) + " ×", true) : ""}</div>`,
    ) +
    sec(
      (entries.length
        ? `<div class="between" style="margin-bottom:4px">${title(entries.length + " entries")}<small>net ${format(sum(entries.map(net)))}</small></div>`
        : "") +
        (entries
          .map((e) =>
            asset(
              "edit:" + e.id,
              e.kind === "refund" ? "down" : catIcon[e.category],
              esc(e.merchant || e.category),
              caps(e.date) +
                " · " +
                esc(e.category) +
                (e.bill ? " · bill" : e.once ? " · one-off" : ""),
              e.kind === "refund"
                ? `<span class="green">−${format(e.amount)}</span>`
                : format(e.amount),
              e.note ? esc(e.note.slice(0, 24)) : "",
            ),
          )
          .join("") || '<p class="empty">No matching transactions.</p>'),
    )
  );
}
function budgetView() {
  const now = today(),
    total = budget(),
    rows = categoryMonth(state, now),
    spent = sum(rows.map((r) => r.spent)),
    r = rebalance(state, now);
  const elapsed = day(now).getDate() / day(monthEnd(now)).getDate();
  const used = total ? Math.round((spent / total) * 100) : 0;
  const withLimit = categories
    .map((c, i) => ({ c, i, v: state.limits[c] || 0 }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  const bars = Array.from({ length: 56 }, (_, k) => {
    if (!total) return `<i style="background:var(--tile)"></i>`;
    let acc = 0,
      at = ((k + 0.5) / 56) * total;
    const hit = withLimit.find((x) => (acc += x.v) >= at) || withLimit.at(-1);
    return `<i style="background:${colors[hit.i]}"></i>`;
  }).join("");
  const body =
    tab === "Categories"
      ? rows
          .map((x, i) => {
            const pct = x.limit ? Math.round((x.spent / x.limit) * 100) : 0;
            const cls = !x.limit
              ? "muted"
              : x.spent > x.limit
                ? "up"
                : x.projected > x.limit
                  ? "up"
                  : "down";
            return asset(
              "limit:" + i,
              catIcon[x.category],
              esc(x.category),
              `${x.count} txn${x.count === 1 ? "" : "s"} · ${total ? Math.round((x.limit / total) * 100) : 0}%`,
              format(x.spent),
              x.limit
                ? `<span class="${cls}">${cls === "up" ? "▲" : "▼"} ${pct}% of ${format(x.limit, true)}</span>`
                : "no limit",
            );
          })
          .join("")
      : tab === "Activity"
        ? state.moves
            .slice()
            .reverse()
            .map((m) =>
              asset(
                "tab:Activity",
                "swap",
                `${short[m.from]} → ${esc(moveTarget(m.to))}`,
                caps(m.date),
                format(m.amount),
              ),
            )
            .join("") || '<p class="empty">Budget moves appear here.</p>'
        : state.goals
            .map((g) =>
              asset(
                "goal:" + g.id,
                "up",
                esc(g.name),
                "target " + format(g.target, true),
                format(g.saved),
                `<span class="${g.saved >= g.target ? "down" : "muted"}">${Math.min(100, Math.round((g.saved / g.target) * 100))}%</span>`,
              ),
            )
            .join("") + button("goal", icon("plus") + "Add goal", "btn wide");
  let advice, pace, actions;
  if (r && !r.goal) {
    pace = `<small class="up">pace +${r.pace}%</small>`;
    advice = `${short[r.to]} is projected ${r.pace}% over its limit. Shift ${format(r.amount, true)} → ${short[r.to]} from ${short[r.from]}.`;
  } else if (r) {
    pace = `<small class="down">unused ${Math.abs(r.pace)}%</small>`;
    advice = `${short[r.from]} is ${Math.abs(r.pace)}% under pace. Shift ${format(r.amount, true)} → ${esc(r.goal.name)}.`;
  } else {
    pace = total ? `<small class="down">on pace</small>` : "";
    advice = total
      ? "All categories are on pace for their limits."
      : "Set category limits to get rebalance suggestions.";
  }
  actions = r
    ? button("suggest", "Apply", "btn primary") + button("rebalwhy", "Details")
    : total
      ? button("rebalwhy", "Details")
      : button("limit:0", "Set budget", "btn primary");
  return (
    sec(
      pageHeader(
        `<span class="label">Monthly budget</span>`,
        round("budgetmenu", "dots", "Budget options"),
        "home",
      ) +
        title("Total budget") +
        `<div class="figure">${value(total)}${
          total
            ? `<div class="delta"><b class="${spent > total * elapsed ? "up" : "down"}">${spent > total * elapsed ? "▲" : "▼"} ${used}% used</b>${signed(total - spent).replace("+", "")} left</div>`
            : `<div class="delta"><b>&nbsp;</b>no limits yet</div>`
        }</div><div class="bars">${bars}</div><div class="legend">${(withLimit.length
          ? withLimit
          : categories.slice(0, 4).map((c, i) => ({ c, i, v: 0 }))
        )
          .slice(0, 4)
          .map(
            (x) =>
              `<span><i class="swatch" style="background:${colors[x.i]}"></i>${short[x.c]}<b>${total ? Math.round((x.v / total) * 100) : 0}%</b></span>`,
          )
          .join(
            "",
          )}</div><div class="btnrow">${button("limit:0", icon("plus") + "Set budget", "btn caps")}${button("move", icon("swap") + "Move budget", "btn caps primary")}</div>`,
    ) +
    sec(
      `<div class="tabs">${["Categories", "Activity", "Goals"].map((s) => button("tab:" + s, s, s === tab ? "current" : "")).join("")}</div>` +
        body,
    ) +
    sec(
      `<div class="between">${title("AI rebalance", true)}${pace}</div><div class="terminal"><div class="now">&gt; ${advice}</div></div><div class="btnrow">${actions}</div>`,
    )
  );
}
function moveTarget(to) {
  if (!to.startsWith("goal:")) return short[to] || to;
  const g = state.goals.find((x) => "goal:" + x.id === to);
  return g ? g.name : "Goal";
}
function profile() {
  const r = state.reminders || { bills: false, daily: false, time: "20:00" };
  const onoff = (v) =>
    `<span class="${v ? "down" : "muted"}">${v ? "On" : "Off"}</span>`;
  return (
    sec(
      `<div class="head" style="margin:0"><div class="row"><div class="avatar">${esc(state.name.slice(0, 2).toUpperCase())}</div><div class="who"><strong>${esc(state.name)}</strong><small>${state.currency} · ${state.weekStart ? "Monday" : "Sunday"} week start</small></div></div>${round("settings", "edit", "Profile settings")}</div>`,
    ) +
    sec(
      title("Reminders") +
        row(
          "Bill reminders",
          onoff(r.bills),
          "remind:bills",
          "a day before and on the due date",
        ) +
        row(
          "Daily log reminder",
          onoff(r.daily),
          "remind:daily",
          "if nothing is logged that day",
        ) +
        row("Reminder time", r.time, "remindtime"),
    ) +
    sec(
      title("Your data") +
        row("Export transactions", "CSV ›", "csv") +
        row("Back up ledger", "JSON ›", "backup") +
        row("Restore backup", "›", "restore"),
    ) +
    sec(
      title("Spending Pulse") +
        `<p class="muted" style="font-size:11px">Offline personal spending tracker. Your ledger stays on this phone. AI explanations are optional and send only totals.</p><small>Version 0.2.0</small>`,
    )
  );
}
function bills() {
  const now = today(),
    month = now.slice(0, 7),
    due = billsDue(state, now, 31),
    skipped = state.bills.filter((b) => b.skipped.includes(month));
  return (
    sec(
      pageHeader(
        `<span class="label">Recurring bills</span>`,
        round("newbill", "plus", "Add monthly bill"),
      ) +
        title("Due in the next 31 days") +
        (due
          .map((b) =>
            asset(
              "bill:" + b.id,
              "receipt",
              esc(b.name),
              (b.date < now ? "overdue · " : "") + caps(b.date),
              format(b.amount),
              "",
              b.date <= offset(now, 1),
            ),
          )
          .join("") || '<p class="empty">No unpaid bills.</p>'),
    ) +
    (skipped.length
      ? sec(
          title("Skipped this month") +
            skipped
              .map((b) => row(esc(b.name), "Undo skip", "unskip:" + b.id))
              .join(""),
        )
      : "") +
    sec(
      title("Schedules") +
        (state.bills
          .map((b) =>
            row(
              esc(b.name),
              format(b.amount) + " ›",
              "schedule:" + b.id,
              "monthly · day " + b.due,
            ),
          )
          .join("") || '<p class="empty">No schedules yet.</p>') +
        button(
          "newbill",
          icon("plus") + "Add monthly bill",
          "btn wide primary",
        ),
    )
  );
}
function render() {
  const views = {
    home,
    analytics,
    forecast: forecastView,
    wallet,
    budget: budgetView,
    profile,
    bills,
  };
  $("#app").innerHTML = views[page]();
  $("#nav").innerHTML = ["home", "wallet", "analytics", "budget", "profile"]
    .map((v, i) => {
      const name = ["Home", "Transactions", "Analytics", "Budget", "Profile"][
          i
        ],
        active = page === v || (v === "analytics" && page === "forecast");
      return `<button type="button" aria-label="${name}" data-action="${v}" class="${active ? "active" : ""}">${icon(v)}${active ? name : ""}</button>`;
    })
    .join("");
  const field = $("#search");
  if (field)
    field.oninput = () => {
      search = field.value;
      render();
      $("#search").focus();
      $("#search").setSelectionRange(search.length, search.length);
    };
  const fcat = $("#fcat");
  if (fcat)
    fcat.onchange = () => {
      filter = { ...filter, cat: fcat.value || undefined };
      render();
    };
  const plot = $(".weekplot");
  if (plot) {
    const w = weekData();
    const choose = (event) => {
      const rect = plot.getBoundingClientRect();
      const index = Math.min(
        w.days.indexOf(w.end),
        Math.max(0, Math.floor((7 * (event.clientX - rect.left)) / rect.width)),
      );
      if (index === selected) return;
      selected = index;
      const template = document.createElement("template");
      template.innerHTML = chart(w);
      plot.innerHTML = template.content.firstElementChild.innerHTML;
      plot.nextElementSibling.innerHTML =
        template.content.lastElementChild.innerHTML;
    };
    plot.onpointerdown = (e) => {
      plot.setPointerCapture(e.pointerId);
      choose(e);
    };
    plot.onpointermove = (e) => {
      if (plot.hasPointerCapture(e.pointerId)) choose(e);
    };
  }
}
function dialog(name, body, save, handler) {
  formHandler = handler;
  const sheet = $("#sheet");
  if (sheet.open) sheet.close();
  sheet.innerHTML = `<div class="between"><h2>${esc(name)}</h2>${round("close", "close", "Close")}</div><form>${body}<p class="error" role="alert"></p>${save ? `<button class="btn primary wide" type="submit">${esc(save)}</button>` : ""}</form>`;
  sheet.showModal();
}
const field = (label, name, value = "", extra = "") =>
  `<label>${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`;
const select = (label, name, values, current) =>
  `<label>${label}<select name="${name}">${options(values, current)}</select></label>`;
const amountField = (v = "", name = "amount", label = "Amount") =>
  field(
    label,
    name,
    v,
    'type="number" min=".01" max="999999999.99" step=".01" required inputmode="decimal"',
  );
function entry(kind, existing, bill) {
  const now = today(),
    e = existing || {},
    linked = Boolean(e.bill || bill);
  const earliest =
    bill && bill.period + "-01" <= now ? ` min="${bill.period}-01"` : "";
  dialog(
    existing
      ? "Edit entry"
      : bill
        ? "Mark " + bill.name + " paid"
        : kind === "refund"
          ? "Log refund"
          : "Log expense",
    amountField(
      existing
        ? (e.amount / 100).toFixed(2)
        : bill
          ? (bill.amount / 100).toFixed(2)
          : "",
    ) +
      field(
        "Merchant",
        "merchant",
        e.merchant || bill?.name || "",
        'maxlength="100"',
      ) +
      select(
        "Category",
        "category",
        linked ? ["Bills"] : categories,
        e.category || "Food & dining",
      ) +
      field(
        "Date",
        "date",
        e.date || now,
        `type="date" max="${now}"${earliest} required`,
      ) +
      field("Note", "note", e.note || "", 'maxlength="250"') +
      (linked
        ? ""
        : `<label class="check"><input type="checkbox" name="once" ${e.once ? "checked" : ""}>One-off (leave out of the daily average)</label>`) +
      (existing
        ? button("delete:" + e.id, "Delete entry", "btn hot wide")
        : ""),
    existing ? "Save changes" : "Save " + kind,
    (d) => {
      const item = {
        ...e,
        id: e.id || id(),
        amount: cents(d.amount),
        kind,
        date: d.date,
        merchant: d.merchant.trim(),
        note: d.note.trim(),
        category: d.category,
        once: !!d.once,
      };
      if (item.date > now || item.amount <= 0)
        throw Error("Check date and amount.");
      if (bill) {
        if (earliest && item.date < bill.period + "-01")
          throw Error("Use a date in the bill's month.");
        item.bill = bill.id;
        item.period = bill.period;
      }
      commit((s) => {
        if (
          bill &&
          s.entries.some((x) => x.bill === bill.id && x.period === item.period)
        )
          throw Error("Already paid.");
        if (existing)
          s.entries[s.entries.findIndex((x) => x.id === e.id)] = item;
        else s.entries.push(item);
      });
      notify(
        existing ? "Entry updated" : bill ? "Bill marked paid" : "Entry saved",
      );
      if (existing || bill) return;
      week = Math.round(
        (day(weekStart(item.date, state.weekStart)) -
          day(weekStart(now, state.weekStart))) /
          604800000,
      );
      selected = (day(item.date).getDay() - state.weekStart + 7) % 7;
      go("analytics");
    },
  );
  if (!linked && !existing) {
    const m = $("[name=merchant]"),
      c = $("[name=category]");
    let manual = false;
    c.onchange = () => (manual = true);
    m.onblur = () => {
      const suggested = suggestCategory(state.entries, m.value);
      if (suggested && !manual) c.value = suggested;
    };
  }
}
function limit(i = 0) {
  const c = categories[i];
  dialog(
    "Category limit",
    select("Category", "category", categories, c) +
      field(
        "Monthly limit",
        "limit",
        (state.limits[c] || 0) / 100,
        'type="number" min="0" step=".01" required inputmode="decimal"',
      ),
    "Save limit",
    (d) => commit((s) => (s.limits[d.category] = cents(d.limit))),
  );
  $("[name=category]").onchange = (e) =>
    ($("[name=limit]").value = (state.limits[e.target.value] || 0) / 100);
}
function move(pre) {
  const targets = [
    ...categories,
    ...state.goals.map((g) => ["goal:" + g.id, "Goal · " + g.name]),
  ];
  dialog(
    pre ? "Review budget move" : "Move budget",
    select("From", "from", categories, pre?.from || categories[0]) +
      select("To", "to", targets, pre?.to || categories[1]) +
      amountField(pre ? (pre.amount / 100).toFixed(2) : "") +
      `<div class="preview" id="preview"></div>`,
    "Confirm move",
    (d) => {
      commit((s) =>
        applyMove(s, {
          from: d.from,
          to: d.to,
          amount: cents(d.amount),
          date: today(),
        }),
      );
      notify("Budget moved");
    },
  );
  const form = $("#sheet form");
  const show = () => {
    const d = Object.fromEntries(new FormData(form));
    let n = 0;
    try {
      n = cents(d.amount);
    } catch {}
    const from = state.limits[d.from] || 0;
    const goal = d.to.startsWith("goal:")
      ? state.goals.find((g) => "goal:" + g.id === d.to)
      : null;
    const to = goal ? goal.saved : state.limits[d.to] || 0;
    $("#preview").innerHTML =
      d.from === d.to
        ? "Choose two different categories."
        : n > from
          ? `${short[d.from]} has only ${format(from)} to move.`
          : `Preview<br>${short[d.from]} limit <b>${format(from)} → ${format(from - n)}</b><br>${goal ? esc(goal.name) + " saved" : short[d.to] + " limit"} <b>${format(to)} → ${format(to + n)}</b><br>Your ledger entries do not change.`;
  };
  form.oninput = show;
  show();
}
function schedule(b) {
  dialog(
    b ? "Edit schedule" : "New monthly bill",
    field("Bill name", "name", b?.name, 'required maxlength="80"') +
      amountField(b ? b.amount / 100 : "") +
      `<div class="formline">${field(
        "First due date",
        "start",
        b?.start || today(),
        'type="date" required',
      )}${field(
        "Due day",
        "due",
        b?.due || day(today()).getDate(),
        'type="number" min="1" max="31" required',
      )}</div>` +
      (b
        ? button("removebill:" + b.id, "Remove schedule", "btn hot wide")
        : ""),
    "Save schedule",
    (d) => {
      const item = {
        id: b?.id || id(),
        name: d.name.trim(),
        amount: cents(d.amount),
        start: d.start,
        due: +d.due,
        skipped: b?.skipped || [],
      };
      if (!item.name) throw Error("Give this bill a name.");
      commit((s) => {
        if (b) s.bills[s.bills.findIndex((n) => n.id === b.id)] = item;
        else s.bills.push(item);
      });
      go("bills");
    },
  );
}
function goal(g) {
  dialog(
    g ? "Update goal" : "New goal",
    field("Name", "name", g?.name, 'required maxlength="80"') +
      `<div class="formline">${field(
        "Target",
        "target",
        g ? g.target / 100 : "",
        'type="number" min=".01" step=".01" required inputmode="decimal"',
      )}${field(
        "Saved so far",
        "saved",
        g ? g.saved / 100 : "0",
        'type="number" min="0" step=".01" required inputmode="decimal"',
      )}</div>` +
      (g ? button("removegoal:" + g.id, "Remove goal", "btn hot wide") : ""),
    "Save goal",
    (d) =>
      commit((s) => {
        const v = {
          id: g?.id || id(),
          name: d.name.trim(),
          target: cents(d.target),
          saved: cents(d.saved),
        };
        if (g) s.goals[s.goals.findIndex((x) => x.id === g.id)] = v;
        else s.goals.push(v);
      }),
  );
}
function csvText() {
  const cell = (v) =>
    '"' +
    String(v)
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return [
    ["Date", "Type", "Category", "Amount", "Currency", "Merchant", "Note"],
    ...state.entries.map((e) => [
      e.date,
      e.kind,
      e.category,
      (net(e) / 100).toFixed(2),
      state.currency,
      e.merchant,
      e.note,
    ]),
  ]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
}
function restoreBackup(body) {
  try {
    const s = JSON.parse(body);
    if (!validate(s)) throw Error();
    dialog(
      "Restore backup?",
      `<p>Replace this ledger with ${s.entries.length} entries from the selected backup?</p>`,
      "Restore ledger",
      () => {
        commit((n) => {
          for (const k of Object.keys(n)) delete n[k];
          Object.assign(n, s);
        });
        syncReminders();
        go("home");
      },
    );
  } catch {
    notify("Invalid Spending Pulse backup.");
  }
}
function syncReminders() {
  const r = state.reminders;
  if (engine && engine.reminders)
    engine.reminders(!!r && (r.bills || r.daily), r ? r.time : "20:00");
}
function whyDialog() {
  const { pace, due, r, w } = insight();
  const all = weekPace(state, today(), state.weekStart);
  dialog(
    "Behind this insight",
    `<p class="muted">${stamp(w.start)} – ${stamp(w.end)} · ${w.entries.length} entries this week, compared with the same days of up to 4 earlier weeks.</p>` +
      all
        .map((p, i) =>
          row(
            esc(p.category),
            format(p.now),
            "insightcat:" + i,
            p.avg === null ? "no earlier weeks yet" : "usual " + format(p.avg),
          ),
        )
        .join("") +
      (due.length
        ? `<p class="muted">Bills due in 7 days: ${due.map((b) => esc(b.name) + " " + format(b.amount)).join(", ")}.</p>`
        : "") +
      (r ? rebalanceText(r) : "") +
      (pace ? "" : "") +
      button("assist", "Ask for an AI explanation", "btn primary wide"),
  );
}
function rebalanceText(r) {
  const src = r.source;
  return r.goal
    ? `<div class="preview">${short[r.from]}: spent ${format(src.spent)}, projected ${format(src.projected)} of a ${format(src.limit)} limit.<br>Suggested: move ${format(r.amount)} to ${esc(r.goal.name)} (${format(r.goal.saved)} of ${format(r.goal.target)} saved).</div>`
    : `<div class="preview">${short[r.to]}: spent ${format(r.over.spent)}, projected <b>${format(r.over.projected)}</b> against a ${format(r.over.limit)} limit.<br>${short[r.from]}: projected ${format(src.projected)} of ${format(src.limit)}.<br>Projection = one-offs and bills + everyday spend × days in month ÷ days so far.</div>`;
}
function act(raw) {
  const cut = raw.indexOf(":"),
    cmd = cut < 0 ? raw : raw.slice(0, cut),
    arg = cut < 0 ? undefined : raw.slice(cut + 1),
    b = state.bills.find((x) => x.id === arg),
    e = state.entries.find((x) => x.id === arg);
  switch (cmd) {
    case "back":
      appBack();
      break;
    case "assist": {
      const w = weekData(0),
        p = projection();
      const summary = {
        currency: state.currency,
        weekFrom: w.start,
        weekThrough: w.end,
        netSpend: w.total / 100,
        byCategory: Object.fromEntries(
          categories.map((c, i) => [c, w.groups[i] / 100]),
        ),
        monthRecorded: p.recorded / 100,
        unpaidBills: p.scheduled / 100,
        forecast: p.total / 100,
        hasDailyEstimate: p.ready,
        monthlyBudget: budget() / 100,
      };
      if (!engine) {
        notify("AI explanations are available in the Android app.");
        break;
      }
      engine.explain(JSON.stringify(summary));
      break;
    }
    case "why":
      whyDialog();
      break;
    case "suggest": {
      const r = rebalance(state, today());
      if (r) move(r);
      break;
    }
    case "rebalwhy": {
      const r = rebalance(state, today()),
        rows = categoryMonth(state, today()).filter((x) => x.limit);
      dialog(
        "Rebalance details",
        (r ? rebalanceText(r) : "") +
          (rows
            .map((x) =>
              row(
                esc(x.category),
                format(x.projected),
                "category:" + categories.indexOf(x.category),
                `spent ${format(x.spent)} · limit ${format(x.limit)}`,
              ),
            )
            .join("") || '<p class="empty">No category limits yet.</p>') +
          `<p class="muted">Right column: projected month-end spend for each category.</p>`,
      );
      break;
    }
    case "budgetmenu":
      dialog(
        "Budget",
        row("Set a category limit", "›", "limit:0") +
          row("Move budget", "›", "move") +
          row("Recurring bills", "›", "bills") +
          row("Add savings goal", "›", "goal"),
      );
      break;
    case "insightcat":
      $("#sheet").close();
      {
        const w = weekData(0);
        details({ from: w.start, to: w.end, cat: categories[+arg] });
      }
      break;
    case "later":
      commit((s) => (s.snooze = today()));
      render();
      notify("Assistant hidden until tomorrow");
      break;
    case "close":
      $("#sheet").close();
      break;
    case "home":
    case "wallet":
    case "profile":
    case "budget":
    case "analytics":
      if ($("#sheet").open) $("#sheet").close();
      navigate(cmd);
      break;
    case "analyticsKeep":
      go("analytics");
      break;
    case "forecast":
    case "bills":
      if ($("#sheet").open) $("#sheet").close();
      go(cmd);
      break;
    case "expense":
    case "refund":
      entry(cmd);
      break;
    case "edit":
      if (e) entry(e.kind, e);
      break;
    case "delete":
      dialog(
        "Delete entry?",
        `<p>Remove this ${e.kind} of ${format(e.amount)}?</p>`,
        "Delete entry",
        () => {
          commit((s) => (s.entries = s.entries.filter((x) => x.id !== arg)));
          notify("Entry deleted");
        },
      );
      break;
    case "day":
      details({ from: arg, to: arg });
      break;
    case "category": {
      if ($("#sheet").open) $("#sheet").close();
      const w = page === "budget" ? null : weekData();
      details(
        w
          ? { from: w.start, to: w.end, cat: categories[+arg] }
          : {
              from: today().slice(0, 7) + "-01",
              to: today(),
              cat: categories[+arg],
            },
      );
      break;
    }
    case "month":
      details({ from: today().slice(0, 7) + "-01", to: today() });
      break;
    case "fkind":
      filter = { ...filter, kind: arg || undefined };
      render();
      break;
    case "fperiod": {
      const now = today();
      filter = {
        ...filter,
        from:
          arg === "week"
            ? weekStart(now, state.weekStart)
            : arg === "month"
              ? now.slice(0, 7) + "-01"
              : undefined,
        to: arg ? now : undefined,
      };
      render();
      break;
    }
    case "selectday":
      selected = +arg;
      render();
      break;
    case "period":
      dialog(
        "Select week",
        `<div class="btnrow" style="margin-top:12px">${button("weekjump:0", "This week")}${button("weekjump:-1", "Last week")}${button("weekjump:-2", "2 weeks ago")}</div>` +
          field(
            "Or pick a date in the week",
            "date",
            weekData().start,
            `type="date" max="${today()}" required`,
          ),
        "Show week",
        (d) => {
          week = Math.round(
            (day(weekStart(d.date, state.weekStart)) -
              day(weekStart(today(), state.weekStart))) /
              604800000,
          );
          selected = null;
        },
      );
      break;
    case "weekjump":
      week = +arg;
      selected = null;
      $("#sheet").close();
      render();
      break;
    case "share": {
      const w = weekData(),
        msg = `Spending Pulse · ${stamp(w.start)}–${stamp(w.end)} · Net spend ${format(w.total)}${
          w.groups.some((v) => v)
            ? " · " +
              categories
                .map((c, i) =>
                  w.groups[i] ? `${short[c]} ${format(w.groups[i])}` : "",
                )
                .filter(Boolean)
                .join(", ")
            : ""
        }`;
      dialog("Share weekly summary", `<p>${esc(msg)}</p>`, "Share", () => {
        if (engine) engine.share(msg);
        else navigator.clipboard?.writeText(msg);
      });
      break;
    }
    case "tab":
      tab = arg;
      render();
      break;
    case "limit":
      limit(+arg || 0);
      break;
    case "move":
      move();
      break;
    case "goal":
      goal(state.goals.find((x) => x.id === arg));
      break;
    case "removegoal":
      dialog(
        "Remove goal?",
        "<p>Budget moves already made stay in Activity.</p>",
        "Remove goal",
        () => commit((s) => (s.goals = s.goals.filter((x) => x.id !== arg))),
      );
      break;
    case "schedule":
      schedule(b);
      break;
    case "newbill":
      schedule();
      break;
    case "bill": {
      const occ = billsDue(state, today(), 31).find((x) => x.id === arg);
      if (!occ) {
        schedule(b);
        break;
      }
      dialog(
        b.name,
        `<p>${format(occ.amount)} · due ${stamp(occ.date)}</p><div class="btnrow">` +
          button("pay:" + arg, "Mark paid", "btn primary") +
          (occ.period === today().slice(0, 7)
            ? button("skip:" + arg, "Skip this month")
            : "") +
          button("schedule:" + arg, "Edit schedule") +
          "</div>",
      );
      break;
    }
    case "pay": {
      const occ = billsDue(state, today(), 31).find((x) => x.id === arg);
      if (occ) entry("expense", null, occ);
      break;
    }
    case "skip":
      commit((s) =>
        s.bills.find((x) => x.id === arg).skipped.push(today().slice(0, 7)),
      );
      $("#sheet").close();
      render();
      notify("Skipped for this month");
      break;
    case "unskip":
      commit((s) => {
        const bill = s.bills.find((x) => x.id === arg);
        bill.skipped = bill.skipped.filter((m) => m !== today().slice(0, 7));
      });
      render();
      break;
    case "removebill":
      dialog(
        "Remove schedule?",
        "<p>Existing payments stay in your ledger.</p>",
        "Remove schedule",
        () => commit((s) => (s.bills = s.bills.filter((x) => x.id !== arg))),
      );
      break;
    case "remind": {
      commit((s) => {
        s.reminders = s.reminders || {
          bills: false,
          daily: false,
          time: "20:00",
        };
        s.reminders[arg] = !s.reminders[arg];
      });
      syncReminders();
      render();
      break;
    }
    case "remindtime":
      dialog(
        "Reminder time",
        field(
          "Time",
          "time",
          state.reminders?.time || "20:00",
          'type="time" required',
        ),
        "Save time",
        (d) => {
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time))
            throw Error("Choose a time.");
          commit((s) => {
            s.reminders = s.reminders || {
              bills: false,
              daily: false,
              time: "20:00",
            };
            s.reminders.time = d.time;
          });
          syncReminders();
        },
      );
      break;
    case "settings": {
      const locked =
        state.entries.length ||
        state.bills.length ||
        budget() ||
        state.goals.length ||
        state.moves.length;
      dialog(
        "Profile settings",
        field("Display name", "name", state.name, 'required maxlength="40"') +
          select(
            "Ledger currency",
            "currency",
            locked ? [state.currency] : ["PKR", "USD", "EUR", "GBP"],
            state.currency,
          ) +
          select(
            "Week starts",
            "start",
            ["Monday", "Sunday"],
            state.weekStart ? "Monday" : "Sunday",
          ),
        "Save settings",
        (d) =>
          commit((s) => {
            s.name = d.name.trim() || "Personal tracker";
            s.currency = d.currency;
            s.weekStart = d.start === "Monday" ? 1 : 0;
          }),
      );
      break;
    }
    case "csv":
    case "backup":
      if (engine)
        engine.exportFile(
          cmd === "csv" ? csvText() : JSON.stringify(state),
          cmd === "csv",
        );
      else notify("Export is available in the Android app.");
      break;
    case "restore":
      if (engine) engine.restoreFile();
      else notify("Restore is available in the Android app.");
      break;
  }
}
function appBack() {
  if ($("#sheet").open) {
    $("#sheet").close();
    return true;
  }
  if (page === "home") return false;
  go(page === "forecast" ? "analytics" : "home");
  return true;
}
document.addEventListener("click", (event) => {
  const b = event.target.closest("[data-action]");
  if (b) {
    try {
      act(b.dataset.action);
    } catch (err) {
      notify(err.message);
    }
  }
});
$("#sheet").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    formHandler?.(Object.fromEntries(new FormData(event.target)));
    $("#sheet").close();
    render();
  } catch (err) {
    $(".error").textContent = err.message;
  }
});
render();
if (loadFailed)
  notify("Saved data could not be read. Restore a backup in Profile.");
