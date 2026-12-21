"""교재 정리 노트: 공부 페이지(study.html)와 책 PDF의 원본을 검사하고 만든다.

    python3 -I build.py --check   # 작성 중 검사: 쓴 장만 본다. 아직 없는 장·모자란 문제·목표는 '주의'로만 알린다
    python3 -I build.py --final   # 최종본 검사: 차례의 모든 장, 장마다 목표(aims)와 켠 종류별 최소 문제 수,
                                  #   목표마다 그것을 확인하는 문제(g)가 있어야 통과. PDF(build_book.py)도 이 기준을 쓴다
    python3 -I build.py           # study.html 만들기 (PDF가 없어도 만든다)
    python3 -I build_book.py      # 책 PDF(<slug>.pdf) 만들기. 넘치는 쪽이 있으면 알려 준다
    순서: 웹을 먼저 만들어 확인하고, 사용자가 내용을 확정한 뒤에 PDF를 만든다.
          PDF를 만든 다음 build.py를 한 번 더 돌리면 공부 페이지에 PDF 받기 버튼(크기)이 붙는다.
책 정보: book.json, 교재 차례: toc.json (형식은 skill의 references/chapter-format.md)
이 책에서 쓰는 기능: book.json의 "use"(과목 성격에 맞춰 고른다). 4지선다·그래프·표는 늘 쓰고, 나머지는 켠 것만 쓴다.
  ox O/X 문제 · num 계산 문제 · math 수식 · img 그림 파일 · ruby 읽는 법 · say 듣기(speak 언어 필요)
  wrong 오답 노트 · exam 모의고사.   use를 빼면 ["ox", "wrong", "exam"]. 켜지 않은 기능을 원고에 쓰면 --check가 오류로 막는다.
교재 차례(toc.json)의 장·절·소절 순서만 따르고, 설명·예·문제는 새로 쓴다. 교재 문장을 옮겨 적지 않는다.
장 파일: chapters/chNN.json (NN = toc.json의 장 번호, 두 자리). 아직 없는 장은 '준비 중'으로 나온다.
{
  "q": "이 장의 질문 한 줄",
  "aims": ["이 장을 마치면 할 수 있는 것", ...],    # 2~4개. "~를 구별한다", "~를 계산한다"처럼 설명하거나 판단할 수 있는 일
  "intro": "이 장이 왜 중요한지 2~3문장",
  "sections": [                                   # toc.json의 절과 같은 개수·같은 순서
    {"h": "절 제목(toc.json과 글자까지 같게)",
     "points": [{"s": "소절 제목(toc.json 그대로)", "t": "핵심 한 줄", "b": "설명 2~4문장", "ex": "생활 속 예(선택)"}],
                                                  # 소절이 있는 절: 소절마다 1~2개, 소절 순서대로, 모든 소절을 한 번 이상
                                                  # 소절이 없는 절: s 없이 요점 2~4개
     "think": {"t": "꼭지 제목(toc.json 그대로)", "b": "따져 볼 점 3~5문장"},   # toc.json에 think가 있는 절만
     "figs": [그림, ...]}                         # 선택
  ],
  "terms": [{"k": "용어", "en": "english", "d": "뜻 한두 문장", "ex": "예(선택)", "say": "읽어 줄 말(선택)"}],   # 8~14개
  "quiz": [                                       # 10~15개. 종류(t)를 섞는다. 어느 문제든 "fig"(그림 하나)를 붙일 수 있다
    {"q": "문제", "o": ["보기1","보기2","보기3","보기4"], "a": 0, "x": "해설"},     # 4지선다(t 생략 = "mc"), a는 0부터
    {"t": "ox", "q": "문장", "a": true, "x": "해설"},                              # O/X, a는 true(O)·false(X)
    {"t": "num", "q": "문제", "a": 1.5, "unit": "배", "tol": 0.05, "calc": "(20/90)/(200/1100)", "x": "풀이"}
                                                  # 계산(숫자 입력): tol은 허용 오차, calc는 검사가 다시 계산하는 풀이식
  ],
  "takeaways": ["한 줄 정리", ...],                # 3~5개
  "quiz": [문제, ...]                              # 문제마다 "g": 확인하는 목표 번호(aims의 0부터, 여럿이면 [0, 2])
}
글 안에서 쓸 수 있는 꾸밈(다른 HTML은 쓰지 않는다. 그대로 글자로 나온다)
  **굵게**
  {漢字|かんじ}     읽는 법(루비, use에 ruby). 글자 위에 작게 읽는 법이 나온다
  {{말}}            웹에서 눌러 들을 수 있는 말(use에 say, 소리는 book.json의 speak 언어로). PDF에서는 그냥 글자
  그래서 글 안에 중괄호 { } 를 다른 뜻으로 쓰지 않는다.
그림(figs의 한 항목, 또는 문제의 fig)
  그래프 {"type":"graph", "title":"", "x":"가로축 이름", "y":"세로축 이름", "items":[...], "cap":"그림 설명"}
    좌표는 가로·세로 모두 0~100. items 종류:
      {"t":"line", "p":[[x,y],...], "c":1, "label":"이름", "dash":false, "smooth":false}   c: 1 파랑 2 주황 3 청록 0 회색
      {"t":"area", "p":[[x,y],...], "c":1, "label":"이름", "lp":[x,y]}                   면(옅게 칠함), lp는 글자 위치
      {"t":"pt", "p":[x,y], "label":"A", "xl":"가로 눈금 글자", "yl":"세로 눈금 글자"}     점 + 축까지 점선
      {"t":"arrow", "p":[[x1,y1],[x2,y2]]}                                                이동 화살표
      {"t":"text", "p":[x,y], "s":"글자"}
    line의 label은 마지막 점 옆에 붙는다(lp로 위치를 바꿀 수 있다).
  표 {"type":"table", "title":"", "head":["",...], "rows":[["",...],...], "cap":""}   head를 모두 ""로 두면 머리 줄 없이
  수식(use에 math) {"type":"math", "title":"", "lines":["Y = C + I + G + NX", "x^2 + y_t = z^{n+1}"], "cap":""}
    한 줄에 식 하나. x^2·x^{n+1}은 위첨자, y_t·y_{t-1}은 아래첨자. 그 밖에는 쓴 그대로 나온다
  그림 파일(use에 img) {"type":"img", "src":"img/파일.png", "alt":"그림 내용", "title":"", "cap":""}
    책 폴더 안의 png·jpg·svg. 만들 때 페이지 안에 넣는다(한 파일에 300KB 넘지 않게). 남이 만든 그림은 쓰지 않는다
"""
import base64, html as H, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "chapters")
OUT = os.path.join(HERE, "study.html")

