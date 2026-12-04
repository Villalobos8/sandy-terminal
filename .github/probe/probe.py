import urllib.request, json, gzip, io, time, sys, re
UA = "SandyTerminal-probe (github.com/Villalobos8/sandy-terminal)"
def get(u, ua=UA):
    r = urllib.request.Request(u, headers={"User-Agent": ua, "Accept-Encoding": "gzip"})
    try:
        with urllib.request.urlopen(r, timeout=60) as f:
            b = f.read()
            if f.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
            return f.status, b
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:300]
    except Exception as e:
        return 0, str(e).encode()
for u in ["https://www.sec.gov/files/company_tickers.json","https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json",
          "https://www.sec.gov/files/company_tickers_mf.json","https://pages.stern.nyu.edu/~adamodar/pc/datasets/ctryprem.xlsx",
          "https://www.stern.nyu.edu/~adamodar/pc/datasets/ctryprem.xlsx",
          "https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH?periods=2025,2026","https://api.imf.org/external/datamapper/api/v1/NGDP_RPCH?periods=2025,2026",
          "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.CD?format=json&mrv=1&per_page=400",
          "https://cdn.cboe.com/api/global/delayed_quotes/options/AAPL.json"]:
    s, b = get(u); print("##", s, len(b), u); print(b[:200])
s, b = get("https://www.sec.gov/files/company_tickers_mf.json")
mf = json.loads(b); print(mf["fields"])
for row in mf["data"]:
    if row[3] in ("IVV","QQQM","FEZ","DAX","DIA","SPY","QQQ","VOO","EZU","EWG","EWQ"): print(row)
s, b = get("https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json")
if s == 200:
    j = json.loads(b); g = j["facts"]["us-gaap"]; print(len(g), "concepts", list(j["facts"].keys()))
    print(json.dumps(g["Revenues"]["units"]["USD"][-3:] if "Revenues" in g else g["RevenueFromContractWithCustomerExcludingAssessedTax"]["units"]["USD"][-3:]))
    print(json.dumps(j["facts"]["dei"]["EntityCommonStockSharesOutstanding"]["units"]["shares"][-2:]))
want = {r[3]: r for r in mf["data"] if r[3] in ("IVV","QQQM","FEZ","DAX","DIA")}
for tk, r in want.items():
    cik, sid = r[0], r[1]
    s, b = get(f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={sid}&type=NPORT-P&dateb=&owner=include&count=5&output=atom")
    print("## atom", tk, s, len(b))
    m = re.findall(rb"<accession-number>([^<]+)</accession-number>", b) or re.findall(rb"accession-nunber>([^<]+)<", b)
    print(m[:3]); print(re.findall(rb"<filing-href>([^<]+)</filing-href>", b)[:2])
    if m:
        acc = m[0].decode(); nodash = acc.replace("-", "")
        s, b2 = get(f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{nodash}/primary_doc.xml")
        print("## nport", s, len(b2)); txt = b2.decode("utf8", "replace")
        print(re.findall(r"<repPdDate>[^<]*</repPdDate>|<repPdEnd>[^<]*</repPdEnd>|<seriesId>[^<]*</seriesId>", txt)[:4])
        i = txt.find("<invstOrSec>"); print(txt[i:i+1500]); print("holdings", txt.count("<invstOrSec>"))
    time.sleep(0.3)
import subprocess; subprocess.run([sys.executable, "-m", "pip", "install", "-q", "openpyxl"])
import openpyxl
s, b = get("https://pages.stern.nyu.edu/~adamodar/pc/datasets/ctryprem.xlsx")
if s == 200:
    wb = openpyxl.load_workbook(io.BytesIO(b), data_only=True, read_only=True)
    for ws in wb.worksheets:
        print("## sheet", ws.title, ws.max_row, ws.max_column)
        for k, row in enumerate(ws.iter_rows(values_only=True)):
            if k > 12: break
            print([c for c in row[:14]])
