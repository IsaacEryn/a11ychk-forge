# Forge `rovo:mcp` 외부 MCP 클라이언트 연결 조사 (2026년 12월 기준)

Atlassian 공식 문서(`developer.atlassian.com`, `support.atlassian.com`, `github.com/atlassian/atlassian-mcp-server`)를 직접 확인해 정리한 내부 조사 문서다. 공식 문서에 명시되지 않은 항목은 추측하지 않고 `not found`로 표기했다.

---

## 1. 엔드포인트 URL, 전송 방식(Transport), 인증(Auth)

### Forge 앱 `rovo:mcp` 전용 엔드포인트 (외부 MCP 클라이언트)
- **URL**: `https://mcp.atlassian.com/forge/<appId>`
  - `<appId>`는 `manifest.yml`의 `app.id`에서 `ari:cloud:ecosystem::app/` 뒤의 UUID 부분이다.
  - 이 저장소(`app/manifest.yml:204`) 기준 `app.id`가 `ari:cloud:ecosystem::app/d447d351-32fe-41bf-8da6-337e8ca97bbd`이므로 엔드포인트는 `https://mcp.atlassian.com/forge/d447d351-32fe-41bf-8da6-337e8ca97bbd`가 된다.
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ (Last updated Nov 24, 2026)
    > "Each installed app exposes its tools at the following endpoint: `https://mcp.atlassian.com/forge/<appId>` Where `<appId>` is the UUID portion of your Forge app ID from `app.id` in `manifest.yml` (the part after `ari:cloud:ecosystem::app/`)."
- **참고 — Atlassian 기본 내장 MCP 서버와의 구분**:
  - Atlassian 기본 제품(Jira, Confluence, Bitbucket 등) 도구용 서버는 별도 URL인 `https://mcp.atlassian.com/v2/mcp`(게이트웨이용 평탄화 목록은 `https://mcp.atlassian.com/v2/mcp?tools=all`)을 사용한다.
  - 출처: https://support.atlassian.com/atlassian-ai-gateway/docs/get-started-with-the-atlassian-remote-mcp-server/
    > "Other MCP-compatible clients / Use this server URL: `https://mcp.atlassian.com/v2/mcp`"
    > "In these circumstances, use the following override to expose all tools in a paginated flat tool list. `https://mcp.atlassian.com/v2/mcp?tools=all`"

### 전송 방식(Transport)
- **Streamable HTTP (`--transport http`)**: 공식 Forge `rovo:mcp` 튜토리얼의 외부 클라이언트 연결 예시는 HTTP 전송을 사용한다.
  - 출처: https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/ (Last updated Nov 23, 2026)
    > "`claude mcp add --transport http hello-world-mcp https://mcp.atlassian.com/forge/<appId>`"
- **SSE 지원 여부**:
  - Atlassian 기본 MCP 서버의 레거시 SSE 엔드포인트(`/v1/sse`)는 2026년 6월 30일 이후 지원 종료됐다.
  - 출처: https://raw.githubusercontent.com/atlassian/atlassian-mcp-server/main/README.md
    > "After 30 June 2026, the legacy Server-Sent Events endpoint (`https://mcp.atlassian.com/v1/sse`) will no longer be supported. Update any custom clients configured to use `/sse` so they point to `/mcp` — preferably `https://mcp.atlassian.com/v2/mcp`."
  - `https://mcp.atlassian.com/forge/<appId>`에서 SSE 전송을 별도로 지원하는지 여부: **not found**.

### 인증(Auth)
- **OAuth 2.1 브라우저 동의 흐름 (Forge `rovo:mcp` 기본 및 공식 문서화된 유일한 방식)**:
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
    > "When the client connects, it opens an OAuth 2.1 consent screen where the user selects the site to connect to (limited to sites where the app is installed and exposure is enabled), reviews the app's scopes and tools, and approves access."
