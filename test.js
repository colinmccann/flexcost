// Run with: node test.js
const assert = require("node:assert/strict");
const RATES = require("./rates.js");
const { quote, returnBy } = require("./pricing.js");

const FRI = new Date(2026, 11, 4, 16, 0); // Friday Dec 4, 2026, 4pm: low season
const JUL = new Date(2026, 6, 3, 16, 0);  // high season
const q = (hours, km, start = FRI, opts) =>
  quote(start, new Date(start.getTime() + hours * 3600e3), km, RATES, opts);
const rate = (r, name) => r.options.find((o) => o.name === name);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.0051, `${msg}: got ${a}, want ${b}`);

// Communauto's published FLEX examples (fee schedule, 20 km)
near(rate(q(0.25, 20), "FLEX").subtotal, 7.05, "15 min FLEX");
near(rate(q(2, 20), "FLEX").subtotal, 32.20, "2 h FLEX");
near(rate(q(3, 20), "FLEX").subtotal, 48.30, "3 h FLEX");
// The same published examples on Value Extra, including its 4-hour minimum
for (const h of [0.25, 2, 3]) {
  const r = q(h, 20, FRI, { plan: "valueExtra" });
  near(rate(r, "Value Extra").subtotal, 21.80, `${h} h Value Extra`);
  near(r.best.subtotal, h === 0.25 ? 7.05 : 21.80, `${h} h billed`);
}

// Distance parts of the published 60 km example
near(rate(q(5, 60), "Value").distance, 29.30, "Value 60 km");
near(rate(q(5, 60), "Open Plus").distance, 17.90, "Open Plus 60 km");

// Friday 4pm to Sunday 7pm, and to Monday 4pm
near(rate(q(51, 150), "Value").subtotal, 36.5 + 40.5 + 3 * 5.05 + 63.5, "Sunday Value");
near(rate(q(72, 160), "Long Distance").subtotal, 46 + 74 + 46.4, "Monday Long Distance");
assert.equal(q(72, 160).best.name, "Long Distance");

// Long Distance: seasons and weekly price
near(rate(q(24, 0, JUL), "Long Distance").time, 61, "high season day");
near(rate(q(6 * 24, 0), "Long Distance").time, 220, "six days capped at the week");
near(rate(q(8 * 24, 0), "Long Distance").time, 257, "week plus a day");

// Damage fee caps and tax
near(q(1, 0, FRI, { damage: true }).damage, 2.5, "1 h damage");
near(q(24, 0, FRI, { damage: true }).damage, 11, "1 day damage");
near(q(72, 0, FRI, { damage: true }).damage, 30, "week cap");
const t = q(51, 150, FRI, { damage: true, tax: true });
near(t.total, (t.best.subtotal + t.damage) * 1.13, "tax");

// Made-up trips with HST, worked out by hand from the rules in rates.js
for (const [start, end, km, billed, name] of [
  // 4 days + 30 min: 50 + 3 * 36.50 + 2 * 4 (weekend) + 0.5 * 7.65, then 50 * 0.30 + 330 * 0.29
  [new Date(2026, 7, 7, 10, 13), new Date(2026, 7, 11, 10, 43), 380, 318.69, "Open Plus"],
  // Under a day: 60, then 25 km past the 75 included
  [new Date(2026, 7, 12, 12, 0), new Date(2026, 7, 13, 10, 0), 100, 77.41, "FLEX"],
]) {
  const r = quote(start, end, km, RATES, { tax: true });
  near(r.total, billed, `made-up trip of ${start.toDateString()}`);
  assert.equal(r.best.name, name);
}

// Communauto's own online estimates for a weekday FLEX trip on Value, before tax (Dec 2026)
for (const [km, mins, price] of [
  [20, 45, 16.10], [20, 60, 16.10], [20, 75, 23.15], [20, 90, 28.80], [20, 240, 28.80], [20, 300, 33.45],
  [250, 60, 75.60], [250, 180, 103.60], [250, 240, 103.60], [250, 300, 111.25], [250, 375, 118.50], [250, 1455, 122.25],
]) near(q(mins / 60, km, new Date(2027, 0, 13, 10)).total, price, `online estimate ${km} km, ${mins} min`);

// The same, across weekends and with rounding: start, end, km, price
for (const [start, end, km, price] of [
  ["2027-01-15T15:15", "2027-01-16T15:15", 15, 44.15], // Friday's 24 hours: no surcharge
  ["2027-01-15T15:15", "2027-01-16T16:15", 15, 49.20],
  ["2027-01-15T15:15", "2027-01-17T00:15", 15, 84.65],
  ["2027-01-17T15:15", "2027-01-18T15:15", 15, 48.15], // Sunday's 24 hours, into Monday
  ["2026-08-14T16:00", "2026-08-17T16:00", 160, 177.90],
  ["2027-01-11T09:00", "2027-01-11T14:05", 20, 33.45], // 5 minutes of grace at the end
  ["2027-01-11T09:00", "2027-01-11T14:06", 20, 34.61],
  ["2027-01-11T09:09", "2027-01-11T14:00", 20, 33.45], // and at the start
  ["2027-01-11T09:10", "2027-01-11T14:00", 20, 32.29],
  ["2027-01-12T15:22", "2027-01-13T15:22", 20, 47.86],
]) near(quote(new Date(start), new Date(end), km, RATES).total, price, `online estimate ${start} to ${end}`);

