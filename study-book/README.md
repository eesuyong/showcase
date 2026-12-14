# study-book — 교재 정리 노트 만들기 skill

교재 차례(텍스트 목차 + 목차 페이지 미리보기 이미지)를 받아, 장마다 핵심 정리·그림·용어·퀴즈가 있는 **공부 웹페이지**와 **책 PDF**를 만드는 Claude Code skill이다. 여러 장은 작성자 여러 명(서브에이전트)에게 나눠 쓰게 하고, 서로 바꿔 검토한다.

## 설치
이 폴더를 통째로 `~/.claude/skills/study-book/`에 복사한다. 그다음 Claude Code에서 "이 교재로 책 만들어줘"처럼 말하고 목차를 주면 skill이 쓰인다.

필요한 것: Python 3, Chrome 또는 Chromium(못 찾으면 환경 변수 `CHROME`에 경로).

## 들어 있는 것
| 파일 | 내용 |
|---|---|
| `SKILL.md` | 받아야 할 입력, 준비 → 나눠 쓰기 → 교차 검토 → 마무리 → 공개 순서, 교훈 |
| `references/` | 원고 형식·쓰기 기준, 작성 지침 템플릿, 교차 검토 기준표, workbench·showcase 저장소에 올리기 |
| `scripts/compare.py` | 장들을 같은 잣대로 비교(분량, 예 수, 정답 분포, 금지 보기, 장끼리 용어 차이) |
| `starter/` | 빌드 도구(검사·웹·PDF)와 견본 교재 2장. `python3 -I build.py --check` → `build_book.py` → `build.py` |

한 파일로 읽고 싶으면 저장소 맨 위의 [`book.md`](../book.md)를 본다. 내용은 같다.