- **API 토큰 인증 (Personal API token Basic auth / Service account Bearer key)**:
  - Atlassian 기본 MCP 서버(`https://mcp.atlassian.com/v2/mcp`)에서는 조직 관리자가 켠 경우 API 토큰 인증과 서비스 계정 OAuth 2.0 client credentials를 지원한다.
  - 출처: https://support.atlassian.com/atlassian-ai-gateway/docs/authentication-and-authorization/
    > "The Atlassian MCP server uses OAuth 2.1 as its primary authentication mechanism... In addition, if enabled by your organization admin, MCP supports authentication via API token for machine‑to‑machine and other non‑interactive scenarios"
  - Forge 앱 전용 엔드포인트(`https://mcp.atlassian.com/forge/<appId>`)에서 API 토큰 인증이 동작하는지 여부: **not found**.

### Rovo Studio 내부 연결 (외부 클라이언트가 아닌 Rovo 에이전트)
- 별도 엔드포인트나 OAuth 설정 없이 앱이 설치된 사이트의 Rovo Studio에서 바로 도구를 붙인다.
  - 출처: https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
    > "Access Rovo by selecting Ask Rovo on the top menu within the Atlassian app where you have installed your Forge app. In the Rovo side panel, select the agent selector and go to Create agent. Select skip to manual step to open the agent configuration. In the agent configuration, find the Tools section and select Add tools. Scroll down to the Connected apps section, select your app, then select the Log a message tool exposed by your MCP module, and select Add."

---

## 2. 사이트/조직 관리자가 켜야 하는 설정과 `admin.atlassian.com` 경로

### 2-1. 앱별 외부 MCP 노출 활성화 (필수, 기본값 꺼짐)
- 외부 MCP 클라이언트가 연결하려면 **사이트 또는 조직 관리자**가 설치된 사이트의 앱별로 도구를 켜야 한다.
- **경로**: `https://admin.atlassian.com/` → **Apps > Sites > [해당 사이트] > Connected apps** → 해당 Forge 앱 선택 → **View app details** → **Tools** (또는 **Tools selection** 탭) → 노출할 도구 활성화.
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
    > "External MCP exposure is disabled by default. Before a client can connect, a site or org admin must enable it from Apps > Sites > your site > Connected apps in Atlassian Administration: select your Forge app (the one that declares a `rovo:mcp` module), open its app details, and turn on the tools you want to expose. This is set per app installation (per site)."
  - 출처: https://support.atlassian.com/organization-administration/docs/configure-tools-for-an-external-mcp-server/
    > "From the sidebar menu, expand Apps. Expand Sites then select the site where the MCP server is located. Select Connected apps. From the list of connected apps, locate the MCP server. Under the Actions column, select View app details. Select the Tools selection tab."

### 2-2. Rovo 활성화 여부
- 공식 `rovo:mcp` 튜토리얼의 전제 조건에 Rovo 활성화가 명시돼 있다.
  - 출처: https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
    > "Before you begin / To expose tools to Rovo, you must have Rovo activated."
- **경로**: `https://admin.atlassian.com/` → **AI and Rovo > Access** (기본적으로 지원 플랜에서 활성화되며, 특정 앱을 차단할 때 이 화면을 사용).
  - 출처: https://support.atlassian.com/organization-administration/docs/activate-or-deactivate-rovo-on-your-site/
    > "Go to Atlassian Administration. Select your organization if you have more than one. Select AI and Rovo, then Access."

### 2-3. Atlassian MCP 서버 도메인 허용 목록 및 IP 허용 목록
- 조직 관리자는 `https://admin.atlassian.com/` → **Connectors > Atlassian MCP server**에서 OAuth 2.1 허용 도메인, API 토큰 사용 여부, 다중 사이트 접속 허용 여부를 제어한다.
  - 출처: https://support.atlassian.com/security-and-access-policies/docs/control-atlassian-mcp-server-settings/
    > "Go to Atlassian Administration. Select your organization if you have more than one. Select Connectors, then Atlassian MCP server."
