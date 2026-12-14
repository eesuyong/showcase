"""책 PDF.  python3 -I build_book.py → book.html, <slug>.pdf (book.json의 slug)

장 데이터는 build.py와 같은 chapters/*.json을 쓴다. 쪽 나누기는 book.js가 브라우저에서 하고
(차례·찾아보기 쪽수까지 채움), 이 스크립트는 headless Chrome으로 결과를 확인한 뒤 PDF로 인쇄한다.
"""
import datetime, html as H, json, os, re, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build import load, export, BOOK

def find_chrome():
    """Chrome(또는 Chromium) 실행 파일. 환경 변수 CHROME이 있으면 그것을 쓴다."""
    for c in [os.environ.get("CHROME"), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
              "/Applications/Chromium.app/Contents/MacOS/Chromium",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe"] + \
             [shutil.which(n) for n in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome")]:
        if c and os.path.exists(c):
            return c
    sys.exit("Chrome이나 Chromium을 찾지 못했어요. 설치하거나 환경 변수 CHROME에 경로를 넣어 주세요.")


CHROME = find_chrome()
HTML = os.path.join(HERE, "book.html")
PDF = os.path.join(HERE, BOOK["slug"] + ".pdf")


def chrome(*args):
    with tempfile.TemporaryDirectory() as prof:
        return subprocess.run([CHROME, "--headless", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={prof}",
                               "--virtual-time-budget=30000", *args], capture_output=True, text=True, timeout=600)


def main():
    chapters, err, _ = load()
    if err:
        sys.exit("장 데이터에 오류가 있어요. build.py --check로 확인하세요.")
    data = export(chapters)
    data["date"] = datetime.date.today().strftime("%Y년 %-m월")
    js = "\n".join(open(os.path.join(HERE, f), encoding="utf-8").read() for f in ("graph.js", "book.js"))
    css = open(os.path.join(HERE, "book.css"), encoding="utf-8").read()
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    page = (f'<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>{H.escape(BOOK["title"])}</title>'
            f'<style>{css}</style></head><body><main id="book"></main>'
            f'<script type="application/json" id="data">{blob}</script>'
            f'<script>{js}</script></body></html>\n')
    with open(HTML, "w", encoding="utf-8") as fp:
        fp.write(page)
    url = "file://" + HTML
    dom = chrome("--dump-dom", url).stdout
    m = re.search(r'<body[^>]*data-pages="(\d+)"[^>]*data-overflow="([^"]*)"', dom)
    if not m:
        sys.exit("쪽 나누기 결과를 읽지 못했어요(book.js 오류?).")
    pages, over = int(m.group(1)), m.group(2)
    print(f"{pages}쪽" + (f", 넘치는 쪽: {over}" if over else ", 넘치는 쪽 없음"))
    if "--no-pdf" in sys.argv:
        return
    r = chrome("--no-pdf-header-footer", "--generate-pdf-document-outline", f"--print-to-pdf={PDF}", url)
    if not os.path.exists(PDF):
        sys.exit("PDF를 만들지 못했어요: " + r.stderr[-500:])
    print(f"{os.path.basename(PDF)}: {os.path.getsize(PDF) / 1024 / 1024:.1f}MB")


if __name__ == "__main__":
    main()