# 책 정보(book.json)와 교재 차례(toc.json)
BOOK = json.load(open(os.path.join(HERE, "book.json"), encoding="utf-8"))
for k, v in {"zero": "서막", "zero_en": "PROLOGUE", "think": "생각해 보기", "goals": [],
             "unit": "장", "unit_en": "CHAPTER", "pages": True, "parts": [], "speak": "", "use": ["ox", "wrong", "exam"],
             "quiz": [10, 15], "size": None}.items():
    BOOK.setdefault(k, v)
# 켜고 끄는 기능(book.json의 use). 과목 성격을 보고 ① 준비에서 정한다. 목록에 없는 기능을 원고에 쓰면 오류, 화면에도 나오지 않는다.
# 4지선다·그래프·표는 늘 쓴다.
FEATURES = {"ox": "O/X 문제", "num": "계산 문제", "math": "수식", "img": "그림 파일",
            "ruby": "읽는 법", "say": "듣기", "wrong": "오답 노트", "exam": "모의고사"}
USE = set(BOOK["use"]) if isinstance(BOOK["use"], list) else set()
PAGES = bool(BOOK["pages"])  # false면 교재 쪽수를 쓰지 않는다(강의·직접 기획한 책). toc.json의 page는 빼도 된다


def _pairs(xs):
    """소절·think 목록: [["제목", 쪽], ...] 또는 쪽 없이 ["제목", ...]"""
    return [(y, None) if isinstance(y, str) else (y[0], y[1] if len(y) > 1 else None) for y in xs]


# 장 번호: (제목, 시작 쪽, [(절 제목, 쪽, [(소절, 쪽)], [(think 꼭지, 쪽)])])
TOC = {c["n"]: (c["title"], c.get("page"), [(x["h"], x.get("page"), _pairs(x.get("subs", [])), _pairs(x.get("think", [])))
                                             for x in c["sections"]])
       for c in json.load(open(os.path.join(HERE, "toc.json"), encoding="utf-8"))}