- `localhost`, `127.0.0.1`(HTTP)과 주요 AI 클라이언트 도메인(`claude.ai`, `chatgpt.com`, `vscode.dev`, `cursor://cursor.mcp` 등)은 Atlassian 지원 도메인으로 **기본 허용**돼 있다.
  - 출처: https://support.atlassian.com/security-and-access-policies/docs/available-atlassian-mcp-server-domains/
    > "By default, we automatically allow Atlassian-supported domains to access apps in your organization. You can add the domains you trust or block Atlassian-supported domains."
    > "HTTP: `127.0.0.1`, `localhost`"
- 조직 IP 허용 목록이 설정된 경우 MCP 도구 호출에도 동일하게 적용된다.
  - 출처: https://support.atlassian.com/security-and-access-policies/docs/understand-atlassian-mcp-server/
    > "If your organization uses IP allowlisting, those policies also apply when users access Jira, Confluence, Compass, or Rovo through Atlassian MCP."

---

## 3. development / staging / production 지원 여부 및 Preview / EAP 상태

### Preview 상태 (EAP 아님, 별도 신청 플래그 없음)
- `rovo:mcp` 모듈과 제3자 AI 클라이언트 연결 기능 모두 **Forge Preview** 단계다.
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
    > "Rovo MCP is now in Preview, and therefore fully supported. However, it remains under active development and may be subject to shorter deprecation windows. Preview features are suitable for early adopters in production environments."
    > "You can connect Rovo MCP tools to third-party AI clients. This capability is available in Preview and is fully supported."
- Forge Preview 정책상 모든 Forge 사용자가 별도 EAP 참가 없이 쓸 수 있고 프로덕션 환경에도 배포·활성화할 수 있다.
  - 출처: https://developer.atlassian.com/platform/forge/whats-coming/ (Last updated Aug 28, 2026)
    > "Forge preview features are available to all users, and enjoy the same level of support as GA features. However, preview features are usually turned off by default (although they can be enabled on production environments); for instructions on enabling them, refer to their documentation."

### development / staging / production 설치에서의 동작
- **development 설치 동작 확인**: 공식 Hello World 튜토리얼은 `forge deploy`(기본 `development` 환경)와 `forge install`(개발 사이트) 직후 `https://mcp.atlassian.com/forge/<appId>`로 외부 AI 클라이언트를 연결한다.
  - 출처: https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
    > "Navigate to the app's top-level directory and deploy your app by running: `forge deploy` / Install your app by running: `forge install` ... Enter the URL for your development site."
    > "Construct your app's MCP endpoint URL: `https://mcp.atlassian.com/forge/<appId>`."
- **production 설치**: 위 Preview 정책에 따라 프로덕션 환경 사용이 공식 지원된다.
- **staging 설치 또는 동일 `appId`의 다중 환경(dev/staging/prod) 라우팅 방식**: 공식 문서에서 명시적 설명 **not found**.

### 필수 메타데이터 기한 (`app.rovo`)
- 2027년 1월 5일부터 `rovo:mcp`를 선언한 앱은 `app.rovo` 메타데이터가 없으면 배포가 차단된다.
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
    > "Starting January 5, 2027, apps that define a `rovo:mcp` module must also define `app.rovo` metadata so users and AI agents can identify and discover the app's capabilities. Update your manifest before this date to prevent future deployments from being blocked."

---

## 4. MCP 호출 시 호출자 권한(`asUser`) 실행 여부 — **중요한 알려진 제약**

- **원칙**: `rovo:mcp` 도구는 호출한 사용자의 권한으로 실행되도록 설계됐으며, 공식 튜토리얼도 `api.asUser().requestJira(...)`를 기본 패턴으로 안내한다.
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
    > "Once connected, the client can invoke any of the tools listed in your `rovo:mcp` module's `tools` property, subject to the invoking user's own permissions on that site."
  - 출처: https://developer.atlassian.com/platform/forge/read-jira-issues-with-a-rovo-mcp-tool/ (Last updated Nov 23, 2026)
    > "Using `asUser()` keeps the tool safe: it respects the invoking user's own Jira permissions, so the agent can't read anything the user couldn't read themselves."
