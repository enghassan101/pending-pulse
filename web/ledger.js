"use strict";
const categories = [
  "Food & dining",
  "Bills",
  "Shopping",
  "Transport",
  "Health",
  "Other",
];
const dateKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((v, i) => (i ? String(v).padStart(2, "0") : v))
    .join("-");
const day = (key) => new Date(key + "T12:00:00");
function offset(key, n) {
  const d = day(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
function validDate(key) {
  return (
    typeof key === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(key) &&
    dateKey(day(key)) === key
  );
}
function cents(input) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(String(input)))
    throw Error("Enter an amount with up to two decimal places.");
  const [whole, part = ""] = String(input).split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}
const sum = (values) => values.reduce((a, b) => a + b, 0);
const net = (entry) => (entry.kind === "refund" ? -entry.amount : entry.amount);
const range = (entries, from, to) =>
  entries.filter((e) => e.date >= from && e.date <= to);
function initial(today) {
  return {
    version: 1,
    created: today,
    currency: "PKR",
    name: "Personal tracker",
    weekStart: 1,
    entries: [],
    bills: [],
    limits: {},
    goals: [],
    moves: [],
  };
}
function weekStart(key, first) {
  return offset(key, -((day(key).getDay() - first + 7) % 7));
}
function monthEnd(key) {
  const d = day(key);
  d.setMonth(d.getMonth() + 1, 0);
  return dateKey(d);
}
function billDate(bill, month) {
  return (
    month +
    "-" +
    String(Math.min(bill.due, day(monthEnd(month + "-01")).getDate())).padStart(
      2,
      "0",
    )
  );
}
function pendingBills(s, key) {
  const month = key.slice(0, 7);
  return s.bills
    .map((b) => ({ ...b, date: billDate(b, month), period: month }))
    .filter(
      (b) =>
        b.date >= b.start &&
        !b.skipped.includes(month) &&
        !s.entries.some((e) => e.bill === b.id && e.period === month),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}
function forecast(s, today, blend = (old, n) => old + 0.25 * (n - old)) {
  const first = today.slice(0, 7) + "-01";
  const recorded = sum(range(s.entries, first, today).map(net));
  const scheduled = sum(pendingBills(s, today).map((b) => b.amount));
  const oldest = s.entries.reduce(
    (v, e) => (e.date < v ? e.date : v),
    s.created,
  );
  const daily = {};
  for (const e of s.entries)
    if (!e.bill && !e.once) daily[e.date] = (daily[e.date] || 0) + net(e);
  let count = 0,
    rate = 0;
  for (let d = offset(today, -28); d < today; d = offset(d, 1))
    if (d >= oldest) {
      rate = count ? blend(rate, daily[d] || 0) : daily[d] || 0;
      count++;
    }
  const ready =
    count >= 7 &&
    s.entries.some(
      (e) =>
        !e.bill && !e.once && e.date < today && e.date >= offset(today, -28),
    );
  rate = ready ? Math.max(0, Math.round(rate)) : 0;
  const remaining = day(monthEnd(today)).getDate() - day(today).getDate();
  return {
    recorded,
    scheduled,
    ready,
    rate,
    remaining,
    total: recorded + scheduled + rate * remaining,
    count,
  };
}
const between = (a, b) => Math.round((day(b) - day(a)) / 86400000);
const oldest = (s) =>
  s.entries.reduce((v, e) => (e.date < v ? e.date : v), s.created);
function monthCompare(s, today) {
  const first = today.slice(0, 7) + "-01";
  const prevFirst = offset(first, -1).slice(0, 7) + "-01";
  const prevLength = day(monthEnd(prevFirst)).getDate();
  const prevTo =
    prevFirst.slice(0, 8) +
    String(Math.min(day(today).getDate(), prevLength)).padStart(2, "0");
  return {
    now: sum(range(s.entries, first, today).map(net)),
    prev: sum(range(s.entries, prevFirst, prevTo).map(net)),
    hasPrev: oldest(s) <= prevTo,
  };
}
function weekPace(s, today, first) {
  const start = weekStart(today, first),
    span = between(start, today),
    old = oldest(s),
    weeks = [];
  for (let k = 1; k <= 4; k++) {
    const a = offset(start, -7 * k);
    if (a >= old) weeks.push([a, offset(a, span)]);
  }
  return categories.map((category) => {
    const pick = (list) =>
      sum(list.filter((e) => e.category === category && !e.bill).map(net));
    return {
      category,
      now: pick(range(s.entries, start, today)),
      avg: weeks.length
        ? Math.round(
            sum(weeks.map(([a, b]) => pick(range(s.entries, a, b)))) /
              weeks.length,
          )
        : null,
    };
  });
}
function billsDue(s, today, days = 7) {
  const next = offset(monthEnd(today), 1),
    last = offset(today, days);
  return [...pendingBills(s, today), ...pendingBills(s, next)].filter(
    (b) => b.date <= last,
  );
}
function categoryMonth(s, today) {
  const first = today.slice(0, 7) + "-01",
    elapsed = day(today).getDate(),
    length = day(monthEnd(today)).getDate(),
    month = range(s.entries, first, today),
    unpaid = sum(pendingBills(s, today).map((b) => b.amount));
  return categories.map((category) => {
    const list = month.filter((e) => e.category === category),
      flat = sum(list.filter((e) => e.bill || e.once).map(net)),
      everyday = sum(list.filter((e) => !e.bill && !e.once).map(net));
    return {
      category,
      spent: sum(list.map(net)),
      count: list.length,
      limit: s.limits[category] || 0,
      projected: Math.max(
        0,
        Math.round(
          flat +
            (everyday * length) / elapsed +
            (category === "Bills" ? unpaid : 0),
        ),
      ),
    };
  });
}
function rebalance(s, today) {
  if (day(today).getDate() < 3) return null;
  const rows = categoryMonth(s, today).filter((r) => r.limit > 0);
  const slackOf = (r) =>
    Math.min(r.limit - r.projected, r.limit - Math.max(0, r.spent));
  const sources = rows
    .filter((r) => slackOf(r) >= 100)
    .sort((a, b) => slackOf(b) - slackOf(a));
  const over = rows
    .filter((r) => r.projected > r.limit)
    .sort((a, b) => b.projected - b.limit - (a.projected - a.limit))[0];
  const source = sources.find((r) => !over || r.category !== over.category);
  if (!source) return null;
  const slack = Math.floor(slackOf(source) / 100) * 100;
  if (over) {
    const gap = over.projected - over.limit;
    const amount = Math.min(slack, Math.ceil(gap / 100) * 100);
    return {
      from: source.category,
      to: over.category,
      amount,
      pace: Math.round((gap / over.limit) * 100),
      over,
      source,
    };
  }
  const goal = s.goals.find((g) => g.saved < g.target);
  if (!goal || slackOf(source) < source.limit * 0.1) return null;
  const amount =
    Math.floor(Math.min(slack / 2, goal.target - goal.saved) / 100) * 100;
  return amount > 0
    ? {
        from: source.category,
        to: "goal:" + goal.id,
        goal,
        amount,
        pace: -Math.round((slackOf(source) / source.limit) * 100),
        source,
      }
    : null;
}
function applyMove(s, m) {
  const goal = m.to.startsWith("goal:")
    ? s.goals.find((g) => "goal:" + g.id === m.to)
    : null;
  if (m.to.startsWith("goal:") && !goal) throw Error("Choose a goal.");
  if (m.from === m.to || !(m.amount > 0) || m.amount > (s.limits[m.from] || 0))
    throw Error(
      "Choose different categories and an amount within the source limit.",
    );
  s.limits[m.from] -= m.amount;
  if (goal) goal.saved += m.amount;
  else s.limits[m.to] = (s.limits[m.to] || 0) + m.amount;
  s.moves.push({ date: m.date, from: m.from, to: m.to, amount: m.amount });
}
function suggestCategory(entries, merchant) {
  const words = (s) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  const query = words(merchant),
    scores = {};
  for (const e of entries) {
    const known = words(e.merchant);
    const overlap = [...query].filter((w) => known.has(w)).length;
    if (overlap)
      scores[e.category] =
        (scores[e.category] || 0) +
        overlap / (query.size + known.size - overlap);
  }
  return Object.keys(scores).sort((a, b) => scores[b] - scores[a])[0];
}
function validate(s) {
  const amount = (v) => Number.isSafeInteger(v) && v >= 0 && v <= 99999999999;
  const str = (v) => typeof v === "string",
    ids = (a) =>
      new Set(a.map((x) => x.id)).size === a.length &&
      a.every((x) => str(x.id) && /^[\w-]+$/.test(x.id));
  if (
    !s ||
    s.version !== 1 ||
    !validDate(s.created) ||
    !["PKR", "USD", "EUR", "GBP"].includes(s.currency) ||
    !str(s.name) ||
    ![0, 1].includes(s.weekStart)
  )
    return false;
  if (
    !Array.isArray(s.entries) ||
    !ids(s.entries) ||
    !s.entries.every(
      (e) =>
        validDate(e.date) &&
        amount(e.amount) &&
        e.amount > 0 &&
        ["expense", "refund"].includes(e.kind) &&
        categories.includes(e.category) &&
        str(e.merchant) &&
        str(e.note),
    )
  )
    return false;
  if (
    !Array.isArray(s.bills) ||
    !ids(s.bills) ||
    !s.bills.every(
      (b) =>
        str(b.name) &&
        amount(b.amount) &&
        b.amount > 0 &&
        Number.isInteger(b.due) &&
        b.due >= 1 &&
        b.due <= 31 &&
        validDate(b.start) &&
        Array.isArray(b.skipped) &&
        b.skipped.every(str),
    )
  )
    return false;
  if (
    !s.limits ||
    typeof s.limits !== "object" ||
    Array.isArray(s.limits) ||
    !Object.entries(s.limits).every(
      ([k, v]) => categories.includes(k) && amount(v),
    )
  )
    return false;
  return (
    Array.isArray(s.goals) &&
    ids(s.goals) &&
    s.goals.every((g) => str(g.name) && amount(g.target) && amount(g.saved)) &&
    Array.isArray(s.moves) &&
    s.moves.every(
      (m) =>
        validDate(m.date) &&
        amount(m.amount) &&
        categories.includes(m.from) &&
        (categories.includes(m.to) || /^goal:[\w-]+$/.test(m.to)),
    ) &&
    (s.reminders === undefined ||
      (typeof s.reminders === "object" &&
        typeof s.reminders.bills === "boolean" &&
        typeof s.reminders.daily === "boolean" &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(s.reminders.time)))
  );
}
if (typeof module !== "undefined")
  module.exports = {
    dateKey,
    offset,
    cents,
    net,
    initial,
    weekStart,
    monthEnd,
    pendingBills,
    forecast,
    suggestCategory,
    validate,
    monthCompare,
    weekPace,
    billsDue,
    categoryMonth,
    rebalance,
    applyMove,
  };
