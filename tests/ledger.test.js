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
