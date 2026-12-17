// Toronto rates effective June 15, 2026, before tax. Dollars, km and hours.
// Sources: https://communauto.com/wp-content/uploads/pdf/toronto/toronto-fee-schedule.pdf
//          https://toronto.communauto.com/rates/?lang=en (the `tarifs` JSON in the page source)
// When Communauto changes prices, this is the only file to edit.
const RATES = {
  city: "Toronto",
  effective: "2026-06-15",
  hst: 0.13,

  // Which rates each plan can be billed at. A trip costs the cheapest of them.
  plans: {
    open: { name: "Open", rates: ["flex"] },
    openPlus: { name: "Open Plus", rates: ["flex", "openPlus"] },
    value: { name: "Value", rates: ["flex", "value", "openPlus", "longDistance"] },
    valuePlus: { name: "Value Plus", rates: ["flex", "valuePlus", "openPlus", "longDistance"] },
    valueExtra: { name: "Value Extra", rates: ["flex", "valueExtra", "openPlus", "longDistance", "workday"] },
  },
  defaultPlan: "value",

  // Plan rates on a FLEX car are billed for at least this many hours.
  planMinHours: 4,
  // All but FLEX and Long Distance bill whole quarter hours by the clock, with a few
  // minutes of grace: a 3:10 pickup counts as 3:15, and a 3:20 return still counts as
  // 3:15. Not documented, but it matches Communauto's online estimates and real invoices.
  planStepMins: 15,
  planGraceMins: 5,
  // Saturday and Sunday surcharge on Open Plus and the Value plans' own rates. It applies
  // to FLEX cars too when they're billed at those rates, but not at the FLEX rate itself.
  // Communauto confirmed this in December 2026, although the fee schedule suggests otherwise.
  weekend: { hour: 0.40, day: 4 },

  flex: {
    name: "FLEX", minute: 0.47, hour: 16.10, firstDay: 60, extraDay: 55,
    includedKm: 75, kmAfterIncluded: 0.34,
  },
  value: {
    name: "Value", hour: 4.65, firstDay: 36.50, extraDay: 36.50,
    kmTier: 50, km: 0.51, kmAfterTier: 0.38,
  },
  valuePlus: {
    name: "Value Plus", hour: 4.05, firstDay: 30.50, extraDay: 30.50,
    kmTier: 50, km: 0.43, kmAfterTier: 0.34, freeHours: [1, 6],
  },
  valueExtra: {
    name: "Value Extra", hour: 3.75, firstDay: 26.50, extraDay: 26.50,
    kmTier: 50, km: 0.34, kmAfterTier: 0.34, freeHours: [1, 6],
  },
  openPlus: {
    name: "Open Plus", hour: 7.65, firstDay: 50, extraDay: 36.50,
    kmTier: 50, km: 0.30, kmAfterTier: 0.29,
  },
  longDistance: {
    name: "Long Distance", hour: 15,
    low: { firstDay: 46, extraDay: 37, week: 220 },
    high: { firstDay: 61, extraDay: 52, week: 290 }, // June 15 to October 15
    kmTier: 300, km: 0.29, kmAfterTier: 0.19,
  },

  // Flat price for a trip of up to 10 hours on weekdays, not counting midnight to 6am.
  workday: {
    name: "Workday", flat: 26, maxHours: 10, freeHours: [0, 6], includedKm: 40, kmAfterIncluded: 0.39,
  },

  // Default damage protection ($1,000 deductible), charged per trip.
  damage: { start: 1.35, hour: 1.15, day: 11, week: 30 },
};
if (typeof module !== "undefined") module.exports = RATES;
