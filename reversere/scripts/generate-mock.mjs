// Regenerates data/mock-properties.json. Deterministic: same seed, same file.
// Street addresses are invented; price, rent and tax levels are plausible per market.
import { writeFileSync } from "node:fs";

let seed = 20270101;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const between = (lo, hi) => lo + rand() * (hi - lo);
const pick = (list) => list[Math.floor(rand() * list.length)];

// city, state, zips, county, price range, monthly rent/price range, tax rate, insurance rate, count
const MARKETS = [
  ["Cleveland", "OH", ["44105", "44109", "44111"], "Cuyahoga", 85e3, 210e3, 0.0083, 0.0122, 0.0195, 0.006, 8],
  ["Toledo", "OH", ["43612", "43613", "43614"], "Lucas", 80e3, 190e3, 0.0082, 0.0118, 0.0185, 0.006, 5],
  ["Indianapolis", "IN", ["46201", "46218", "46227"], "Marion", 120e3, 290e3, 0.0068, 0.0098, 0.0175, 0.006, 7],
  ["Memphis", "TN", ["38109", "38115", "38128"], "Shelby", 95e3, 250e3, 0.0074, 0.0112, 0.0125, 0.009, 7],
  ["Birmingham", "AL", ["35206", "35214", "35215"], "Jefferson", 90e3, 240e3, 0.0078, 0.0115, 0.0125, 0.0095, 6],
  ["Detroit", "MI", ["48205", "48219", "48228"], "Wayne", 70e3, 180e3, 0.0092, 0.0138, 0.029, 0.0095, 6],
  ["Kansas City", "MO", ["64110", "64130", "64134"], "Jackson", 110e3, 290e3, 0.0066, 0.0098, 0.0135, 0.009, 5],
  ["Atlanta", "GA", ["30310", "30311", "30331"], "Fulton", 210e3, 480e3, 0.0054, 0.0078, 0.0125, 0.006, 6],
  ["Jacksonville", "FL", ["32208", "32210", "32218"], "Duval", 165e3, 420e3, 0.0058, 0.0088, 0.0155, 0.0115, 6],
  ["Tampa", "FL", ["33604", "33610", "33612"], "Hillsborough", 240e3, 560e3, 0.0052, 0.0076, 0.0165, 0.0135, 5],
  ["San Antonio", "TX", ["78207", "78223", "78244"], "Bexar", 150e3, 380e3, 0.0056, 0.0086, 0.0225, 0.0105, 6],
  ["Houston", "TX", ["77016", "77033", "77088"], "Harris", 170e3, 450e3, 0.0055, 0.0084, 0.0215, 0.013, 6],
  ["Charlotte", "NC", ["28208", "28215", "28216"], "Mecklenburg", 240e3, 560e3, 0.0049, 0.0072, 0.0082, 0.005, 5],
  ["Phoenix", "AZ", ["85009", "85033", "85041"], "Maricopa", 270e3, 620e3, 0.0045, 0.0064, 0.0062, 0.005, 5],
];
const STREETS = ["Alder", "Birchmont", "Calloway", "Dunmore", "Eastlake", "Fairhaven", "Glenrock", "Hollis", "Ivywood", "Juniper", "Kenwick", "Larkspur", "Marlowe", "Northcote", "Oakridge", "Pemberton", "Quincy", "Redfern", "Sycamore", "Tremont", "Upland", "Verbena", "Westbrook", "Yarrow"];
const SUFFIX = ["St", "Ave", "Dr", "Ln", "Ct", "Rd"];

const out = [];
for (const [city, state, zips, county, pLo, pHi, rLo, rHi, taxRate, insRate, count] of MARKETS) {
  for (let i = 0; i < count; i++) {
    const type = pick(["Single Family", "Single Family", "Single Family", "Single Family", "Townhouse", "Condo"]);
    // Spread prices across the range; cheaper homes earn a higher rent-to-price ratio.
    const t = Math.min(1, Math.max(0, (i + rand()) / count));
    const price = Math.round((pLo + t * (pHi - pLo)) / 1000) * 1000 - 100;
    const ratio = rHi - t * (rHi - rLo) + between(-0.0008, 0.0008);
    const beds = Math.min(5, Math.max(2, Math.round(2 + t * 2 + rand())));
    out.push({
      id: `sample-${state.toLowerCase()}-${String(out.length + 1).padStart(3, "0")}`,
      address: `${Math.floor(between(101, 9899))} ${pick(STREETS)} ${pick(SUFFIX)}`,
      city,
      state,
      zip: pick(zips),
      county,
      type,
      beds,
      baths: pick([1, 1.5, 2, 2, 2.5]),
      sqft: Math.round((650 + beds * between(210, 330)) / 10) * 10,
      yearBuilt: Math.floor(between(1938, 2018)),
      daysOnMarket: Math.floor(between(2, 95)),
      price,
      hoaMonthly: type === "Single Family" ? 0 : Math.round(between(85, 260) / 5) * 5,
      annualTax: Math.round(price * taxRate * between(0.85, 1.15)),
      taxSource: "sample",
      annualInsurance: Math.round(Math.max(750, price * insRate * between(0.9, 1.1))),
      monthlyRent: Math.round((price * ratio) / 5) * 5,
      rentSource: "sample",
    });
  }
}
writeFileSync(new URL("../data/mock-properties.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`${out.length} properties`);
