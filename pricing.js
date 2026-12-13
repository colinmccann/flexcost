// Price of one trip in a FLEX car: the cheapest of the rates the member's plan allows.
// Days are 24-hour blocks from pickup.
// Checked against real invoices and Communauto's online estimates (see test.js).
(function (root) {
  const DAY = 24 * 60;

  // Full days plus a partial day, where the partial day never costs more than a full one.
  function blocks(mins, firstDay, extraDay, partial) {
    const days = Math.floor(mins / DAY);
    const rest = mins % DAY;
    const full = days ? firstDay + (days - 1) * extraDay : 0;
    return full + (rest ? Math.min(partial(rest), days ? extraDay : firstDay) : 0);
  }

  const tieredKm = (km, r) =>
    Math.min(km, r.kmTier) * r.km + Math.max(0, km - r.kmTier) * r.kmAfterTier;

  const hourly = (rate) => (m) => (m / 60) * rate;

  function flexTime(mins, r) {
    return blocks(mins, r.firstDay, r.extraDay, (m) =>
      Math.floor(m / 60) * r.hour + Math.min((m % 60) * r.minute, r.hour));
  }

  // Pickup and return as billed by the plan rates, in minutes since the epoch.
  function billedTimes(start, end, r) {
    const step = r.planStepMins, grace = r.planGraceMins;
    return [
      Math.floor((start / 60000 + grace) / step) * step,
      Math.ceil((end / 60000 - grace) / step) * step,
    ];
  }

  // The latest return that is safely billed as `length` ms or less, as a timestamp.
  // Never later than the pickup time plus `length`, even where the grace would allow it.
  function returnBy(start, length, rates) {
    const [from] = billedTimes(start, start, rates);
    return Math.min(+start + length, (from + rates.planGraceMins) * 60000 + length);
  }

  // Calls visit(isWeekend) for each quarter hour that isn't free, until it returns false.
  function eachQuarter(start, mins, freeHours, step, visit) {
    const clock = start.getHours() * 60 + start.getMinutes();
    for (let m = 0; m < mins; m += step) {
      const hour = ((clock + m) % DAY) / 60;
      if (freeHours && hour >= freeHours[0] && hour < freeHours[1]) continue;
      const weekday = (start.getDay() + Math.floor((clock + m) / DAY)) % 7;
      if (!visit(weekday === 0 || weekday === 6)) return;
    }
  }

  // Value plans and Open Plus, for one 24-hour day or less: charged by the quarter hour up
  // to a maximum. Weekend time has a higher price and maximum. A day that crosses midnight
  // into or out of the weekend stops being charged after as many hours as it takes to reach
  // the weekend maximum.
  function dayCost(start, mins, r, dayMax, rates) {
    const step = rates.planStepMins, { weekend } = rates;
    const max = (isWeekend) => dayMax + (isWeekend ? weekend.day : 0);
    const mostMins = Math.ceil((max(true) / (r.hour + weekend.hour)) * (60 / step)) * step;
    let cost = 0, charged = 0, sawWeekday = false, sawWeekend = false;
    eachQuarter(start, mins, r.freeHours, step, (isWeekend) => {
      const mixed = sawWeekday && sawWeekend;
      if (charged >= mostMins || (!mixed && charged && cost >= max(sawWeekend))) return false;
      cost += (r.hour + (isWeekend ? weekend.hour : 0)) * (step / 60);
      charged += step;
      if (isWeekend) sawWeekend = true;
      else sawWeekday = true;
      return true;
    });
    return Math.min(cost, max(sawWeekend));
  }

  function planTime(mins, start, r, rates) {
    let cost = 0;
    for (let done = 0; done < mins; done += DAY) {
      const day = new Date(start.getTime() + done * 60000);
      cost += dayCost(day, Math.min(mins - done, DAY), r, done ? r.extraDay : r.firstDay, rates);
    }
    return cost;
  }

  // The flat workday price, or Infinity if the trip is too long or uses weekend hours.
  function workdayTime(mins, start, r, rates) {
    let charged = 0, allowed = true;
    eachQuarter(start, mins, r.freeHours, rates.planStepMins, (isWeekend) => {
      charged += rates.planStepMins;
      allowed = !isWeekend && charged <= r.maxHours * 60;
      return allowed;
    });
    return allowed ? r.flat : Infinity;
  }

  function isHighSeason(d) {
    const md = (d.getMonth() + 1) * 100 + d.getDate();
    return md >= 615 && md <= 1015;
  }

  function longDistanceTime(mins, start, r) {
    const s = isHighSeason(start) ? r.high : r.low;
    const weeks = Math.floor(mins / (7 * DAY));
    const rest = mins - weeks * 7 * DAY;
    // After a full week, leftover days are charged at the extra-day price.
    const tail = blocks(rest, weeks ? s.extraDay : s.firstDay, s.extraDay, hourly(r.hour));
    return Math.min(weeks * s.week + tail, Math.ceil(mins / (7 * DAY)) * s.week);
  }

  function damageFee(mins, r) {
    const weeks = Math.floor(mins / (7 * DAY));
    const rest = mins - weeks * 7 * DAY;
    const days = Math.floor(rest / DAY);
    const start = weeks || days ? 0 : r.start;
    const tail = days * r.day + Math.min(start + ((rest % DAY) / 60) * r.hour, r.day);
    return weeks * r.week + Math.min(tail, r.week);
  }

  // opts: { plan: a key of rates.plans, damage: bool, tax: bool }
  function quote(start, end, km, rates, opts = {}) {
    const mins = Math.max(0, Math.round((end - start) / 60000));
    const [from, to] = billedTimes(start, end, rates);
    const planStart = new Date(from * 60000);
    const minMins = rates.planMinHours * 60;
    const includedKm = (r) => Math.max(0, km - r.includedKm) * r.kmAfterIncluded;

    const price = (key) => {
      const r = rates[key];
      if (key === "flex") return [flexTime(mins, r), includedKm(r)];
      if (key === "workday") return [workdayTime(to - from, planStart, r, rates), includedKm(r)];
      // Long Distance is billed by the exact minute, unlike the other plan rates.
      if (key === "longDistance") return [longDistanceTime(Math.max(mins, minMins), start, r), tieredKm(km, r)];
      return [planTime(Math.max(to - from, minMins), planStart, r, rates), tieredKm(km, r)];
    };
    const options = rates.plans[opts.plan ?? rates.defaultPlan].rates.map((key) => {
      const [time, distance] = price(key);
      return { name: rates[key].name, time, distance, subtotal: time + distance };
    });

    options.sort((a, b) => a.subtotal - b.subtotal);
    const best = options[0];
    const damage = opts.damage ? damageFee(mins, rates.damage) : 0;
    const tax = opts.tax ? (best.subtotal + damage) * rates.hst : 0;
    return { mins, options, best, damage, tax, total: best.subtotal + damage + tax };
  }

  const api = { quote, returnBy };
  if (typeof module !== "undefined") module.exports = api;
  else root.Pricing = api;
})(this);
