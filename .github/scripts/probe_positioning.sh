set -u
UA="SandyTerminal $SEC_CONTACT"
p() { echo "=== $1"; curl -sS -m 60 -A "${3:-Mozilla/5.0 (personal market terminal)}" -o o.bin -w "HTTP %{http_code} %{size_download}B %{content_type}\n" ${2:-} "$1"; head -c ${4:-600} o.bin | tr -d '\r'; echo; }
p "https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest?limit=3" "-H Accept:application/json"
p "https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest" "-X POST -H Content-Type:application/json -H Accept:application/json --data {\"limit\":3,\"compareFilters\":[{\"compareType\":\"EQUAL\",\"fieldName\":\"symbolCode\",\"fieldValue\":\"NVDA\"}]}"
p "https://api.finra.org/metadata/group/otcMarket/name/consolidatedShortInterest" "-H Accept:application/json" "" 3000
p "https://api.finra.org/data/group/otcMarket/name/regShoDaily?limit=3" "-H Accept:application/json"
p "https://cdn.finra.org/equity/regsho/daily/CNMSshvol20261204.txt"
p "https://www.finra.org/finra-data/browse-catalog/equity-short-interest/files" "" "" 200
curl -sS -m 60 -A "Mozilla/5.0" https://www.finra.org/finra-data/browse-catalog/equity-short-interest/files | grep -oE 'href="[^"]*(shrt|short|\.csv|\.txt|\.zip)[^"]*"' | head -20
echo "=== SEC FTD page"; curl -sS -m 60 -A "$UA" https://www.sec.gov/data-research/sec-markets-data/fails-deliver-data | grep -oE 'href="[^"]*cnsfails[^"]*"' | head -5
echo "=== SEC 13F page"; curl -sS -m 60 -A "$UA" https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets | grep -oE 'href="[^"]*13f[^"]*\.zip"' | head -8
for u in $(curl -sS -m 60 -A "$UA" https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets | grep -oE 'href="[^"]*13f[^"]*\.zip"' | head -1 | sed 's/href="//;s/"$//'); do
  case "$u" in http*) ;; *) u="https://www.sec.gov$u";; esac
  echo "latest 13F zip $u"; curl -sSI -m 60 -A "$UA" "$u" | grep -iE "^(HTTP|content-length|last-modified)"
  curl -sS -m 300 -A "$UA" -o f13.zip "$u" && unzip -l f13.zip && unzip -p f13.zip INFOTABLE.tsv | head -3 && unzip -p f13.zip SUBMISSION.tsv | head -3 && unzip -p f13.zip COVERPAGE.tsv | head -2
done
echo "=== SEC 13F securities list"; curl -sS -m 60 -A "$UA" https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/official-list-section-13f-securities | grep -oE 'href="[^"]*13flist[^"]*"' | head -4
p "https://www.sec.gov/files/company_tickers.json" "" "$UA" 200
p "ftp://ftp3.interactivebrokers.com/usa.txt" "--user shortstock:" "" 400
