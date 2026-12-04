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
        b = e.read()
        try: b = gzip.decompress(b)
        except Exception: pass
        return e.code, b[:600]
    except Exception as e:
        return 0, str(e).encode()
for u in ["https://www.sec.gov/files/company_tickers.json","https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json",
          
          "https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH?periods=2025,2026","https://api.imf.org/external/datamapper/api/v1/NGDP_RPCH?periods=2025,2026",
          "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.CD?format=json&mrv=1&per_page=400",
          "https://cdn.cboe.com/api/global/delayed_quotes/options/AAPL.json"]:
    s, b = get(u); print("##", s, len(b), u); print(b[:200])
import subprocess; subprocess.run([sys.executable, "-m", "pip", "install", "-q", "openpyxl"])
import openpyxl
s, b = get("https://pages.stern.nyu.edu/~adamodar/pc/datasets/ctryprem.xlsx")
if s == 200:
    wb = openpyxl.load_workbook(io.BytesIO(b), data_only=True, read_only=True)
    for ws in wb.worksheets:
        print("## sheet", ws.title, ws.max_row, ws.max_column)
        for k, row in enumerate(ws.iter_rows(values_only=True)):
            if k > 14: break
            print([c for c in row[:14]])

s,b=get("https://www.imf.org/external/datamapper/api/v1/indicators"); j=json.loads(b); print(len(j["indicators"]), [k for k in j["indicators"] if k in ("NGDP_RPCH","PCPIPCH","LUR","GGXWDG_NGDP","BCA_NGDPD","NGDPD","PPPGDP","GGXCNL_NGDP")])
s,b=get("https://www.imf.org/external/datamapper/api/v1/countries"); print(list(json.loads(b)["countries"].items())[:3])
