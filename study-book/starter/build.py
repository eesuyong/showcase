"""교재 정리 노트: 공부 페이지(study.html)와 책 PDF의 원본을 검사하고 만든다.

    python3 -I build.py --check   # 장 파일 검사(오류·주의·분량). 오류가 0이 될 때까지 고친다
    python3 -I build.py           # study.html 만들기
    python3 -I build_book.py      # 책 PDF(<slug>.pdf) 만들기. 넘치는 쪽이 있으면 알려 준다
    (공부 페이지에 PDF 크기를 넣으므로 PDF를 먼저 만들고 build.py를 한 번 더 돌린다)

책 정보: book.json, 교재 차례: toc.json (형식은 skill의 references/chapter-format.md)
교재 차례(toc.json)의 장·절·소절 순서만 따르고, 설명·예·문제는 새로 쓴다. 교재 문장을 옮겨 적지 않는다.

장 파일: chapters/chNN.json (NN = toc.json의 장 번호, 두 자리). 아직 없는 장은 '준비 중'으로 나온다.
{
  "q": "이 장의 질문 한 줄",
  "intro": "이 장이 왜 중요한지 2~3문장",
  "sections": [                                   # toc.json의 절과 같은 개수·같은 순서
    {"h": "절 제목(toc.json과 글자까지 같게)",
     "points": [{"s": "소절 제목(toc.json 그대로)", "t": "핵심 한 줄", "b": "설명 2~4문장", "ex": "생활 속 예(선택)"}],
                                                  # 소절이 있는 절: 소절마다 1~2개, 소절 순서대로, 모든 소절을 한 번 이상
                                                  # 소절이 없는 절: s 없이 요점 2~4개
     "think": {"t": "꼭지 제목(toc.json 그대로)", "b": "따져 볼 점 3~5문장"},   # toc.json에 think가 있는 절만
     "figs": [그림, ...]}                         # 선택
  ],
  "terms": [{"k": "용어", "en": "english", "d": "뜻 한두 문장", "ex": "예(선택)"}],   # 8~14개
  "quiz": [{"q": "문제", "o": ["보기1","보기2","보기3","보기4"], "a": 0, "x": "해설"}],  # 7개, a는 0부터
  "takeaways": ["한 줄 정리", ...]                 # 3~5개
}
글 안에서 **굵게**를 쓸 수 있다. 다른 HTML은 쓰지 않는다(그대로 글자로 나온다).

그림(figs의 한 항목)
  그래프 {"type":"graph", "title":"", "x":"가로축 이름", "y":"세로축 이름", "items":[...], "cap":"그림 설명"}
    좌표는 가로·세로 모두 0~100. items 종류:
      {"t":"line", "p":[[x,y],...], "c":1, "label":"이름", "dash":false, "smooth":false}   c: 1 파랑 2 주황 3 청록 0 회색
      {"t":"area", "p":[[x,y],...], "c":1, "label":"이름", "lp":[x,y]}                   면(옅게 칠함), lp는 글자 위치
      {"t":"pt", "p":[x,y], "label":"A", "xl":"가로 눈금 글자", "yl":"세로 눈금 글자"}     점 + 축까지 점선
      {"t":"arrow", "p":[[x1,y1],[x2,y2]]}                                                이동 화살표
      {"t":"text", "p":[x,y], "s":"글자"}
    line의 label은 마지막 점 옆에 붙는다(lp로 위치를 바꿀 수 있다).
  표 {"type":"table", "title":"", "head":["",...], "rows":[["",...],...], "cap":""}
"""
import html as H, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "chapters")
OUT = os.path.join(HERE, "study.html")

# 책 정보(book.json)와 교재 차례(toc.json)
BOOK = json.load(open(os.path.join(HERE, "book.json"), encoding="utf-8"))
BOOK.setdefault("zero", "서막"); BOOK.setdefault("zero_en", "PROLOGUE"); BOOK.setdefault("think", "생각해 보기"); BOOK.setdefault("goals", [])
# 장 번호: (제목, 시작 쪽, [(절 제목, 쪽, [(소절, 쪽)], [(think 꼭지, 쪽)])])
TOC = {c["n"]: (c["title"], c["page"], [(x["h"], x["page"], [tuple(y) for y in x.get("subs", [])], [tuple(y) for y in x.get("think", [])])
                                        for x in c["sections"]])
       for c in json.load(open(os.path.join(HERE, "toc.json"), encoding="utf-8"))}
LAST_PAGE = BOOK.get("last_page")  # 마지막 장이 끝나는 쪽(모르면 비워 둔다)
GOALS = [(g["h"], g["items"]) for g in BOOK["goals"]]  # 교재 머리말의 목표(선택). 목차 화면과 책 앞부분에 보여 준다

