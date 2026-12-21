"""장 파일들을 같은 잣대로 비교한다. 작성자마다 다른 품질을 숫자로 드러내고, 교차 검토와 마무리 점검에 쓴다.

    python3 -I compare.py <책 폴더> [장 번호 ...] [--base <이전 판 책 폴더>]

<책 폴더>는 chapters/chNN.json이 있는 폴더(starter를 복사한 곳). 장 번호를 안 주면 있는 장 전부.
--base를 주면 이전 판 용어 중 이번 판 본문에 한 번도 안 나오는 말(빠졌을 수 있는 개념)을 알려 준다.

장마다 보여 주는 것
  절·요점 수, 요점 설명 평균 길이, 예 수, 그림 수, 용어 수, 문제 수와 종류(4지선다·O/X·계산), 그림이 붙은 문제 수
  긴 문제 수(45자 이상: 상황을 준 문제일 가능성이 높다는 짐작일 뿐), 4지선다 정답 번호 분포(1번~4번이 몇 개씩), O/X의 O·X 수
  금지 보기('모두 맞다', '둘 다 아니다' 같은 것), 같은 보기가 여러 문제에 되풀이되는지
장끼리 보여 주는 것
  여러 장의 용어 목록에 같은 용어가 있는 것(뜻을 다르게 적었는지 확인)
  띄어쓰기·'의'·가운뎃점만 다른 용어(예: '조세의 귀착'과 '조세귀착'): 한 이름으로 맞춘다
  전체 정답 번호 분포
"""
import json, os, re, sys
from collections import Counter, defaultdict

args = sys.argv[1:]
base = None
if "--base" in args:
    i = args.index("--base"); base = args[i + 1]; del args[i:i + 2]
if not args:
    sys.exit(__doc__)
root = args[0]
nums = [int(a) for a in args[1:]]
cdir = os.path.join(root, "chapters")
if not nums:
    nums = sorted(int(m.group(1)) for f in os.listdir(cdir) if (m := re.fullmatch(r"ch(\d+)\.json", f)))

BANNED = re.compile(r"모두\s*(맞|옳|틀|정답)|둘\s*다\s*(아니|맞|옳|틀)|정답\s*없|위의\s*(것\s*)?모두|해당\s*없|알\s*수\s*없다$")


def load(d, n):
    p = os.path.join(d, "chapters", f"ch{n:02d}.json")
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else None


def body(ch):
    parts = [ch.get("q", ""), ch.get("intro", "")]
    for s in ch.get("sections", []):
        parts += [s.get("h", ""), s.get("key", ""), s.get("ex", "")]
        parts += [p.get("t", "") + " " + p.get("b", "") + " " + p.get("ex", "") for p in s.get("points", [])]
        if s.get("think"):
            parts += [s["think"].get("t", ""), s["think"].get("b", "")]
    parts += [t.get("k", "") + " " + t.get("d", "") for t in ch.get("terms", [])]
    parts += ch.get("takeaways", [])
    return re.sub(r"\*\*", "", " ".join(parts))


def norm(term):
    t = re.sub(r"\(.*?\)|（.*?）", "", term)
    return re.sub(r"[\s·・\-]|의(?=\S)", "", t).lower()


all_ans = Counter()
term_at = defaultdict(list)       # 용어 → [(장, 뜻)]
opt_at = defaultdict(set)         # 보기 → {장}
for n in nums:
    ch = load(root, n)
    if ch is None:
        print(f"{n:2d}장: 아직 없음"); continue
    secs = ch.get("sections", [])
    pts = [p for s in secs for p in s.get("points", [])]
    blen = sum(len(p.get("b", "")) for p in pts) / max(1, len(pts))
    exs = sum(1 for p in pts if p.get("ex")) + sum(1 for s in secs if s.get("ex"))
    figs = sum(len(s.get("figs", [])) for s in secs)
    quiz = ch.get("quiz", [])
    long_q = sum(1 for q in quiz if len(q.get("q", "")) >= 45)
    mc = [q for q in quiz if q.get("t", "mc") == "mc"]
    ox = [q.get("a") for q in quiz if q.get("t") == "ox" and isinstance(q.get("a"), bool)]
    nnum = sum(1 for q in quiz if q.get("t") == "num")
    qfig = sum(1 for q in quiz if "fig" in q)
    ans = [q.get("a") for q in mc if isinstance(q.get("a"), int) and not isinstance(q.get("a"), bool)]
    all_ans.update(ans)
    spread = "/".join(str(ans.count(i)) for i in range(4))
    banned = [f"문제{i}" for i, q in enumerate(quiz, 1) if any(BANNED.search(o) for o in q.get("o", []))]
    for q in quiz:
        for o in q.get("o", []):
            opt_at[o.strip()].add(n)
    for t in ch.get("terms", []):
        term_at[t.get("k", "")].append((n, t.get("d", "")))
    line = (f"{n:2d}장 절{len(secs)} 요점{len(pts)} 설명평균{blen:.0f}자 예{exs} 그림{figs} 용어{len(ch.get('terms', []))}"
            f" 문제{len(quiz)}(4지선다 {len(mc)}·O/X {len(ox)}·계산 {nnum}·그림 {qfig}, 긴 문제 {long_q}) 정답분포(1/2/3/4번) {spread}"
            + (f" O/X {ox.count(True)}:{ox.count(False)}" if ox else ""))
    if ans and max(ans.count(i) for i in range(4)) > len(ans) / 2:
        line += "  ← 정답이 한 번호에 몰림"
    if len(ox) >= 4 and len(set(ox)) == 1:
        line += "  ← O/X 정답이 한쪽뿐"
    if banned:
        line += f"  ← 금지 보기: {', '.join(banned)}"
    print(line)
    if base:
        old = load(base, n)
        if old:
            text = body(ch)
            miss = [t["k"] for t in old.get("terms", []) if re.sub(r"\(.*?\)", "", t["k"]).strip() not in text]
            print(f"      이전 판 용어 중 본문에 안 나옴: {', '.join(miss) if miss else '없음'}")

print("\n== 장끼리")
dup = {k: v for k, v in term_at.items() if len({n for n, _ in v}) > 1}
if dup:
    print("여러 장에 나오는 용어(뜻이 서로 맞는지 확인):")
    for k, v in sorted(dup.items()):
        print(f"  {k}: " + " | ".join(f"{n}장 {d[:40]}" for n, d in v))
groups = defaultdict(set)
for k in term_at:
    groups[norm(k)].add(k)
near = [sorted(v) for v in groups.values() if len(v) > 1]
if near:
    print("이름이 조금 다른 같은 용어(하나로 맞추기):")
    for v in near:
        print("  " + " ↔ ".join(f"{k}({', '.join(str(n) + '장' for n, _ in term_at[k])})" for k in v))
rep = [(o, sorted(s)) for o, s in opt_at.items() if len(s) >= 3 and len(o) > 4]
if rep:
    print("세 장 이상에서 되풀이되는 보기(뻔한 오답일 수 있음):")
    for o, s in rep[:15]:
        print(f"  '{o[:30]}' — {', '.join(map(str, s))}장")
tot = sum(all_ans.values())
if tot:
    print("전체 정답 분포(1/2/3/4번): " + "/".join(str(all_ans[i]) for i in range(4)) + f" (문제 {tot}개)")
if not (dup or near or rep):
    print("장끼리 맞출 것 없음")
