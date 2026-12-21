# workbench·showcase 저장소에 올리기

`~/github/workbench`(비공개 원본·빌드)와 `~/github/showcase`(공개, GitHub Pages)를 나란히 쓰는 경우의 마무리 절차다. 이 두 폴더가 없으면 이 문서는 건너뛰고 SKILL.md의 '저장소가 없을 때'를 따른다.

먼저 `workbench/AGENTS.md`, `workbench/README.md`, `release.py` 맨 위 설명을 읽는다. 첫 화면을 고치면 `showcase/AGENTS.md`도 읽는다. 이 문서와 다르면 저장소 쪽이 맞다(이 문서는 2026-12-21 기준).

**공개 범위**: 공부 페이지와 PDF는 누구나 열 수 있게 공개한다. 그래서 교재 문장을 옮기지 않는 규칙이 특히 중요하다. 사이트에 비밀번호 잠금은 없다(2026-12-21). 공개하면 안 되는 것은 showcase에 두지 않는다.

## 새 과목 추가
`<src>`는 workbench 안 폴더 이름, `<out>`은 showcase 안 폴더 이름, `<name>`은 release.py의 과목 이름이다. 셋을 같게 해도 된다.

1. **폴더**: skill의 `starter/`를 `workbench/<src>/`로 복사하고, 견본 장(`chapters/ch01.json`, `ch02.json`)을 지운다. book.json·toc.json을 이 교재로 채운다.
2. **publish.sh** (`workbench/<src>/publish.sh`):
   ```zsh
   #!/bin/zsh
   # 빌드한 study.html과 (있으면) 책 PDF를 showcase의 <out>/ 폴더로 복사한다(커밋·푸시는 따로).
   set -e
   here=${0:A:h}
   out=$here/../../showcase/<out>
   mkdir -p $out
   cp $here/study.html $out/index.html
   if [[ -f $here/<slug>.pdf ]]; then cp $here/<slug>.pdf $out/<공개 PDF 이름>.pdf; fi
   ```
   PDF를 컨펌받기 전에는 PDF가 없으니, 있을 때만 복사한다.
3. **.gitignore**(workbench): `<src>/study.html`, `<src>/book.html`, `<src>/*.pdf` — 다시 만들 수 있는 결과물이다.
4. **release.py**:
   - `SUBJECTS`에 `"<name>": dict(src="<src>", out="<out>", title="<제목>", short="<짧은 이름>", glyph="<한 글자>", color="#<색>", count=<장 수>, fit=<본문 최대 폭 px, 보통 820>)` — `fit`이 없으면 오프라인 파일을 만들 때 멈춘다
   - **처음에는 `pdf`를 넣지 않는다.** `pdf`가 없으면 `build_chapters`가 웹만 만들고, 점검도 PDF를 찾지 않는다. 사용자가 PDF를 컨펌하면 `pdf="<공개 PDF 이름>.pdf"`를 더하고 `--pdf`로 만든다
   - `def build_<name>(): build_chapters("<name>", "<slug>.pdf")` 와, `main()`의 과목 → 함수 표에 한 줄
   - `check()`에 다른 과목처럼 목차 개수 점검 한 블록(`class="chrow"` 개수 == 장 수)
5. **내 서재 줄**(showcase `index.html`): 심리학 줄(`<li class="course psy" id="tilePsy">`)을 본떠(PDF가 아직 없으면 PDF 받기 링크는 빼고, 생기면 그때 넣는다. 일본어 ver2 줄 `tileJapanese2`가 PDF 없는 예) `<li class="course <cls>" id="tile<Name>" data-key="<진도 localStorage 키>" data-total="<장 수>">`를 넣고 위의 `교재 N개`를 고친다. 0장(서막)이 있으면 `data-min="0"`. 표지 색 CSS(`.course.<cls>{--tint;--cover-ink}`, 다크 모드도)를 하나 더한다.
   `data-key`는 공부 페이지가 진도를 실제로 저장하는 localStorage 키와 같게 한다. starter의 web.js는 `book.json`의 `slug` 뒤에 `-done`을 붙인 키(`<slug>-done`)를 쓴다.
   `home.js`는 교재 줄의 `data-key`·`data-total`·`data-min`을 직접 읽으므로 고치지 않는다.
6. **README.md**(workbench) 표에 한 줄.

## 반영
```
cd ~/github/workbench
python3 -I release.py <name>                      # 웹 만들기(페이지 → 오프라인 파일 → PDF 날짜·첫 화면 스크립트 버전) + 점검
python3 -I release.py <name> --pdf                # 사용자가 최종 컨펌한 뒤에만: 책 PDF까지
python3 -I release.py <name> --push -m "메시지"     # 사용자가 원할 때만: 두 저장소 커밋·푸시
```
- **웹 먼저, PDF는 컨펌 뒤**(2026-12-21 사용자 결정): 고칠 점은 웹에 먼저 반영해 보여 주고, 사용자가 최종 컨펌하면 `--pdf`로 PDF를 다시 만든다. 새 과목은 `SUBJECTS`에 `pdf`를 넣기 전까지 웹만 나간다. `pdf`를 넣었는데 PDF 파일이 없으면 release.py가 멈추고 `--pdf`로 처음 한 번 만들라고 알려 준다.
- 시작 전에 두 저장소에서 `git fetch`(다른 PC나 다른 도구의 커밋이 있을 수 있다). release.py --push도 먼저 fetch한다.
- 원고가 그대로면 `--pdf`여도 PDF를 다시 만들지 않는다(`.release-state.json`). 강제로 하려면 `--pdf --force`.
- "넘치는 쪽"이 나오면 PDF가 멈춘다. 그 쪽의 긴 요점·표를 나누거나 줄인다.
- 확인용 로컬 서버: `cd ~/github/showcase && python3 -m http.server 8000 --bind 127.0.0.1` → `http://localhost:8000/<out>/`. 파일을 바로 열면(`file://`) 서비스 워커 같은 일부 기능이 돌지 않는다.
- 푸시는 공개 사이트에 바로 나간다. 사용자가 푸시하라고 할 때만 한다.