LAST_PAGE = BOOK.get("last_page")  # 마지막 장이 끝나는 쪽(모르면 비워 둔다)
GOALS = [(g["h"], g["items"]) for g in BOOK["goals"]]  # 교재 머리말의 목표(선택). 목차 화면과 책 앞부분에 보여 준다

ITEM_KEYS = {"line": {"t", "p", "c", "label", "dash", "smooth", "lp"},
             "area": {"t", "p", "c", "label", "lp"},
             "pt": {"t", "p", "label", "xl", "yl"},
             "arrow": {"t", "p"},
             "text": {"t", "p", "s"}}
FIG_KEYS = {"graph": {"type", "title", "x", "y", "items", "cap"},
            "table": {"type", "title", "head", "rows", "cap"},
            "math": {"type", "title", "lines", "cap"},
            "img": {"type", "title", "src", "alt", "cap"}}
IMG_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml"}

# 퀴즈: 종류와 장마다 권장 개수(최소, 최대). 책에 따라 계산 문제가 없을 수 있다(num 0개도 괜찮다)
# 장마다 문제 수(book.json quiz, 기본 [10, 15])와 분량(book.json size, 예: [3000, 6000]자)은 과목과 독자 수준에 맞춰 ①에서 정한다.
QUIZ_KEYS = {"mc": {"t", "q", "o", "a", "x", "fig", "g"}, "ox": {"t", "q", "a", "x", "fig", "g"},
             "num": {"t", "q", "a", "x", "fig", "unit", "tol", "calc", "g"}}
