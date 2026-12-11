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
const raw = engine ? engine.load() : localStorage.getItem("pulse");
let state = raw ? JSON.parse(raw) : initial(today());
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
  "#949198",
  "#625f65",
  "#995540",
  "#b69787",
];
const heatColors = [
  "#292829",
  "#422825",
  "#633129",
  "#89392c",
  "#bc452f",
  "#ff5438",
];
const budget = () => sum(Object.values(state.limits));
const format = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: state.currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n / 100);
const stamp = (d, opts = { month: "short", day: "numeric" }) =>
  day(d).toLocaleDateString("en-US", opts);
const value = (n) => {
  const [w, f] = format(n).split(".");
  return `<div class="big">${esc(w)}<em>.${f}</em></div>`;
};
const button = (cmd, label, cls = "btn") =>
  `<button type="button" data-action="${esc(cmd)}" class="${cls}">${label}</button>`;
const round = (cmd, s, label) =>
  `<button class="round" data-action="${esc(cmd)}" aria-label="${label}">${icon(s)}</button>`;
const title = (s, flag = false) =>
  `<div class="eyebrow">${flag ? '<i class="dot"></i>' : ""}${s}</div>`;
const pageHeader = (s, side = "") =>
  `<div class="head">${round("back", "back", "Back")}<span class="label">${s}</span>${side || '<span style="width:42px"></span>'}</div>`;
const sec = (s) => `<section>${s}</section>`;
const row = (s, v, cmd, sub = "") =>
  `<button class="listrow" data-action="${esc(cmd)}"><span>${s}${sub ? `<small>${sub}</small>` : ""}</span><span>${v}</span></button>`;
const options = (values, chosen) =>
  values
    .map((v) => `<option ${v === chosen ? "selected" : ""}>${esc(v)}</option>`)
    .join("");
