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
        categories.includes(m.to),
    )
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
  };