_q = BOOK["quiz"]
QUIZ_TOTAL = tuple(_q) if isinstance(_q, list) and len(_q) == 2 and all(isinstance(x, int) for x in _q) and 1 <= _q[0] <= _q[1] else (10, 15)
_other = bool({"ox", "num"} & USE)
QUIZ_NEED = {"mc": (max(3, QUIZ_TOTAL[0] // 2), QUIZ_TOTAL[1]) if _other else QUIZ_TOTAL, "ox": (2, 5) if "ox" in USE else (0, 0),
             "num": (1, 5) if "num" in USE else (0, 0), "fig": (0, 4)}
QUIZ_NAME = {"mc": "4지선다", "ox": "O/X", "num": "계산", "fig": "그림 문제"}
BANNED = re.compile(r"모두\s*(맞|옳|틀|정답)|둘\s*다\s*(아니|맞|옳|틀)|정답\s*없|위의\s*(것\s*)?모두|해당\s*없")
CALC_OK = re.compile(r"[0-9.+\-*/() ]+")


def label(n):
    return BOOK["zero"] if n == 0 else f"{n}{BOOK['unit']}"


def page_range(n):
    if not PAGES:
        return None, None
    start = TOC[n][1]
    nxt = [k for k in TOC if k > n]
    end = TOC[min(nxt)][1] - 1 if nxt and TOC[min(nxt)][1] else LAST_PAGE
    return start, end


def calc(expr):
    """계산 문제의 풀이식(숫자와 + - * / ( ) 만)을 계산한다. 식이 아니면 None."""
    if not isinstance(expr, str) or not CALC_OK.fullmatch(expr) or "**" in expr:
        return None
    try:
        return eval(expr, {"__builtins__": {}}, {})
    except (SyntaxError, ZeroDivisionError, TypeError):
        return None


def text_ok(s, at, err):
    if re.search(r"<[a-zA-Z/]", s):
        err.append(f"{at}: HTML 태그는 쓰지 않음 → {s[:30]}")
    if s.count("**") % 2:
        err.append(f"{at}: ** 짝이 맞지 않음")
    if "ruby" not in USE and re.search(r"\{[^{}|]+\|[^{}|]+\}", s):
        err.append(f"{at}: 읽는 법 {{漢字|かんじ}}은 book.json use에 ruby를 켠 책에서만 씀 → {s[:30]}")
    if "say" not in USE and re.search(r"\{\{[^{}]", s):
        err.append(f"{at}: 듣기 {{{{말}}}}은 book.json use에 say를 켠 책에서만 씀 → {s[:30]}")
    rest = re.sub(r"\{[^{}|]+\|[^{}|]+\}", "", s)   # 읽는 법을 먼저 지우고
    rest = re.sub(r"\{\{[^{}]+\}\}", "", rest)          # 듣기 말(안에 읽는 법이 있어도 된다)
    if "{" in rest or "}" in rest:
        err.append(f"{at}: 중괄호는 {{漢字|かんじ}}(읽는 법)이나 {{{{말}}}}(듣기)에만 씀 → {s[:30]}")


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

    for k in ("q", "intro"):
        if need(ch, k, str, where):
            text_ok(ch[k], f"{where} {k}", err)
    unknown = set(ch) - {"q", "aims", "intro", "sections", "terms", "quiz", "takeaways"}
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
                            text_ok(p[k], pat, err)
                    if "ex" in p:
                        if isinstance(p["ex"], str) and p["ex"].strip():
                            text_ok(p["ex"], pat, err)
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
                        text_ok(th["b"], f"{at} think", err)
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
            if set(t) - {"k", "en", "d", "ex", "say"}:
                err.append(f"{at}: 모르는 키 {sorted(set(t) - {'k', 'en', 'd', 'ex', 'say'})}")
            for k in ("k", "d"):
                if need(t, k, str, at):
                    text_ok(t[k], at, err)
            if "say" in t and not (isinstance(t["say"], str) and t["say"].strip()):
                err.append(f"{at}: say가 비어 있음")
            if "say" in t and "say" not in USE:
                err.append(f"{at}: 용어의 say(듣기)는 book.json use에 say를 켠 책에서만 씀")
            if t.get("k") in seen:
                err.append(f"{at}: 용어 '{t['k']}'가 두 번 나옴")
            seen.add(t.get("k"))

    if need(ch, "quiz", list, where):
        check_quiz(ch["quiz"], where, err, warn)
    check_aims(ch, where, err, warn)
    if BOOK["size"] and isinstance(BOOK["size"], list) and len(BOOK["size"]) == 2:
        lo, hi = BOOK["size"]
        if not lo <= size(ch) <= hi:
            warn.append(f"{where}: 분량 약 {size(ch)}자(이 책 기준 {lo}~{hi}자)")

    if need(ch, "takeaways", list, where):
        if not ch["takeaways"] or not all(isinstance(x, str) and x.strip() for x in ch["takeaways"]):
            err.append(f"{where}: takeaways는 글 목록")


def check_aims(ch, where, err, warn):
    """학습 목표(aims)와 그것을 확인하는 문제(g). 작성 중에는 주의, 최종본(--final)에서는 오류."""
    short = err if FINAL else warn
    aims = ch.get("aims")
    if aims is None:
        short.append(f"{where}: aims(이 {BOOK['unit']}을 마치면 할 수 있는 것 2~4개)가 없음")
        return
    if not isinstance(aims, list) or not all(isinstance(x, str) and x.strip() for x in aims):
        err.append(f"{where}: aims는 글 목록")
        return
    if not 2 <= len(aims) <= 4:
        warn.append(f"{where}: 목표가 {len(aims)}개(2~4개 권장)")
    for a in aims:
        text_ok(a, f"{where} aims", err)
    hit = set()
    for i, q in enumerate(ch.get("quiz") or [], 1):
        if not isinstance(q, dict) or "g" not in q:
            continue
        g = q["g"] if isinstance(q["g"], list) else [q["g"]]
        if not g or not all(isinstance(k, int) and not isinstance(k, bool) and 0 <= k < len(aims) for k in g):
            err.append(f"{where} 문제{i}: g는 aims 번호(0부터 {len(aims) - 1}까지) 또는 그 목록")
        else:
            hit.update(g)
    for k, a in enumerate(aims):
        if k not in hit:
            short.append(f"{where}: 목표 {k}「{a[:20]}」를 확인하는 문제가 없음(문제에 \"g\": {k})")


def check_quiz(quiz, where, err, warn):
    """퀴즈 한 장 분량. 종류: mc(4지선다, 기본) · ox · num(숫자 입력). 어느 종류든 fig(그림)를 붙일 수 있다."""
    short = err if FINAL else warn  # 모자란 것은 최종본에서 오류, 많은 것은 늘 주의
    lo, hi = QUIZ_TOTAL
    if len(quiz) < lo:
        short.append(f"{where}: 문제가 {len(quiz)}개(이 책은 {lo}~{hi}개)")
    elif len(quiz) > hi:
        warn.append(f"{where}: 문제가 {len(quiz)}개(이 책은 {lo}~{hi}개)")
    count = {k: 0 for k in QUIZ_NEED}
    answers, oxs, seen = [], [], set()
    for i, q in enumerate(quiz, 1):
        at = f"{where} 문제{i}"
        if not isinstance(q, dict):
            err.append(f"{at}: 형식이 맞지 않음")
            continue
        t = q.get("t", "mc")
        if t not in QUIZ_KEYS:
            err.append(f"{at}: t는 mc·ox·num 중 하나")
            continue
        count[t] += 1
        if t != "mc" and t not in USE:
            err.append(f"{at}: 이 책은 {FEATURES[t]}를 쓰지 않음(book.json use에 {t}가 없음)")
            continue
        if set(q) - QUIZ_KEYS[t]:
            err.append(f"{at}: {t} 문제에 없는 키 {sorted(set(q) - QUIZ_KEYS[t])}")
        for k in ("q", "x"):
            if not isinstance(q.get(k), str) or not q[k].strip():
                err.append(f"{at}: '{k}'가 없거나 비어 있음")
            else:
                text_ok(q[k], at, err)
        if q.get("q") in seen:
            err.append(f"{at}: 같은 문제가 두 번 나옴")
        seen.add(q.get("q"))
        if "fig" in q:
            count["fig"] += 1
            check_fig(q["fig"], f"{at} 그림", err)
        if t == "mc":
            o = q.get("o")
            if not isinstance(o, list) or not 3 <= len(o) <= 5 or not all(isinstance(x, str) and x.strip() for x in o):
                err.append(f"{at}: 보기는 3~5개의 글")
                continue
            if len(set(o)) != len(o):
                err.append(f"{at}: 같은 보기가 있음")
            if any(BANNED.search(x) for x in o):
                err.append(f"{at}: '모두 맞다·정답 없음'류 보기는 쓰지 않음")
            for x in o:
                text_ok(x, at, err)
            a = q.get("a")
            if not isinstance(a, int) or isinstance(a, bool) or not 0 <= a < len(o):
                err.append(f"{at}: 정답 번호 a가 보기 범위를 벗어남(0부터)")
            else:
                answers.append(a)
        elif t == "ox":
            if not isinstance(q.get("a"), bool):
                err.append(f"{at}: O/X 문제의 a는 true(O) 또는 false(X)")
            else:
                oxs.append(q["a"])
        else:
            a, tol = q.get("a"), q.get("tol", 0)
            if not isinstance(a, (int, float)) or isinstance(a, bool):
                err.append(f"{at}: 계산 문제의 a는 숫자")
                continue
            if not isinstance(tol, (int, float)) or isinstance(tol, bool) or tol < 0:
                err.append(f"{at}: tol(허용 오차)은 0 이상의 숫자")
                continue
            v = calc(q.get("calc"))
            if v is None:
                err.append(f"{at}: calc에 풀이식을 숫자와 + - * / ( )로 적어야 함(답을 다시 계산함)")
            elif abs(v - a) > tol + 1e-9:
                err.append(f"{at}: 풀이식 {q['calc']} = {v:g}인데 답이 {a:g}(허용 오차 {tol:g})")
            if "unit" in q and not (isinstance(q["unit"], str) and q["unit"].strip()):
                err.append(f"{at}: unit이 비어 있음")
    for k, (lo, hi) in QUIZ_NEED.items():
        if (k in ("ox", "num") and k not in USE):
            continue  # 끈 종류는 위에서 오류로 잡는다
        if count[k] < lo:
            short.append(f"{where}: {QUIZ_NAME[k]} {count[k]}개(최소 {lo}개)")
        elif count[k] > hi:
            warn.append(f"{where}: {QUIZ_NAME[k]} {count[k]}개(권장 {lo}~{hi}개)")
    if len(answers) >= 5 and max(answers.count(k) for k in set(answers)) > len(answers) / 2:
        warn.append(f"{where}: 4지선다 정답 번호가 한쪽에 몰림 {[answers.count(k) for k in range(4)]} (화면에서 섞지만 원본도 고르게)")
    if len(oxs) >= 4 and len(set(oxs)) == 1:
        warn.append(f"{where}: O/X 정답이 모두 {'O' if oxs[0] else 'X'}")


def check_fig(f, at, err):
    if not isinstance(f, dict):
        err.append(f"{at}: 형식이 맞지 않음")
        return
    kind = f.get("type")
    if kind not in FIG_KEYS:
        err.append(f"{at}: type은 {', '.join(FIG_KEYS)} 중 하나")
        return
    if kind in ("math", "img") and kind not in USE:
        err.append(f"{at}: 이 책은 {FEATURES[kind]}을 쓰지 않음(book.json use에 {kind}가 없음)")
        return
    if set(f) - FIG_KEYS[kind]:
        err.append(f"{at}: 모르는 키 {sorted(set(f) - FIG_KEYS[kind])}")
    for k in ("title", "cap"):
        if isinstance(f.get(k), str):
            text_ok(f[k], at, err)
    if kind == "table":
        head, rows = f.get("head"), f.get("rows")
        if not isinstance(head, list) or not isinstance(rows, list) or not rows:
            err.append(f"{at}: 표에는 head와 rows가 필요함")
            return
        for r in rows:
            if not isinstance(r, list) or len(r) != len(head):
                err.append(f"{at}: 줄의 칸 수가 head({len(head)}칸)와 다름 → {r}")
        return
    if kind == "math":
        lines = f.get("lines")
        if not isinstance(lines, list) or not lines or not all(isinstance(x, str) and x.strip() for x in lines):
            err.append(f"{at}: 수식에는 lines(식 목록)가 필요함")
        elif any(re.search(r"<[a-zA-Z/]", x) for x in lines):
            err.append(f"{at}: 수식에 HTML 태그는 쓰지 않음")
        return
    if kind == "img":
        src = f.get("src")
        path = os.path.normpath(os.path.join(HERE, src)) if isinstance(src, str) else ""
        if not isinstance(src, str) or os.path.splitext(src)[1].lower() not in IMG_TYPES:
            err.append(f"{at}: src는 책 폴더 안의 png·jpg·svg 파일")
        elif not path.startswith(HERE + os.sep) or not os.path.isfile(path):
            err.append(f"{at}: 그림 파일이 없음 → {src}")
        elif os.path.getsize(path) > 300 * 1024:
            err.append(f"{at}: 그림 파일이 300KB를 넘음 → {src} (줄이거나 svg로)")
        if not isinstance(f.get("alt"), str) or not f["alt"].strip():
            err.append(f"{at}: alt(그림 내용 설명)가 필요함")
        return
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


def check_book(err):
    if tuple(BOOK["quiz"] or ()) != QUIZ_TOTAL:
        err.append("book.json quiz: 장마다 문제 수 [최소, 최대] (예: [10, 15])")
    if BOOK["size"] is not None and not (isinstance(BOOK["size"], list) and len(BOOK["size"]) == 2
                                         and all(isinstance(x, int) for x in BOOK["size"]) and BOOK["size"][0] <= BOOK["size"][1]):
        err.append("book.json size: 장마다 분량 [최소, 최대] 자 (예: [3000, 6000])")
    if not isinstance(BOOK["use"], list) or set(BOOK["use"]) - set(FEATURES):
        err.append(f"book.json use: 다음 중에서 고른 목록 {list(FEATURES)}")
    if "say" in USE and not BOOK["speak"]:
        err.append("book.json: use에 say(듣기)를 켰으면 speak에 읽어 줄 언어(예: ja-JP)를 적어야 함")
    if BOOK["speak"] and "say" not in USE:
        err.append("book.json: speak는 use에 say(듣기)를 켠 책에서만 씀")
    for i, p in enumerate(BOOK["parts"], 1):
        if not isinstance(p, dict) or not isinstance(p.get("title"), str) or not isinstance(p.get("chs"), list):
            err.append(f"book.json parts {i}: {{\"title\": \"부 이름\", \"chs\": [장 번호, ...]}} 형식")
        elif any(c not in TOC for c in p["chs"]):
            err.append(f"book.json parts {i}: 차례에 없는 장 번호 {[c for c in p['chs'] if c not in TOC]}")
    if PAGES:
        for n, (title, page, secs) in TOC.items():
            if not isinstance(page, int):
                err.append(f"toc.json {label(n)}: page(교재 쪽)가 없음. 쪽수가 없는 책이면 book.json에 \"pages\": false")


FINAL = False


def load(final=False):
    """final=True(최종본)면 빠진 장, 모자란 문제·목표를 오류로 본다. 작성 중(False)에는 주의로만."""
    global FINAL
    FINAL = final
    chapters, err, warn = {}, [], []
    check_book(err)
    for n in TOC:
        path = os.path.join(SRC, f"ch{n:02d}.json")
        if not os.path.exists(path):
            if final:
                err.append(f"{label(n)}: 장 파일이 없음(chapters/ch{n:02d}.json)")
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


def embed(f):
    """그림 파일(img)을 data: 주소로 바꿔 넣는다(페이지 한 파일로 열리게)."""
    if isinstance(f, dict) and f.get("type") == "img":
        path = os.path.join(HERE, f["src"])
        mime = IMG_TYPES[os.path.splitext(path)[1].lower()]
        f = dict(f, src=f"data:{mime};base64," + base64.b64encode(open(path, "rb").read()).decode())
    return f


def export(chapters):
    chs = {}
    for n, (title, page, secs) in TOC.items():
        start, end = page_range(n)
        c = {"n": n, "label": label(n), "title": title, "page": start, "end": end,
             "toc": [{"h": h, "page": pg if PAGES else None, "subs": [list(x) for x in subs], "think": [list(x) for x in crit]}
                     for h, pg, subs, crit in secs]}
        if n in chapters:
            ch = json.loads(json.dumps(chapters[n]))
            for s in ch.get("sections", []):
                if "figs" in s:
                    s["figs"] = [embed(f) for f in s["figs"]]
            for q in ch.get("quiz", []):
                if "fig" in q:
                    q["fig"] = embed(q["fig"])
            c.update(ch)
        chs[n] = c
    book = {k: BOOK.get(k) for k in ("title", "en", "slug", "source", "zero", "zero_en", "think", "unit", "unit_en", "pages", "parts", "speak")}
    book["use"] = sorted(USE)
    return {"chapters": chs, "goals": [{"h": h, "items": items} for h, items in GOALS], "book": book}


def main():
    final = "--final" in sys.argv
    chapters, err, warn = load(final)
    if "--check" in sys.argv or final:
        print("쓰는 기능: 4지선다·그래프·표 + " + (" · ".join(v for k, v in FEATURES.items() if k in USE) or "없음"))
        print("안 쓰는 기능: " + (" · ".join(v for k, v in FEATURES.items() if k not in USE) or "없음"))
        for n in TOC:
            if n in chapters:
                ch = chapters[n]
                figs = sum(len(s.get("figs", [])) for s in ch.get("sections", []) if isinstance(s, dict))
                pts = sum(len(s.get("points", [])) for s in ch.get("sections", []) if isinstance(s, dict))
                kinds = [q.get("t", "mc") for q in ch.get("quiz", []) if isinstance(q, dict)]
                mix = "·".join(f"{QUIZ_NAME[k]} {kinds.count(k)}" for k in ("mc", "ox", "num") if kinds.count(k))
                print(f"{label(n):>4} {TOC[n][0]}: 절 {len(ch.get('sections', []))} · 요점 {pts} · 용어 {len(ch.get('terms', []))}"
                      f" · 문제 {len(ch.get('quiz', []))}({mix}) · 그림 {figs} · 약 {size(ch)}자")
        missing = [label(n) for n in TOC if n not in chapters]
        if missing:
            print(f"아직 없는 {BOOK['unit']}:", ", ".join(missing))
        for w in warn:
            print("주의:", w)
        for e in err:
            print("오류:", e)
        print(f"{'최종본' if final else '작성 중'} 검사 · {len(chapters)}/{len(TOC)}{BOOK['unit']}, 오류 {len(err)} · 주의 {len(warn)}")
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
            '<a href="#">목차</a><a href="#terms">용어집</a>'
            + ('<a href="#wrong">오답</a>' if "wrong" in USE else '') + ('<a href="#exam">모의고사</a>' if "exam" in USE else '')
            + '</nav></header>\n'
            '<main id="app"><p class="loading">불러오는 중…</p></main>\n'
            f'<script type="application/json" id="data">{data}</script>\n'
            f'<script>{js}</script></body></html>\n')
    with open(OUT, "w", encoding="utf-8") as fp:
        fp.write(page)
    print(f"study.html: {len(chapters)}/{len(TOC)}{BOOK['unit']}, {len(page) // 1024}KB" + ("" if "pdf" in out else " (PDF 없음: 받기 버튼 없이)"))


if __name__ == "__main__":
    main()