ITEM_KEYS = {"line": {"t", "p", "c", "label", "dash", "smooth", "lp"},
             "area": {"t", "p", "c", "label", "lp"},
             "pt": {"t", "p", "label", "xl", "yl"},
             "arrow": {"t", "p"},
             "text": {"t", "p", "s"}}


def label(n):
    return BOOK["zero"] if n == 0 else f"{n}장"


def page_range(n):
    start = TOC[n][1]
    nxt = [k for k in TOC if k > n]
    end = TOC[min(nxt)][1] - 1 if nxt else LAST_PAGE
    return start, end


def check_chapter(n, ch, err, warn):
    where = label(n)
    toc = TOC[n][2]

    def need(obj, key, typ, at):
        if key not in obj:
            err.append(f"{at}: '{key}'가 없음")
            return False
        if not isinstance(obj[key], typ):
            err.append(f"{at}: '{key}'의 형식이 맞지 않음")
            return False
        if typ is str and not obj[key].strip():
            err.append(f"{at}: '{key}'가 비어 있음")
            return False
        return True

    def text_ok(s, at):
        if re.search(r"<[a-zA-Z/]", s):
            err.append(f"{at}: HTML 태그는 쓰지 않음 → {s[:30]}")
        if s.count("**") % 2:
            err.append(f"{at}: ** 짝이 맞지 않음")

    for k in ("q", "intro"):
        if need(ch, k, str, where):
            text_ok(ch[k], f"{where} {k}")
    unknown = set(ch) - {"q", "intro", "sections", "terms", "quiz", "takeaways"}
    if unknown:
        err.append(f"{where}: 모르는 키 {sorted(unknown)}")

    if need(ch, "sections", list, where):
        if len(ch["sections"]) != len(toc):
            err.append(f"{where}: 절이 {len(ch['sections'])}개(차례에는 {len(toc)}개)")
        for i, s in enumerate(ch["sections"], 1):
            at = f"{where} 절{i}"
            if not isinstance(s, dict):
                err.append(f"{at}: 형식이 맞지 않음")
                continue
            if set(s) - {"h", "points", "think", "figs"}:
                err.append(f"{at}: 모르는 키 {sorted(set(s) - {'h', 'points', 'think', 'figs'})}")
            t = toc[i - 1] if i <= len(toc) else None
            if need(s, "h", str, at) and t and s["h"] != t[0]:
                err.append(f"{at}: 제목이 차례와 다름 → '{s['h']}' (차례: '{t[0]}')")
            subs = [x[0] for x in t[2]] if t else []
            if need(s, "points", list, at):
                if not s["points"]:
                    err.append(f"{at}: points가 비어 있음")
                seen_s, last = [], -1
                for j, p in enumerate(s["points"], 1):
                    pat = f"{at}-{j}"
                    if not isinstance(p, dict):
                        err.append(f"{pat}: 형식이 맞지 않음")
                        continue
                    if set(p) - {"s", "t", "b", "ex"}:
                        err.append(f"{pat}: 모르는 키 {sorted(set(p) - {'s', 't', 'b', 'ex'})}")
                    if not subs:
                        if "s" in p:
                            err.append(f"{pat}: 이 절은 차례에 소절이 없어 s를 쓰지 않음")
                    elif need(p, "s", str, pat):
                        if p["s"] not in subs:
                            err.append(f"{pat}: 소절 '{p['s']}'가 이 절의 차례에 없음")
                        else:
                            k = subs.index(p["s"])
                            if k < last:
                                err.append(f"{pat}: 소절 순서가 차례와 다름('{p['s']}')")
                            last = max(last, k)
                            seen_s.append(p["s"])
                    for k in ("t", "b"):
                        if need(p, k, str, pat):
                            text_ok(p[k], pat)
                    if "ex" in p:
                        if isinstance(p["ex"], str) and p["ex"].strip():
                            text_ok(p["ex"], pat)
                        else:
                            err.append(f"{pat}: ex가 비어 있음")
                miss = [x for x in subs if x not in seen_s]
                if miss:
                    err.append(f"{at}: 다루지 않은 소절 {miss}")
            crit = t[3] if t else []
            if crit:
                if not isinstance(s.get("think"), dict):
                    err.append(f"{at}: 차례에 '{BOOK['think']}'({crit[0][0]})가 있어 think가 필요함")
                else:
                    th = s["think"]
                    if set(th) - {"t", "b"}:
                        err.append(f"{at} think: 모르는 키 {sorted(set(th) - {'t', 'b'})}")
                    if th.get("t") != crit[0][0]:
                        err.append(f"{at} think: 제목이 차례와 다름 → '{th.get('t')}' (차례: '{crit[0][0]}')")
                    if need(th, "b", str, f"{at} think"):
                        text_ok(th["b"], f"{at} think")
            elif "think" in s:
                err.append(f"{at}: 차례에 없는 think")
            for j, f in enumerate(s.get("figs", []), 1):
                check_fig(f, f"{at} 그림{j}", err)

    if need(ch, "terms", list, where):
        if not 5 <= len(ch["terms"]) <= 18:
            warn.append(f"{where}: 용어가 {len(ch['terms'])}개(8~14개 권장)")
        seen = set()
        for i, t in enumerate(ch["terms"], 1):
            at = f"{where} 용어{i}"
            if not isinstance(t, dict):
                err.append(f"{at}: 형식이 맞지 않음")
                continue
            if set(t) - {"k", "en", "d", "ex"}:
                err.append(f"{at}: 모르는 키 {sorted(set(t) - {'k', 'en', 'd', 'ex'})}")
            for k in ("k", "d"):
                if need(t, k, str, at):
                    text_ok(t[k], at)
            if t.get("k") in seen:
                err.append(f"{at}: 용어 '{t['k']}'가 두 번 나옴")
            seen.add(t.get("k"))

    if need(ch, "quiz", list, where):
        if not 4 <= len(ch["quiz"]) <= 10:
            warn.append(f"{where}: 문제가 {len(ch['quiz'])}개(7개 권장)")
        answers = []
        for i, q in enumerate(ch["quiz"], 1):
            at = f"{where} 문제{i}"
            if not isinstance(q, dict):
                err.append(f"{at}: 형식이 맞지 않음")
                continue
            if set(q) - {"q", "o", "a", "x"}:
                err.append(f"{at}: 모르는 키 {sorted(set(q) - {'q', 'o', 'a', 'x'})}")
            for k in ("q", "x"):
                if need(q, k, str, at):
                    text_ok(q[k], at)
            if need(q, "o", list, at):
                if not 3 <= len(q["o"]) <= 5 or not all(isinstance(o, str) and o.strip() for o in q["o"]):
                    err.append(f"{at}: 보기는 3~5개의 글")
                elif len(set(q["o"])) != len(q["o"]):
                    err.append(f"{at}: 같은 보기가 있음")
                if not isinstance(q.get("a"), int) or not 0 <= q["a"] < len(q["o"]):
                    err.append(f"{at}: 정답 번호 a가 보기 범위를 벗어남")
                else:
                    answers.append(q["a"])
        if len(answers) >= 5 and len(set(answers)) == 1:
            warn.append(f"{where}: 정답이 모두 {answers[0] + 1}번(화면에서 섞지만 원본도 고르게)")

    if need(ch, "takeaways", list, where):
        if not ch["takeaways"] or not all(isinstance(x, str) and x.strip() for x in ch["takeaways"]):
            err.append(f"{where}: takeaways는 글 목록")