- **제3자 MCP 클라이언트에서 `asUser()` 알려진 문제 (Known Issue)**:
  - 공식 Jira 리더 튜토리얼의 "Connect to a third-party AI client (Preview)" 절은 **사용자의 Atlassian 계정 Connected apps(`https://id.atlassian.com/manage-profile/apps`)에 해당 Forge 앱의 사용자 동의(app consent) 항목이 없으면 원격 MCP 호출 시 `asUser()`가 실패할 수 있다**고 명시적으로 경고한다.
  - 출처: https://developer.atlassian.com/platform/forge/read-jira-issues-with-a-rovo-mcp-tool/
    > "For reliable `asUser()` execution from a third-party client, the tool's user must have an app consent entry for this app in their Connected apps [`https://id.atlassian.com/manage-profile/apps`]. Without this consent entry, `asUser()` calls can fail when invoked remotely. This is a known issue we're working on. Until it's resolved, use `asApp()` if you can't guarantee the user has this consent entry."
- **우리 앱(`a11ychk-forge`)에 미치는 영향**:
  - `create-jira-issues-from-scan`(`app/src/lib/jira.js`), `check-confluence-page`(`app/src/lib/confluence.js`), `publish-confluence-report`(`app/src/lib/report.js`)는 모두 `api.asUser()`를 호출한다.
  - 따라서 심사위원이나 사용자가 Jira/Confluence에서 앱 화면을 한 번 열어 사용자 동의를 완료하기 전에 곧바로 외부 MCP 클라이언트에서 저 3개 도구를 호출하면 실패할 가능성이 높다. (반면 `start-accessibility-scan`, `get-accessibility-scan`은 `kvs`와 외부 `fetch`만 사용하므로 `asUser()`를 타지 않는다.)

---

## 5. 도구 목록 노출 확인 방법 (MCP Inspector / `tools/list` / 클라이언트 확인)

- **공식 Forge 튜토리얼의 확인 절차**:
  1. 외부 클라이언트(예: Claude Code)에 원격 서버 등록 및 OAuth 연결:
     - `claude mcp add --transport http <name> https://mcp.atlassian.com/forge/<appId>`
     - 세션에서 `/mcp` 실행 후 브라우저 OAuth 동의 완료
     - 클라이언트가 노출된 도구 목록을 표시하는지 확인 후 대화로 호출
  2. 실행 확인: **Developer Console → 앱 선택 → Logs**에서 Forge 로그 확인.
  - 출처: https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
    > "`claude mcp add --transport http hello-world-mcp https://mcp.atlassian.com/forge/<appId>` / Then run `/mcp` in a Claude Code session to connect and complete OAuth. ... Once connected, your client lists the Log a message tool exposed by your MCP module."
    > "Check the logs to confirm your tool ran. Go to the developer console, select your app, and navigate to Logs."
- **Rovo Studio에서의 확인**:
  - **Ask Rovo → Create agent → skip to manual step → Tools → Add tools → Connected apps → [앱 선택]**에서 노출된 도구 목록을 직접 확인할 수 있다.
  - 출처: https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
- **로컬 프록시(`mcp-remote`) 및 Atlassian 기본 MCP 서버 확인**:
  - 로컬 MCP 클라이언트는 `npx mcp-remote`를 통해 연결할 수 있으며, Atlassian 기본 MCP 서버(`/v2/mcp`)는 기본 동적 탐색(`discover`) 대신 `?tools=all`로 전체 평탄화 목록을 요청할 수 있다.
  - 출처: https://raw.githubusercontent.com/atlassian/atlassian-mcp-server/main/README.md
    > "The Atlassian MCP Server also supports any local MCP-compatible client that can run on `localhost` and connect to the server via the `mcp-remote` proxy."
  - 출처: https://support.atlassian.com/atlassian-ai-gateway/docs/troubleshoot-and-verify-your-setup/
    > "re-run the setup command (for example, `npx mcp-remote`) to trigger a new login"
