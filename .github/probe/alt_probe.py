# Temporary: checks which official alt-data sources answer GitHub's runners (read-only GETs, honest User-Agent).
import urllib.request, urllib.parse, urllib.error, json, gzip, io, re, zipfile
UA = "SandyTerminal/1.0 (https://github.com/Villalobos8/sandy-terminal; personal research)"


def get(u, data=None, headers=None):
    h = {"User-Agent": UA, "Accept-Encoding": "gzip"}; h.update(headers or {})
    try:
        with urllib.request.urlopen(urllib.request.Request(u, data=data, headers=h), timeout=60) as f:
            b = f.read()
            if f.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
            return f.status, b
    except urllib.error.HTTPError as e:
        b = e.read()
        try: b = gzip.decompress(b)
        except Exception: pass
        return e.code, b[:300]
    except Exception as e: return 0, str(e).encode()


def show(name, u, **k):
    s, b = get(u, **k); print("##", name, s, len(b), u[:140]); print(b[:400]); return s, b


show("wikimedia pageviews", "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/Nvidia/daily/20261101/20261204")
q = 'SELECT ?item ?cik ?art WHERE { ?item wdt:P5531 ?cik . ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }'
s, b = show("wikidata cik->article", "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q), headers={"Accept": "application/sparql-results+json"})
try: print("wikidata rows", len(json.loads(b)["results"]["bindings"]))
except Exception as e: print("wikidata parse error", e)

s, b = show("house clerk index", "https://disclosures-clerk.house.gov/public_disc/financial-pdfs/2026FD.zip")
if s == 200:
    z = zipfile.ZipFile(io.BytesIO(b)); print(z.namelist())
    x = z.read([n for n in z.namelist() if n.endswith(".xml")][0]).decode("utf-8", "replace")
    mem = re.findall(r"<Member>(.*?)</Member>", x, re.S); print("filings", len(mem)); print(mem[-1])
    ptr = [m for m in mem if "<FilingType>P</FilingType>" in m]; print("PTR filings", len(ptr))
    from pypdf import PdfReader
    for m in ptr[-4:]:
        doc = re.search(r"<DocID>(\d+)</DocID>", m).group(1); yr = re.search(r"<Year>(\d+)</Year>", m).group(1)
        s2, pdf = get("https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/%s/%s.pdf" % (yr, doc))
        print("## house PTR pdf", doc, s2, len(pdf))
        if s2 == 200:
            try: print(("\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pdf)).pages))[:1800])
            except Exception as e: print("pdf error", e)

show("senate efd home", "https://efdsearch.senate.gov/search/home/")
show("defense.gov contracts rss", "https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=10")
show("usaspending", "https://api.usaspending.gov/api/v2/search/spending_by_award/", data=json.dumps({"filters": {"award_type_codes": ["A", "B", "C", "D"], "recipient_search_text": ["LOCKHEED MARTIN"], "time_period": [{"start_date": "2026-09-01", "end_date": "2026-12-05"}]}, "fields": ["Award ID", "Recipient Name", "Award Amount", "Awarding Agency", "Start Date", "Last Modified Date"], "limit": 5, "sort": "Award Amount", "order": "desc"}).encode(), headers={"Content-Type": "application/json"})
show("apple rss top free", "https://rss.applemarketingtools.com/api/v2/us/apps/top-free/25/apps.json")
show("tsa throughput", "https://www.tsa.gov/travel/passenger-volumes")
show("hn algolia", "https://hn.algolia.com/api/v1/search_by_date?query=nvidia&tags=story&hitsPerPage=3")
show("greenhouse jobs", "https://boards-api.greenhouse.io/v1/boards/stripe/jobs")
show("senate lda", "https://lda.senate.gov/api/v1/filings/?client_name=nvidia&filing_year=2026")
show("finra short vol", "https://cdn.finra.org/equity/regsho/daily/CNMSshvol20261204.txt")