def check_fig(f, at, err):
    if not isinstance(f, dict):
        err.append(f"{at}: 형식이 맞지 않음")
        return
    kind = f.get("type")
    if kind == "table":
        if set(f) - {"type", "title", "head", "rows", "cap"}:
            err.append(f"{at}: 모르는 키 {sorted(set(f) - {'type', 'title', 'head', 'rows', 'cap'})}")
        head, rows = f.get("head"), f.get("rows")
        if not isinstance(head, list) or not isinstance(rows, list) or not rows:
            err.append(f"{at}: 표에는 head와 rows가 필요함")
            return
        for r in rows:
            if not isinstance(r, list) or len(r) != len(head):
                err.append(f"{at}: 줄의 칸 수가 head({len(head)}칸)와 다름 → {r}")
        return
    if kind != "graph":
        err.append(f"{at}: type은 graph나 table")
        return
    if set(f) - {"type", "title", "x", "y", "items", "cap"}:
        err.append(f"{at}: 모르는 키 {sorted(set(f) - {'type', 'title', 'x', 'y', 'items', 'cap'})}")
    for k in ("x", "y"):
        if not isinstance(f.get(k), str):
            err.append(f"{at}: 축 이름 '{k}'가 없음")
    items = f.get("items")
    if not isinstance(items, list) or not items:
        err.append(f"{at}: items가 비어 있음")
        return

    def xy(p):
        return (isinstance(p, list) and len(p) == 2 and all(isinstance(v, (int, float)) and -5 <= v <= 105 for v in p))

    for i, it in enumerate(items, 1):
        iat = f"{at} 항목{i}"
        t = it.get("t") if isinstance(it, dict) else None
        if t not in ITEM_KEYS:
            err.append(f"{iat}: t는 {sorted(ITEM_KEYS)} 중 하나")
            continue
        if set(it) - ITEM_KEYS[t]:
            err.append(f"{iat}: {t}에 없는 키 {sorted(set(it) - ITEM_KEYS[t])}")
        p = it.get("p")
        if t in ("line", "area", "arrow"):
            if not isinstance(p, list) or not all(xy(q) for q in p) or len(p) < (3 if t == "area" else 2):
                err.append(f"{iat}: p는 [[x,y],...] (0~100)")
            if t == "arrow" and isinstance(p, list) and len(p) != 2:
                err.append(f"{iat}: 화살표는 점 두 개")
        elif not xy(p):
            err.append(f"{iat}: p는 [x,y] (0~100)")
        if "c" in it and it["c"] not in (0, 1, 2, 3):
            err.append(f"{iat}: c는 0~3")
        if "lp" in it and not xy(it["lp"]):
            err.append(f"{iat}: lp는 [x,y]")
        if t == "text" and not isinstance(it.get("s"), str):
            err.append(f"{iat}: text에는 s가 필요함")