- **공식 Atlassian 문서에 MCP Inspector(`npx @modelcontextprotocol/inspector`) 명령이나 직접 `tools/list` JSON-RPC 호출 예시**: **not found**.

---

## 6. 알려진 제한 사항 (속도 제한, 플랜, 지역 등)

### 모듈 및 플랫폼 제한
- **`rovo:mcp` 모듈 제한**:
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
    > "An app can have at most one `rovo:mcp` module."
    > "`name`: The name of your MCP server. Must not exceed 30 characters."
    > "`tools`: A list of action keys to expose as tools. Each referenced action must have a unique key under 64 characters, and there can be at most 50 actions."
- **`action` 모듈 페이로드 제한**:
  - 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
    > "The Rovo Agent action module can only handle data up to 5 MB due to a dependency size limit, which restricts the amount of data that can be processed or fetched."
- **Forge 함수 호출 속도 제한**:
  - 출처: https://developer.atlassian.com/platform/forge/limits-invocation/ (Last updated Sep 1, 2026)
    > "Per user: 1,200 per minute (Maximum number of invocations per user on a single installation)"
    > "Per install: 7,000 per minute and 300 per second (whichever is hit first) (Maximum number of invocations across all users on a single installation)"
- **`https://mcp.atlassian.com/forge/<appId>` 전용 MCP 속도 제한 수치**: 공식 Atlassian 문서에서 **not found**. (외부 블로그 등에 언급되는 시간당 500/1,000/10,000회 수치는 공식 Atlassian 문서 원문에서 확인하지 못함 → `not found`.)

### 플랜(Plans)
- Rovo는 Atlassian Cloud **Standard, Premium, Enterprise** 플랜에서 제공된다.
  - 출처: https://support.atlassian.com/organization-administration/docs/activate-or-deactivate-rovo-on-your-site/
    > "Atlassian Cloud: Standard, Premium, Enterprise / Atlassian Government Cloud: Not available"
    > "Rovo is available for apps on Standard, Premium, and Enterprise plans."
- Free 플랜 사이트에서 `rovo:mcp` 외부 클라이언트 노출이 허용되는지 여부: 공식 문서에서 **not found**.

### 지역, 데이터 레지던시, Government Cloud, Data Center
- **Atlassian Cloud 전용**: Atlassian MCP Server 및 Forge는 Atlassian Cloud 대상이며 Data Center는 지원하지 않는다.
- **Atlassian Government Cloud**:
  - Rovo 미지원 (`activate-or-deactivate-rovo-on-your-site`: `"Rovo is not available in Atlassian Government organizations."`).
  - Forge `arm64` 런타임 미지원 (`manifest-reference`: `"Note that arm64 architecture is not available on Atlassian Government Cloud."`).
- **지역 / 데이터 레지던시**:
  - `https://mcp.atlassian.com/forge/<appId>`의 리전별 엔드포인트 또는 데이터 레지던시 제한 문서: **not found**.
  - Rovo AI 일반 안내에는 일부 AI 제공자(예: OpenAI)가 비EU 지역에서 데이터를 처리할 수 있다는 문구가 있다.
    - 출처: https://support.atlassian.com/organization-administration/docs/activate-or-deactivate-rovo-on-your-site/
      > "However, certain AI providers like OpenAI may process data in non-EU regions."

### 데이터 접근 범위 (다중 Atlassian 앱)
- 출처: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
  > "App-based tools can access only the data in the workspace where the app is installed. For example, a Confluence page at yourtenant.atlassian.net that describes your team's CI/CD process is not automatically accessible to an app installed in Jira at yourtenant.atlassian.net. To enable your tools to access data from multiple Atlassian apps, configure your app to support multiple Atlassian apps. See App compatibility."