function notify(msg) {
  $("#toast").textContent = msg;
  $("#toast").className = "show";
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").className = ""), 2300);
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
function weekData() {
  const now = today(),
    start = offset(weekStart(now, state.weekStart), 7 * week);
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
function limitsText(total) {
  return budget()
    ? `${format(Math.abs(budget() - total))} ${total > budget() ? "over" : "under"} your ${format(budget())} budget`
    : "Set a monthly budget to compare your forecast.";
}
function calendar() {
  let count = day(monthEnd(today())).getDate(),
    now = day(today()).getDate();
  return `<div class="calendar">${Array.from({ length: count }, (_, i) => `<i style="background:${i + 1 === now ? "#ff5438" : i < now ? "#e7e5e1" : "#833a2e"}"></i>`).join("")}</div><div class="between label"><span>Day 01</span><span>Today · ${now}</span><span>${count}</span></div>`;
}
function home() {
  const now = today(),
    w = weekData(),
    p = projection(),
    pending = pendingBills(state, now);
  const agg = {};
  for (const e of state.entries) agg[e.date] = (agg[e.date] || 0) + net(e);
  const days = Array.from({ length: 56 }, (_, i) => offset(now, i - 55)),
    max = Math.max(1, ...days.map((d) => agg[d] || 0));
  const leading = w.groups.indexOf(Math.max(...w.groups));
  let message =
    w.total > 0
      ? `${categories[leading]} leads this week at ${format(w.groups[leading])}.`
      : "Log your first expense to see a weekly spending insight.";
  return (
    sec(
      `<div class="head"><div class="row"><div class="avatar">${esc(state.name.slice(0, 2).toUpperCase())}</div><div><strong>${esc(state.name)}</strong><br><small>Spending Pulse</small></div></div>${round("bills", "bell", "Upcoming bills")}</div>${title("Spent this month")}${value(p.recorded)}<div class="actions">${[
        ["expense", "up", "Log expense"],
        ["refund", "down", "Log refund"],
        ["move", "swap", "Move budget"],
      ]
        .map(([cmd, i, l]) => button(cmd, icon(i) + l, ""))
        .join("")}</div>`,
    ) +
    (state.snooze === now
      ? ""
      : sec(
          `<div class="between">${title("Spending insight", true)}<small class="green">THIS WEEK</small></div><p>${esc(message)}</p>${button("analytics", "Weekly analytics →", "btn primary")} ${button("why", "Why?")} ${button("later", "Later")}`,
        )) +
    sec(
      `<div class="between">${title("Spending pulse")}<small>last 56 days</small></div><div class="heat">${days
        .map((d) => {
          let n = agg[d] || 0,
            level = n > 0 ? Math.max(1, Math.ceil((n / max) * 5)) : 0;
          return `<button data-action="day:${d}" aria-label="${d}, ${format(n)}" style="background:${heatColors[level]}"></button>`;
        })
        .join(
          "",
        )}</div><div class="between"><div class="scale">less ${heatColors.map((c) => `<i style="background:${c}"></i>`).join("")} more</div><small>avg ${format(Math.round(sum(days.map((d) => agg[d] || 0)) / 56))}/day</small></div>`,
    ) +
    sec(
      `<div class="between">${title("Upcoming bills")}${button("bills", pending.length + " due ›", "btn hot")}</div>${
        pending
          .slice(0, 3)
          .map((b) =>
            row(esc(b.name), format(b.amount), "bill:" + b.id, stamp(b.date)),
          )
          .join("") || row("Add a recurring bill", icon("plus"), "newbill")
      }`,
    )
  );
}
function chart(w) {
  const idx = selected === null ? Math.max(0, w.days.indexOf(w.end)) : selected;
  const lo = Math.min(0, ...w.totals),
    hi = Math.max(100, ...w.totals);
  const y = (v) => 122 - ((v - lo) / (hi - lo)) * 86,
    base = y(0);
  let path = "";
  w.totals.forEach((v, i) => {
    if (w.days[i] <= w.end)
      path += (i ? " V" : "M0 ") + y(v) + " H" + (i + 1) * 48;
  });
  const last = w.days.indexOf(w.end) + 1,
    x = idx * 48 + 24,
    tip = Math.max(49, Math.min(287, x));
  const display =
    stamp(w.days[idx], { weekday: "short" }).toUpperCase() +
    " " +
    format(w.totals[idx]);
  return `<svg class="weekplot" role="img" aria-label="Daily spending chart" viewBox="0 0 336 136"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#ff5438" stop-opacity=".28"/><stop offset="1" stop-color="#ff5438" stop-opacity=".03"/></linearGradient></defs>${[36, 65, 94, 122].map((h) => `<path d="M0 ${h}h336" stroke="#414144" stroke-dasharray="2 4"/>`).join("")}<path d="${path} V${base} H0 Z" fill="url(#fade)"/><path d="${path}" fill="none" stroke="#ff5438" stroke-width="2.1"/><path d="M${x} ${y(w.totals[idx])}V125" stroke="#888" stroke-dasharray="2 3"/><rect x="${x - 4}" y="${y(w.totals[idx]) - 4}" width="8" height="8" rx="1" fill="#1c1c1e" stroke="#ff5438" stroke-width="2"/><rect x="${tip - 48}" y="1" width="96" height="22" rx="11" fill="#f3f2ee"/><text x="${tip}" y="16" text-anchor="middle" font-size="10" fill="#141414">${esc(display)}</text></svg><div class="daytabs">${w.days.map((d, i) => `<button ${i === idx ? 'class="sel"' : ""} aria-label="${d}" ${i >= last ? "disabled" : ""} data-action="selectday:${i}">${stamp(d, { weekday: "narrow" })}</button>`).join("")}</div>`;
}
function analytics() {
  const w = weekData(),
    p = projection(),
    delta = w.total - w.previous;
  const change =
    w.previous > 0
      ? `${delta > 0 ? "↑" : "↓"} ${Math.abs((delta / w.previous) * 100).toFixed(1)}%`
      : format(delta);
  const cat = categories
    .map((c, i) => ({
      c,
      i,
      v: w.groups[i],
      n: w.entries.filter((e) => e.category === c).length,
    }))
    .filter((x) => x.n);
  const pos = sum(cat.map((x) => Math.max(0, x.v)));
  return (
    sec(
      pageHeader(
        button(
          "period",
          week === 0 ? "This week ⌄" : stamp(w.start) + " ⌄",
          "btn",
        ),
        round("share", "share", "Share week"),
      ) +
        title("Total spent") +
        `<div class="between">${value(w.total)}<div><small class="${delta <= 0 ? "green" : "hot"}">${change}</small><br><small>vs last week</small></div></div>` +
        chart(w),
    ) +
    sec(
      `<div class="between">${title("Breakdown")}<small>${cat.length} categories</small></div><div class="allocation">${cat
        .filter((x) => x.v > 0)
        .map((x) => `<i style="flex:${x.v};background:${colors[x.i]}"></i>`)
        .join(
          "",
        )}</div>${cat.map((x) => row(`<i class="swatch" style="background:${colors[x.i]}"></i> ${esc(x.c)}`, `${format(x.v)} <small>${pos ? Math.round((Math.max(0, x.v) / pos) * 100) : 0}% of positive category spend</small>`, "category:" + x.i, x.n + " entries")).join("") || '<p class="empty">No entries this week.</p>'}`,
    ) +
    sec(
      `<button data-action="forecast" class="summary"><div class="between">${title("Month-end forecast", true)}${icon("next")}</div><h3>${p.ready ? "Projected spend" : "Recorded + bills"} ${format(p.total)}</h3><small>${esc(limitsText(p.total))}</small>${calendar()}</button>`,
    )
  );
}
function forecastView() {
  const p = projection();
  return (
    sec(
      pageHeader("Month-end forecast") +
        title("Projected spend · " + stamp(today(), { month: "long" })) +
        value(p.total) +
        `<p class="green">${esc(limitsText(p.total))}</p>` +
        calendar(),
    ) +
    sec(
      title("How it adds up") +
        row("Recorded this month", format(p.recorded), "month") +
        row("Unpaid bills", format(p.scheduled), "bills") +
        `<p class="between"><span>${p.remaining} days × ${format(p.rate)}</span><span>${format(p.remaining * p.rate)}</span></p>`,
    ) +
    sec(
      title("Forecast basis", true) +
        `<p>${p.ready ? "Recent days carry more weight in your daily average. Bill payments and one-off entries are excluded from the daily rate." : "Partial projection. After seven days of history with everyday spending, the forecast includes a daily estimate."}</p>`,
    ) +
    button("analyticsKeep", "Back to weekly analytics", "btn wide")
  );
}

function wallet() {
  const entries = state.entries
    .filter(
      (e) =>
        (!filter.from || e.date >= filter.from) &&
        (!filter.to || e.date <= filter.to) &&
        (!filter.cat || e.category === filter.cat) &&
        (!search ||
          (e.merchant + " " + e.note + " " + e.category)
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    sec(
      `<div class="between">${title("Transactions")}${round("expense", "plus", "Log expense")}</div><input id="search" aria-label="Search transactions" placeholder="Search transactions" value="${esc(search)}">${Object.keys(filter).length ? button("wallet", "Clear filter ×") : ""}`,
    ) +
    sec(
      entries
        .map((e) =>
          row(
            esc(e.merchant || e.category),
            (e.kind === "refund" ? "−" : "") + format(e.amount),
            "edit:" + e.id,
            stamp(e.date) + " · " + esc(e.category),
          ),
        )
        .join("") || '<p class="empty">No matching transactions.</p>',
    )
  );
}
function budgetView() {
  const total = budget(),
    now = today(),
    month = range(state.entries, now.slice(0, 7) + "-01", now);
  const recurring = pendingBills(state, now);
  let body =
    tab === "Categories"
      ? categories
          .map((c, i) =>
            row(
              esc(c),
              format(state.limits[c] || 0),
              "limit:" + i,
              format(sum(month.filter((e) => e.category === c).map(net))) +
                " spent",
            ),
          )
          .join("")
      : tab === "Activity"
        ? state.moves
            .slice()
            .reverse()
            .map(
              (m) =>
                `<p>${esc(m.from)} → ${esc(m.to)}<br><small>${stamp(m.date)} · ${format(m.amount)}</small></p>`,
            )
            .join("") || '<p class="empty">Budget moves appear here.</p>'
        : state.goals
            .map((g) =>
              row(
                esc(g.name),
                format(g.saved),
                "goal:" + g.id,
                "Target " + format(g.target),
              ),
            )
            .join("") + button("goal", "Add goal", "btn wide");
  return (
    sec(
      title("Monthly budget") +
        value(total) +
        `<div class="allocation">${categories.map((c, i) => (state.limits[c] ? `<i style="flex:${state.limits[c]};background:${colors[i]}"></i>` : "")).join("")}</div><div class="actions">${button("limit:0", "Set category limit")}${button("move", "Move budget", "primary")}</div>`,
    ) +
    sec(
      `<div class="tabs">${["Categories", "Activity", "Goals"].map((s) => button("tab:" + s, s, s === tab ? "current" : "")).join("")}</div>` +
        body,
    ) +
    sec(row("Recurring bills", recurring.length + " due ›", "bills"))
  );
}
function profile() {
  return (
    sec(
      title("Local profile") +
        `<h2>${esc(state.name)}</h2>` +
        row(
          "Profile settings",
          icon("edit"),
          "settings",
          state.currency +
            " · " +
            (state.weekStart ? "Monday" : "Sunday") +
            " week start",
        ),
    ) +
    sec(
      title("Your data") +
        row("Export transactions", "CSV ›", "csv") +
        row("Back up ledger", "JSON ›", "backup") +
        row("Restore backup", icon("next"), "restore"),
    ) +
    sec(
      title("Spending Pulse") +
        "<p>Offline personal spending tracker</p><small>Version 0.1.0</small>",
    )
  );
}
function bills() {
  const now = today(),
    pending = pendingBills(state, now);
  return (
    sec(
      pageHeader("Recurring bills") +
        button("newbill", "Add monthly bill", "btn primary"),
    ) +
    sec(
      title("Due this month") +
        (pending
          .map((b) =>
            row(esc(b.name), format(b.amount), "bill:" + b.id, stamp(b.date)),
          )
          .join("") || '<p class="empty">No unpaid bills this month.</p>'),
    ) +
    sec(
      title("Schedules") +
        state.bills
          .map((b) =>
            row(
              esc(b.name),
              "Edit ›",
              "schedule:" + b.id,
              "Monthly · day " + b.due,
            ),
          )
          .join(""),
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
      return `<button aria-label="${name}" data-action="${v}" class="${active ? "active" : ""}">${icon(v)}${active ? name : ""}</button>`;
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
const amountField = (v = "", name = "amount") =>
  field(
    "Amount",
    name,
    v,
    'type="number" min=".01" max="999999999.99" step=".01" required inputmode="decimal"',
  );
function entry(kind, existing, bill) {
  const now = today(),
    e = existing || {},
    linked = Boolean(e.bill || bill);
  dialog(
    existing
      ? "Edit entry"
      : bill
        ? "Mark bill paid"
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
        `type="date" max="${now}" required`,
      ) +
      field("Note", "note", e.note || "", 'maxlength="250"') +
      (linked
        ? ""
        : `<label><input type="checkbox" name="once" ${e.once ? "checked" : ""}> One-off expense</label>`) +
      (existing ? button("delete:" + e.id, "Delete entry", "btn hot") : ""),
    "Save " + kind,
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
        item.bill = bill.id;
        item.period = now.slice(0, 7);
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
      week = Math.round(
        (day(weekStart(item.date, state.weekStart)) -
          day(weekStart(now, state.weekStart))) /
          604800000,
      );
      selected = (day(item.date).getDay() - state.weekStart + 7) % 7;
      go("analytics");
      notify("Entry saved");
    },
  );
  if (!linked && !existing) {
    const m = $("[name=merchant]"),
      c = $("[name=category]");
    let manual = false;
    c.onchange = () => (manual = true);
    m.onblur = () => {
      let suggested = suggestCategory(state.entries, m.value);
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
        'type="number" min="0" step=".01" required',
      ),
    "Save limit",
    (d) => commit((s) => (s.limits[d.category] = cents(d.limit))),
  );
  $("[name=category]").onchange = (e) =>
    ($("[name=limit]").value = (state.limits[e.target.value] || 0) / 100);
}
function move() {
  dialog(
    "Move budget",
    select("From", "from", categories, categories[0]) +
      select("To", "to", categories, categories[1]) +
      amountField(),
    "Confirm move",
    (d) => {
      let n = cents(d.amount);
      commit((s) => {
        if (d.from === d.to || n > (s.limits[d.from] || 0))
          throw Error(
            "Choose different categories and an amount within the source limit.",
          );
        s.limits[d.from] -= n;
        s.limits[d.to] = (s.limits[d.to] || 0) + n;
        s.moves.push({ date: today(), from: d.from, to: d.to, amount: n });
      });
    },
  );
}
function schedule(b) {
  dialog(
    b ? "Edit schedule" : "New monthly bill",
    field("Bill name", "name", b?.name, 'required maxlength="80"') +
      amountField(b ? b.amount / 100 : "") +
      field(
        "First due date",
        "start",
        b?.start || today(),
        'type="date" required',
      ) +
      field(
        "Monthly due day",
        "due",
        b?.due || day(today()).getDate(),
        'type="number" min="1" max="31" required',
      ) +
      (b ? button("removebill:" + b.id, "Remove schedule", "btn hot") : ""),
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
      field(
        "Target",
        "target",
        g ? g.target / 100 : "",
        'type="number" min=".01" step=".01" required',
      ) +
      field(
        "Saved so far",
        "saved",
        g ? g.saved / 100 : "0",
        'type="number" min="0" step=".01" required',
      ),
    "Save goal",
    (d) =>
      commit((s) => {
        let v = {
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
        commit((n) => Object.assign(n, s));
        go("home");
      },
    );
  } catch {
    notify("Invalid Spending Pulse backup.");
  }
}
function act(raw) {
  const [cmd, arg] = raw.split(":"),
    b = state.bills.find((x) => x.id === arg),
    e = state.entries.find((x) => x.id === arg);
  switch (cmd) {
    case "back":
      appBack();
      break;
    case "assist": {
      const w = weekData(),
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
    case "why": {
      const w = weekData();
      dialog(
        "Behind this insight",
        `<p>${stamp(w.start)}–${stamp(w.end)} · ${w.entries.length} recorded entries.</p>` +
          categories
            .map((c, i) => row(esc(c), format(w.groups[i]), "insightcat:" + i))
            .join("") +
          button("assist", "Ask for an AI explanation", "btn primary wide"),
      );
      break;
    }
    case "insightcat":
      $("#sheet").close();
      {
        const w = weekData();
        details({ from: w.start, to: w.end, cat: categories[+arg] });
      }
      break;
    case "later":
      commit((s) => (s.snooze = today()));
      render();
      notify("Insight snoozed for today");
      break;
    case "close":
      $("#sheet").close();
      break;
    case "home":
    case "wallet":
    case "profile":
    case "budget":
    case "analytics":
      navigate(cmd);
      break;
    case "analyticsKeep":
      go("analytics");
      break;
    case "forecast":
    case "bills":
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
        () =>
          commit((s) => (s.entries = s.entries.filter((x) => x.id !== arg))),
      );
      break;
    case "day":
      details({ from: arg, to: arg });
      break;
    case "category": {
      const w = weekData();
      details({ from: w.start, to: w.end, cat: categories[+arg] });
      break;
    }
    case "month":
      details({ from: today().slice(0, 7) + "-01", to: today() });
      break;
    case "selectday":
      selected = +arg;
      render();
      break;
    case "period":
      dialog(
        "Select week",
        field(
          "A date in the week",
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
    case "share": {
      const w = weekData(),
        msg = `Spending Pulse · ${stamp(w.start)}–${stamp(w.end)} · Net spend ${format(w.total)}`;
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
      limit(+arg);
      break;
    case "move":
      move();
      break;
    case "goal":
      goal(state.goals.find((x) => x.id === arg));
      break;
    case "schedule":
      schedule(b);
      break;
    case "newbill":
      schedule();
      break;
    case "bill":
      dialog(
        b.name,
        `<p>${format(b.amount)} · due ${stamp(billDate(b, today().slice(0, 7)))}</p>` +
          button("pay:" + arg, "Mark paid", "btn primary") +
          button("skip:" + arg, "Skip this month") +
          button("schedule:" + arg, "Edit schedule"),
      );
      break;
    case "pay":
      entry("expense", null, b);
      break;
    case "skip":
      commit((s) =>
        s.bills.find((x) => x.id === arg).skipped.push(today().slice(0, 7)),
      );
      $("#sheet").close();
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
            s.name = d.name.trim();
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