def load():
    chapters, err, warn = {}, [], []
    for n in TOC:
        path = os.path.join(SRC, f"ch{n:02d}.json")
        if not os.path.exists(path):
            continue
        try:
            with open(path, encoding="utf-8") as fp:
                ch = json.load(fp)
        except json.JSONDecodeError as e:
            err.append(f"{label(n)}: JSON을 읽지 못함 ({e})")
            continue
        check_chapter(n, ch, err, warn)
        chapters[n] = ch
    return chapters, err, warn


def size(ch):
    s = json.dumps(ch, ensure_ascii=False)
    return len(re.sub(r'[\s"{}\[\],:]|"[a-z]+":', "", s))


def export(chapters):
    chs = {}
    for n, (title, page, secs) in TOC.items():
        start, end = page_range(n)
        c = {"n": n, "label": label(n), "title": title, "page": start, "end": end,
             "toc": [{"h": h, "page": pg, "subs": [list(x) for x in subs], "think": [list(x) for x in crit]}
                     for h, pg, subs, crit in secs]}
        if n in chapters:
            c.update(chapters[n])
        chs[n] = c
    book = {k: BOOK.get(k) for k in ("title", "en", "slug", "source", "zero", "zero_en", "think")}
    return {"chapters": chs, "goals": [{"h": h, "items": items} for h, items in GOALS], "book": book}


def main():
    chapters, err, warn = load()
    if "--check" in sys.argv:
        for n in TOC:
            if n in chapters:
                ch = chapters[n]
                figs = sum(len(s.get("figs", [])) for s in ch.get("sections", []) if isinstance(s, dict))
                pts = sum(len(s.get("points", [])) for s in ch.get("sections", []) if isinstance(s, dict))
                print(f"{label(n):>4} {TOC[n][0]}: 절 {len(ch.get('sections', []))} · 요점 {pts} · 용어 {len(ch.get('terms', []))}"
                      f" · 문제 {len(ch.get('quiz', []))} · 그림 {figs} · 약 {size(ch)}자")
        missing = [label(n) for n in TOC if n not in chapters]
        if missing:
            print("아직 없는 장:", ", ".join(missing))
        for w in warn:
            print("주의:", w)
        for e in err:
            print("오류:", e)
        print(f"{len(chapters)}/{len(TOC)}장, 오류 {len(err)} · 주의 {len(warn)}")
        sys.exit(1 if err else 0)
    if err:
        for e in err:
            print("오류:", e)
        sys.exit("오류가 있어 만들지 않았어요. --check로 확인하세요.")
    out = export(chapters)
    pdf = os.path.join(HERE, BOOK["slug"] + ".pdf")
    if os.path.exists(pdf):
        out["pdf"] = f"{os.path.getsize(pdf) / 1024 / 1024:.1f}MB"
    data = json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    with open(os.path.join(HERE, "web.css"), encoding="utf-8") as fp:
        css = fp.read()
    js = "\n".join(open(os.path.join(HERE, f), encoding="utf-8").read() for f in ("graph.js", "web.js"))
    page = ('<!doctype html><html lang="ko"><head><meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">\n'
            f'<title>{H.escape(BOOK["title"])}</title><style>{css}</style></head><body>\n'
            f'<header class="top" id="top"><a class="brand" href="#">{H.escape(BOOK["title"])}</a><nav>'
            '<a href="#">목차</a><a href="#terms">용어집</a></nav></header>\n'
            '<main id="app"><p class="loading">불러오는 중…</p></main>\n'
            f'<script type="application/json" id="data">{data}</script>\n'
            f'<script>{js}</script></body></html>\n')
    with open(OUT, "w", encoding="utf-8") as fp:
        fp.write(page)
    print(f"study.html: {len(chapters)}/{len(TOC)}장, {len(page) // 1024}KB")


if __name__ == "__main__":
    main()