### Rovo 크레딧
- Atlassian MCP 서버의 Enriched Teamwork Graph 도구 호출은 Rovo 크레딧을 소비한다.
  - 출처: https://support.atlassian.com/atlassian-ai-gateway/docs/supported-tools/
    > "Enriched tools use Rovo credits. Enriched tools consume Rovo credits even if Rovo or AI is turned off for your site, because billing doesn’t depend on a Large Language Model (LLM) or AI being used."
- 커스텀 Forge `rovo:mcp` 액션을 `https://mcp.atlassian.com/forge/<appId>`로 직접 호출할 때 Rovo 크레딧이 차감되는지 여부: **not found**.

---

## 7. 이 저장소 `app/manifest.yml`의 `rovo:mcp` 스키마 검증

대상: `app/manifest.yml` (`56–167`, `190–204`행)

| 항목 | 공식 문서 스키마 / 제약 | `app/manifest.yml` 현재 값 | 판정 |
| --- | --- | --- | --- |
| `modules.rovo:mcp` 개수 | 앱당 최대 1개 (`rovo-mcp`) | 1개 (`a11ychk-mcp`) | **적합** |
| `rovo:mcp[].key` | 필수 string, `^[a-zA-Z0-9_-]+$` | `a11ychk-mcp` | **적합** |
| `rovo:mcp[].name` | 필수 string, 최대 30자 | `a11ychk accessibility` (21자) | **적합** |
| `rovo:mcp[].tools` | 필수 string[], 각 key < 64자, 최대 50개 | 5개 (`start-accessibility-scan` 24자, `get-accessibility-scan` 22자, `create-jira-issues-from-scan` 28자, `check-confluence-page` 21자, `publish-confluence-report` 25자), 모두 `modules.action`에 존재 | **적합** |
| `modules.action[]` | `key`, `name`, `function`/`endpoint`, `actionVerb`(`GET`/`CREATE`/`UPDATE`/`DELETE`/`TRIGGER`), `description`, `inputs` (`title`, `type`, `required`, `description`) (`rovo-action`) | 5개 액션 모두 필수 필드 구비 (`GET`/`CREATE`, `type: string`, `required: true/false`) | **적합** |
| `app.rovo.tag` | 필수 string, 최대 8자 (`manifest-reference/#rovo`, 2027-01-05 필수) | `a11ychk` (7자) | **적합** |
| `app.rovo.description` | 필수 string, 최대 100자 | `Scan web pages for WCAG 2.2 and KWCAG 2.2 accessibility violations and track fixes.` (83자) | **적합** |
| `app.rovo.keywords` | 필수 string[], 전체 키워드 합산 길이 최대 50자 | `accessibility`(13) + `wcag`(4) + `a11y`(4) + `kwcag`(5) + `scan`(4) = 30자 (구분자 포함해도 34자) | **적합** |
| 다중 앱 호환성 (`app.compatibility`) | Jira + Confluence 양쪽 데이터에 접근하는 앱은 `app.compatibility` 선언 안내 (`rovo-mcp` Data access / `app-compatibility`) | **미선언** (Jira 모듈 4개 + Confluence 모듈 3개 동시 선언) | **주의 필요** |

### 스키마 외 실동작 주의점 2건
1. **`app.compatibility` 미선언**: `rovo:mcp` 문서의 "Data access" 절은 Jira에만 설치된 앱의 도구는 Confluence 페이지에 자동 접근할 수 없으며 다중 앱 데이터 접근을 위해 `app.compatibility` 설정을 안내한다(`https://developer.atlassian.com/platform/forge/app-compatibility/`). 현재처럼 Jira와 Confluence에 각각 따로 설치된 경우 `https://mcp.atlassian.com/forge/<appId>` 호출 시 Jira 도구와 Confluence 도구가 한 연결에서 모두 동작하는지 실제 사이트 검증이 필요하다.
2. **`asUser()` 원격 호출 이슈**: `create-jira-issues-from-scan`, `check-confluence-page`, `publish-confluence-report`가 모두 `api.asUser()`를 사용한다. 공식 문서의 알려진 이슈에 따라 사용자가 먼저 Jira/Confluence에서 앱에 동의해 `https://id.atlassian.com/manage-profile/apps`에 동의 항목이 생겨 있어야 원격 MCP 호출이 안정적으로 동작한다.

