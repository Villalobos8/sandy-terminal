# Temporary: dumps raw samples of official alt-data sources so the parsers can be written against real documents.
import urllib.request, urllib.parse, urllib.error, json, gzip, io, re, zipfile, http.cookiejar, random
UA = "SandyTerminal/1.0 (https://github.com/Villalobos8/sandy-terminal; personal research)"
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))


def get(u, data=None, headers=None):
    h = {"User-Agent": UA, "Accept-Encoding": "gzip"}; h.update(headers or {})
    try:
        with op.open(urllib.request.Request(u, data=data, headers=h), timeout=60) as f:
            b = f.read()
            if f.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
            return f.status, b
    except urllib.error.HTTPError as e:
        b = e.read()
        try: b = gzip.decompress(b)
        except Exception: pass
        return e.code, b[:500]
    except Exception as e: return 0, str(e).encode()


def txt(h): return re.sub(r"[ \t]+", " ", re.sub(r"<[^>]+>", " ", h)).strip()

# 1. House PTRs: text of a random sample (e-filed and paper) to design the parser
from pypdf import PdfReader
s, b = get("https://disclosures-clerk.house.gov/public_disc/financial-pdfs/2026FD.zip")
z = zipfile.ZipFile(io.BytesIO(b)); x = z.read("2026FD.xml").decode("utf-8", "replace")
mem = re.findall(r"<Member>(.*?)</Member>", x, re.S)
ptr = [m for m in mem if "<FilingType>P</FilingType>" in m]
ids = [re.search(r"<DocID>(\d+)</DocID>", m).group(1) for m in ptr]
print("PTR ids by first digit", {d: sum(1 for i in ids if i[0] == d) for d in "0123456789"})
print(ptr[-1])
random.seed(7)
for doc in random.sample(ids, 25):
    s2, pdf = get("https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/2026/%s.pdf" % doc)
    try: t = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pdf)).pages)
    except Exception as e: t = "ERR %s" % e
    print("=====HOUSE", doc, s2, len(pdf), "chars", len(t)); print(t[:3000])

# 2. Senate eFD: agreement, search for PTRs, one electronic report
s, b = get("https://efdsearch.senate.gov/search/home/")
tok = re.search(rb'name="csrfmiddlewaretoken" value="([^"]+)"', b)
print("=====SENATE home", s, bool(tok))
if tok:
    d = urllib.parse.urlencode({"prohibition_agreement": "1", "csrfmiddlewaretoken": tok.group(1).decode()}).encode()
    s, b = get("https://efdsearch.senate.gov/search/home/", data=d, headers={"Referer": "https://efdsearch.senate.gov/search/home/"})
    print("agree", s, len(b), txt(b.decode("utf-8", "replace"))[:300])
    csrf = [c.value for c in cj if c.name == "csrftoken"]
    d = urllib.parse.urlencode({"draw": 1, "start": 0, "length": 100, "report_types": "[11]", "filer_types": "[]", "submitted_start_date": "01/01/2026 00:00:00",
                                "submitted_end_date": "", "candidate_state": "", "senator_state": "", "office_id": "", "first_name": "", "last_name": "",
                                "order[0][column]": 4, "order[0][dir]": "desc"}).encode()
    s, b = get("https://efdsearch.senate.gov/search/report/data/", data=d, headers={"Referer": "https://efdsearch.senate.gov/search/", "X-CSRFToken": csrf[0] if csrf else ""})
    print("data", s, b[:300])
    try:
        j = json.loads(b); rows = j["data"]; print("recordsTotal", j.get("recordsTotal"), "rows", len(rows)); print(rows[:3])
        done = 0
        for r in rows:
            m = re.search(r'href="([^"]+)"', r[3])
            if not m: continue
            if "/paper/" in m.group(1) and done: continue
            s3, h = get("https://efdsearch.senate.gov" + m.group(1))
            hh = h.decode("utf-8", "replace")
            tb = re.search(r"<table.*?</table>", hh, re.S)
            print("=====SENATE report", s3, m.group(1)); print((tb.group(0) if tb else txt(hh))[:4000])
            done += 1
            if done >= 3: break
    except Exception as e: print("senate err", e)

# 3. DoD contract announcements: RSS + one article
s, b = get("https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=10")
rss = b.decode("utf-8", "replace"); print("=====DOD rss", s); print(rss[:2500])
links = re.findall(r"<link>\s*(https?://[^<\s]+/Article/[^<\s]+)\s*</link>", rss)
print("links", links[:5])
if links:
    s, b = get(links[0]); h = b.decode("utf-8", "replace")
    body = re.search(r'<div class="body"[^>]*>(.*?)</div>\s*</div>', h, re.S)
    print("=====DOD article", s, len(h)); print((body.group(1) if body else h)[:6000])

# 4. TSA checkpoint numbers
s, b = get("https://www.tsa.gov/travel/passenger-volumes"); h = b.decode("utf-8", "replace")
tb = re.search(r"<table.*?</table>", h, re.S); print("=====TSA", s); print((tb.group(0) if tb else h)[:2000])
print("tsa year links", sorted(set(re.findall(r'href="(/travel/passenger-volumes/\d{4})"', h))))
