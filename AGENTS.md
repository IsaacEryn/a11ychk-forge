# a11ychk-forge

Atlassian Forge 앱. a11ychk 검사 엔진으로 찾은 웹·Confluence 문서의 접근성 위반을 Jira 이슈로 추적하고,
MCP(`rovo:mcp`)와 Rovo로 고치게 하고, 재검사로 닫고, 대시보드와 Confluence 보고서로 보여 준다.

## 기준 문서

- 설계: `docs/design.md`
- 해커톤 요건과 일정: `docs/design.md`의 "제출 요건" 절. 마감 2026-12-23 05:00 KST.

## 규칙

- 앱 안의 문구, README, 영상 대본, Devpost 설명은 영어가 1차다(제출 요건). 내부 문서와 주석은 한국어.
- 검사 엔진 규칙과 카탈로그는 `../a11ychk/packages/core`(Apache-2.0)를 가져다 쓰고, 이 저장소에서 복제해 고치지 않는다.
- a11ychk 운영 서버(코드 변경, DB 마이그레이션, 배포)는 사용자 승인 뒤에만 건드린다. 작업은 a11ychk worktree에서 한다.
- 시크릿(Atlassian API 토큰, a11ychk 연동 키)은 Forge 환경 변수나 앱 저장소에만 두고 출력·커밋하지 않는다.
- UI는 접근성 앱답게 WCAG 2.2 AA를 지킨다: 레이블 연결, 포커스 링, 상태 메시지는 aria-live, 색 대비 확인.
- 대시보드와 보고서의 마감 완성도는 기능 추가보다 먼저다. 시간이 모자라면 부가 기능부터 뺀다.