near(rate(quote(new Date("2027-01-08T21:26"), new Date("2027-01-10T22:32"), 91, RATES), "Long Distance").time, 99.5, "Long Distance by the minute");

// Online estimates for every plan: start, end, km, then Open, Open Plus, Value, Value Plus, Value Extra
for (const [start, end, km, ...prices] of [
  ["2027-01-11T10:00", "2027-01-11T10:30", 10, 14.1, 14.1, 14.1, 14.1, 14.1],
  ["2027-01-11T10:00", "2027-01-11T16:00", 30, 60, 54.9, 43.2, 37.2, 26],
  ["2027-01-11T08:00", "2027-01-11T18:00", 60, 60, 60, 60, 55.4, 33.8],
  ["2027-01-11T08:00", "2027-01-11T18:30", 60, 60, 60, 60, 55.4, 46.9],
  ["2027-01-11T17:00", "2027-01-12T09:00", 30, 60, 59, 51.8, 43.4, 26],
  ["2027-01-11T22:00", "2027-01-12T02:00", 10, 60, 33.6, 23.7, 16.45, 14.65],
  ["2027-01-11T22:00", "2027-01-12T03:30", 10, 60, 45.08, 30.68, 16.45, 14.65],
  ["2027-01-11T23:00", "2027-01-12T08:00", 10, 60, 53, 41.6, 20.5, 18.4],
  ["2027-01-12T02:00", "2027-01-12T07:30", 15, 60, 46.58, 33.23, 12.53, 10.73],
  ["2027-01-11T20:00", "2027-01-12T13:00", 200, 102.5, 102.5, 102.5, 102.5, 94.5],
  ["2027-01-13T09:00", "2027-01-15T12:00", 20, 163.3, 115.45, 97.15, 81.75, 71.05],
  ["2027-01-13T20:00", "2027-01-15T04:00", 20, 115, 92.5, 83.2, 59.35, 52.05],
  ["2027-01-16T10:00", "2027-01-16T15:00", 40, 60, 52.25, 45.65, 39.45, 34.35],
  ["2027-01-15T17:00", "2027-01-16T03:00", 25, 60, 57.5, 51.61, 43.55, 26],
  ["2027-01-15T10:00", "2027-01-18T10:00", 300, 246.5, 218.5, 207, 206, 189.5],
  ["2027-01-11T09:00", "2027-01-20T15:00", 100, 563.5, 416, 360, 345.3, 303],
  ["2027-01-11T10:00", "2027-01-11T11:30", 120, 45.5, 45.5, 45.5, 45.5, 45.5],
  ["2027-01-17T22:00", "2027-01-18T07:00", 12, 60, 56.04, 45.28, 22.16, 19.88],
  ["2027-01-08T21:30", "2027-01-10T22:30", 15, null, null, 93.70, null, null], // Friday night pickup
  ["2027-01-17T18:45", "2027-01-18T21:15", 294, null, null, 158.62, null, null], // Sunday evening
  ["2027-01-17T18:45", "2027-01-18T21:15", 15, null, null, 59.74, null, null],
]) ["open", "openPlus", "value", "valuePlus", "valueExtra"].forEach((plan, i) => {
  if (prices[i] === null) return;
  const r = quote(new Date(start), new Date(end), km, RATES, { plan });
  assert.ok(Math.abs(r.total - prices[i]) < 0.011, `${plan} ${start} to ${end}: got ${r.total}, want ${prices[i]}`);
});

// The return-by time really is free, and never later than 24 hours after pickup
for (let m = 0; m < 60; m++) {
  const start = new Date(2027, 0, 12, 15, m), by = returnBy(start, 24 * 3600e3, RATES);
  assert.ok(by <= +start + 24 * 3600e3 && by > +start + 24 * 3600e3 - 5 * 60e3);
  near(quote(start, new Date(by), 20, RATES).total, 46.70, `back by the limit, picked up 15:${m}`);
}

// Keeping the car longer never gets cheaper
for (const plan of Object.keys(RATES.plans)) for (const km of [0, 30, 150, 400])
  for (let h = 0, prev = 0; h <= 24 * 16; h += 0.25) {
    const total = q(h, km, FRI, { plan, damage: true }).total;
    assert.ok(total >= prev - 1e-9, `price dropped at ${h} h, ${km} km: ${prev} -> ${total}`);
    prev = total;
  }
console.log("All pricing checks passed");
