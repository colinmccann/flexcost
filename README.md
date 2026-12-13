# Flex trip cost

Works out what a Communauto FLEX trip in Toronto costs, and whether it's worth returning
the car now or keeping it longer. Unofficial, and not affiliated with Communauto.

It's a static page that works offline. Trips you enter stay in your browser.

- `rates.js`: the rates. When prices change, this is the only file to edit.
- `pricing.js`: the billing rules.
- `test.js`: checks against published examples and online estimates. Run `node test.js`.

Not included: FLEX passes, credits, and the surcharge for family vehicles and minivans.
