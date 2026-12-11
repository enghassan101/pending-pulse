const test = require("node:test");
const assert = require("node:assert/strict");
const {
  initial,
  cents,
  net,
  weekStart,
  monthEnd,
  forecast,
  pendingBills,
  suggestCategory,
  validate,
} = require("../web/ledger");
const lunch = (date, extra = {}) => ({
  id: date,
  kind: "expense",
  date,
  amount: 1850,
  category: "Food & dining",
  merchant: "Sunday Coffee",
  note: "",
  ...extra,
});
test("money and local calendar boundaries", () => {
  assert.equal(cents("18.50"), 1850);
  assert.throws(() => cents("1.001"));
  assert.throws(() => cents("-2"));
  assert.equal(weekStart("2026-01-01", 1), "2025-12-29");
  assert.equal(monthEnd("2024-02-10"), "2024-02-29");
  assert.equal(net(lunch("2026-01-01", { kind: "refund" })), -1850);
});
test("partial forecast and recurring bill payment count once", () => {
  const s = initial("2026-02-01");
  s.bills.push({
    id: "wifi",
    name: "Wi-Fi",
    amount: 3000,
    start: "2026-02-01",
    due: 31,
    skipped: [],
  });
  assert.equal(pendingBills(s, "2026-02-20")[0].date, "2026-02-28");
  assert.equal(forecast(s, "2026-02-20").total, 3000);
  s.entries.push(
    lunch("2026-02-20", {
      bill: "wifi",
      period: "2026-02",
      amount: 3000,
      category: "Bills",
    }),
  );
  const after = forecast(s, "2026-02-20");
  assert.equal(after.scheduled, 0);
  assert.equal(after.total, 3000);
  assert.equal(after.ready, false);
  assert.equal(pendingBills(s, "2026-03-01")[0].date, "2026-03-31");
});
test("stable everyday history forecasts remaining days, excluding one-offs and bills", () => {
  const s = initial("2026-05-01");
  for (let i = 1; i <= 8; i++)
    s.entries.push(lunch("2026-05-0" + i, { amount: 1000 }));
  s.entries.push(
    lunch("2026-05-03", { id: "trip", amount: 50000, once: true }),
  );
  const p = forecast(s, "2026-05-08");
  assert.equal(p.rate, 1000);
  assert.equal(p.remaining, 23);
  assert.equal(p.total, 81000);
});
test("merchant learning and backup validation", () => {
  const s = initial("2026-05-01");
  s.entries.push(lunch("2026-05-01"));
  assert.equal(
    suggestCategory(s.entries, "Sunday Coffee Lahore"),
    "Food & dining",
  );
  assert.equal(suggestCategory(s.entries, "Bus"), undefined);
  assert.equal(validate(s), true);
  s.entries.push(s.entries[0]);
  assert.equal(validate(s), false);
});
const L = require("../web/ledger");
test("month comparison uses the same elapsed days of the previous month", () => {
  const s = initial("2026-01-01");
  s.entries.push(lunch("2026-01-10", { amount: 5000 }));
  s.entries.push(lunch("2026-01-20", { amount: 9000 }));
  s.entries.push(lunch("2026-02-05", { amount: 2000 }));
  const m = L.monthCompare(s, "2026-02-12");
  assert.deepEqual(m, { now: 2000, prev: 5000, hasPrev: true });
  assert.equal(L.monthCompare(s, "2026-03-31").prev, 2000);
});
test("week pace compares with the average of earlier weeks", () => {
  const s = initial("2026-04-01");
  for (const d of ["2026-04-06", "2026-04-13", "2026-04-20", "2026-04-27"])
    s.entries.push(lunch(d, { amount: 1000 }));
  s.entries.push(lunch("2026-05-04", { amount: 1500 }));
  const food = L.weekPace(s, "2026-05-04", 1)[0];
  assert.deepEqual(food, { category: "Food & dining", now: 1500, avg: 1000 });
});
test("rebalance moves slack to the category projected over its limit", () => {
  const s = initial("2026-06-01");
  s.limits = { "Food & dining": 30000, Shopping: 50000 };
  s.entries.push(lunch("2026-06-01", { amount: 10000 }));
  s.entries.push(lunch("2026-06-02", { amount: 10000 }));
  const r = L.rebalance(s, "2026-06-10");
  // Food projects 20000 * 30 / 10 = 60000, 30000 over; Shopping has 50000 slack.
  assert.equal(r.from, "Shopping");
  assert.equal(r.to, "Food & dining");
  assert.equal(r.amount, 30000);
  L.applyMove(s, { ...r, date: "2026-06-10" });
  assert.equal(s.limits.Shopping, 20000);
  assert.equal(s.limits["Food & dining"], 60000);
  assert.equal(validate(s), true);
  assert.throws(() =>
    L.applyMove(s, {
      from: "Shopping",
      to: "Shopping",
      amount: 1,
      date: "2026-06-10",
    }),
  );
});
test("unused budget can be moved to a savings goal", () => {
  const s = initial("2026-06-01");
  s.limits = { Shopping: 50000 };
  s.goals.push({ id: "trip", name: "Trip", target: 100000, saved: 0 });
  const r = L.rebalance(s, "2026-06-10");
  assert.equal(r.to, "goal:trip");
  assert.equal(r.amount, 25000);
  L.applyMove(s, { ...r, date: "2026-06-10" });
  assert.equal(s.goals[0].saved, 25000);
  assert.equal(validate(s), true);
});
test("bills due soon include next month's early bills", () => {
  const s = initial("2026-01-01");
  s.bills.push({
    id: "net",
    name: "Internet",
    amount: 4500,
    start: "2026-01-01",
    due: 2,
    skipped: [],
  });
  assert.equal(L.billsDue(s, "2026-01-29").length, 2, "January is overdue");
  s.entries.push(
    lunch("2026-01-02", { bill: "net", period: "2026-01", category: "Bills" }),
  );
  assert.deepEqual(
    L.billsDue(s, "2026-01-29").map((b) => b.date),
    ["2026-02-02"],
  );
});