---

## 8. 불명확하거나 충돌하는 항목 (Unclear / Conflicting)

1. **`/forge/<appId>`에서 Rovo 활성화가 필수인지 여부**:
   - `build-a-hello-world-rovo-mcp`와 `read-jira-issues-with-a-rovo-mcp-tool`은 상단 "Before you begin"에 `"To expose tools to Rovo, you must have Rovo activated."`라고 적지만, 하단 "Connect to a third-party AI client (Preview)" 절에는 Rovo 활성화 없이 `Apps > Sites > your site > Connected apps`에서 도구 노출만 켜면 된다고 적혀 있다. Rovo가 꺼져 있거나 Free 플랜인 사이트에서도 `/forge/<appId>` 외부 MCP 연결이 동작하는지는 공식 문서에 명확히 구분돼 있지 않다.
2. **개발/스테이징/프로덕션 환경 간 `/forge/<appId>` 라우팅**:
   - `https://mcp.atlassian.com/forge/<appId>` URL에는 환경(`development` / `staging` / `production`) 파라미터가 없다. 동일 `appId`가 한 사이트의 특정 환경에 설치된 경우나 여러 환경에 걸친 경우 어떤 설치 버전을 연결하는지는 공식 문서에서 **not found**다. (`rovo-mcp` 문서는 한 사이트의 여러 제품에 서로 다른 버전이 설치된 경우 `"the exposed tools reflect those from the latest app version"`이라고만 설명한다.)
3. **`Connectors > Atlassian MCP server` 조직 설정이 `/forge/<appId>`에도 적용되는지 여부**:
   - Atlassian 지원 문서의 `Connectors > Atlassian MCP server`(도메인 허용 목록, API 토큰 인증 토글, 다중 사이트 접근)는 `https://mcp.atlassian.com/v2/mcp` 기준으로 작성돼 있다. 이 설정들이 Forge 앱 엔드포인트(`https://mcp.atlassian.com/forge/<appId>`)에도 동일하게 적용되는지, 그리고 `/forge/<appId>`에서 API 토큰 인증을 쓸 수 있는지는 공식 문서에서 **not found**다.
4. **`/forge/<appId>`의 `tools/list` 응답 형태 (직접 노출 vs `discover_<tag>_...` 래핑)**:
   - `build-a-hello-world-rovo-mcp`는 연결 직후 `"Once connected, your client lists the Log a message tool exposed by your MCP module."`라고 설명하는 반면, `manifest-reference/#rovo`는 `"If the app exposes MCP tools, Atlassian may group them under a discovery tool. For the preceding example, the tool could be named discover_acme_..."`라고 적고 있다. `/forge/<appId>`가 도구를 직접 `tools/list`로 반환하는지, `discover_*`로 묶는지, `?tools=all`을 지원하는지는 실사이트 테스트가 필요하다.
5. **외부 MCP 도구 호출의 속도 제한 및 Rovo 크레딧 과금 여부**:
   - Forge 함수 호출 한도(`1,200/min per user`, `7,000/min & 300/sec per install`) 외에 `/forge/<appId>` 자체의 별도 MCP 시간당 호출 제한이나 Rovo 크레딧 차감 여부는 공식 문서에서 **not found**다.
6. **Codegeist 2026 공식 Devpost 규칙/FAQ 원문 접근**:
   - `codegeist.devpost.com` 및 `codegeist2026.devpost.com` 직접 HTTP 조회가 `403 Forbidden`을 반환해 공식 Devpost 규칙 페이지의 원문 인용은 확인하지 못했다(`not found`).
