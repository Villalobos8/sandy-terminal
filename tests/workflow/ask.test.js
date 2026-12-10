const REPO = require('path').join(__dirname, '..', '..').replace(/\\/g, '/'), DATA = REPO + '/tests/.data';  // repo-relative paths
const A = require(REPO + '/assets/sandyask.js');
const qs = ["which tech names have IV rank above 80 before earnings?",
 "S&P 500 stocks up more than 5% this week sorted by IV rank",
 "energy with P/E below 12 and dividend yield above 3%",
 "NVDA AMD AVGO iv rank",
 "my holdings reporting this week",
 "nasdaq 100 near 52-week highs with revenue growth over 20%",
 "financials down more than 3% today",
 "large caps with high iv",
 "utilities cheapest top 10",
 "healthcare stocks earnings within 2 weeks market cap above 50b",
 "watchlist biggest movers",
 "tech names with iv between 30 and 50%",
 "show me stocks with blah foo"];
for (const q of qs) { const p = A.parse(q); console.log("\nQ:", q); console.log("  ", p.read.join(" | ")); if (p.unknown.length) console.log("   UNKNOWN:", p.unknown.join(" ")); }
