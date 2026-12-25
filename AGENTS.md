# samwise

실제 UI 컴포넌트를 편집하는 에디터와 노드 기반 워크플로 에디터를 갖춘 Tauri v2 데스크톱 앱. 모바일은 대상이 아니다.

## 스택

- 프론트엔드(`src/`): React, TypeScript, Vite
- 백엔드(`src-tauri/`): Rust, Tauri v2
- 노드 편집: React Flow (`@xyflow/react`)
- UI 스펙 렌더링과 AI UI 생성: json-render (`@json-render/core`, `@json-render/react`)
- 스타일: Tailwind CSS v4
- UI 부품: shadcn/ui (`radix-nova` 모양, Radix, lucide 아이콘)
- 상태 관리: Zustand (`@json-render/zustand`)
- 검수기(`inspector/`): Node 사이드카, Playwright (`playwright-core`)
- 테스트: Vitest, Rust 테스트
- 린트와 포맷: Biome (`biome.json`)
- 패키지 매니저: pnpm

## 설계 문서와 작업 목록

- 구현 기준은 [설계 문서](docs/designs/samwise-ui-ux-spec.md)다. 기능을 만들기 전에 관련된 절을 읽는다. 화면 구성은 [시안](docs/designs/mockups/)을 따른다.
- 앱 화면의 색, 글자, 간격, 움직임은 [디자인 기준](DESIGN.md)을 따른다. 값을 바꾸면 코드와 `DESIGN.md`를 함께 고친다.
- 전체 단계는 설계 문서의 "Next Steps", 할 일은 "구현 작업"(T1~T20), 함께 만들 테스트는 "자동 테스트"에 있다.
- 작업을 끝내고 확인까지 마치면 "구현 작업"의 해당 체크박스를 표시한다.

## 명령

- `pnpm tauri dev`: 앱 실행 (개발 모드)
- `pnpm build`: 타입 검사와 프론트엔드 빌드
- `pnpm tauri build`: 배포용 앱 빌드
- `pnpm build:inspector`: 검수기(`inspector/`)와 설계 페이지(`src/app/design-page/`)를 묶고 Node, playwright-core와 함께 `src-tauri/`에 둔다. 이 파일들이 없으면 Rust가 컴파일되지 않으므로 `cargo` 명령을 직접 쓰기 전에 한 번 실행한다
- `pnpm build:app-driver`: 실제 앱(WebKit)을 스크립트로 조작할 수 있는 개발용 빌드. `scripts/app-driver.mjs`의 `launchApp()`으로 켜서 화면을 읽고, 키를 누르고, 사진을 찍는다. `home`을 넘기면 사용자의 앱 데이터를 쓰지 않는다. 이렇게 켠 앱은 비밀번호를 메모리에만 두고, 환경 변수 `SAMWISE_KEYCHAIN`에 키체인 파일 경로를 주면 그 파일을 쓴다. 사용자의 키체인은 쓰지 않는다. `withKorean()`은 macOS의 한글 입력기로 치며, 그동안 앱이 맨 앞으로 오고 이 Mac의 입력기가 바뀐다. 화면이 잠겨 있으면 마우스와 한글 입력은 전달되지 않는다. Chromium은 `<home>/Library/Application Support/dev.dinnertime.samwise/browsers`에서 찾는다
- `pnpm test`: Vitest 실행. Rust 테스트는 `src-tauri/`에서 `cargo test`. 검수기를 부르는 테스트는 `resources/`의 묶음을 쓰므로 `inspector/`나 `src/shared/`를 고친 뒤에는 `pnpm build:inspector`를 먼저 실행한다
- `PLAYWRIGHT_BROWSERS_PATH=<Chromium을 받은 폴더> cargo test -- --ignored`: Rust부터 Chromium까지 이어서 도는 전체 검수. `pnpm test:browser`의 검수기 테스트도 같은 환경 변수를 쓴다
- `pnpm test:browser`: 실제 브라우저가 필요한 테스트(`inspector/test/*.browser.test.ts`). playwright-core가 요구하는 버전의 Chromium headless shell을 `PLAYWRIGHT_BROWSERS_PATH`(없으면 macOS는 `~/Library/Caches/ms-playwright`)에서 찾는다. 없으면 `pnpm exec playwright-core install chromium-headless-shell`로 받는다. `pnpm test`에는 들어가지 않는다
- `pnpm check`: Biome 린트, 포맷, import 정렬 검사
- `pnpm check:fix`: 위 검사에서 자동 수정 가능한 항목 수정

## 파일 이름

- `src/`의 파일과 폴더 이름은 kebab-case로 쓴다. 컴포넌트 이름은 PascalCase를 유지한다. 예: `user-card.tsx`에서 `UserCard`를 내보낸다. `pnpm check`가 파일 이름을 검사한다.

## UI 부품

- `src/shared/ui/kit/`은 shadcn CLI가 만든 원본이다. 직접 고치지 않으며 린트에서 뺀다. 추가는 `pnpm dlx shadcn@latest add <이름>`, 가져오기는 `#kit/<이름>`으로 한다. 쓰지 않는 부품은 두지 않는다.
- 화면은 `src/shared/ui`의 감싼 부품을 먼저 쓴다. 한글 조합 중의 Enter와 Esc, 막힌 이유, 초점 되돌리기를 여기서 처리한다.
- 버튼을 막을 때는 `disabled` 대신 `disabledReason`에 이유를 준다.
- Radix는 문서에서 Esc를 먼저 받아 `defaultPrevented`로 만든다. Esc를 자기가 쓰는 입력칸은 `stopPropagation`으로 알린다.
- 메뉴와 창은 `body` 아래에 그려진다. 화면 전체의 키나 누르기를 받는 코드는 `src/shared/lib/overlay.ts`로 그 안에서 온 것인지 확인한다.
- 화면이 잠기면 애니메이션의 시계가 멈춘다. `scripts/app-driver.mjs`로 사진을 찍기 전에 `document.getAnimations()`를 끝낸다.

## Rust 구조

- `src-tauri/src/`는 기능별 모듈로 나눈다: `workspace`(폴더 열기, 프로젝트, 지우기), `spec_files`(파일 읽기와 저장), `secrets`(비밀번호), `run_approval`(실행 전 확인), `inspector`(검수기 시작과 종료, 결과), `quit`(종료 요청을 저장이 끝날 때까지 미루기), `cleanup`(이 기기에서 지울 것의 기록). `commands/`, `services/`처럼 종류별로 묶는 최상위 폴더는 만들지 않는다.
- 모듈은 `spec_files.rs`와 `spec_files/` 폴더로 구성하고 `mod.rs`는 쓰지 않는다. `spec_files.rs`에는 밖에 공개할 것만 적고, 다른 기능은 공개된 것만 쓴다. 기능끼리 서로 순환해서 참조하지 않는다. `workspace`가 나머지를 부르고, `inspector`가 `spec_files`, `secrets`, `run_approval`, `cleanup`을 부른다. `secrets`는 `spec_files`와 `cleanup`을 부른다.
- `#[tauri::command]` 함수는 각 기능의 `commands.rs`에 두고 얇게 유지한다. 로직은 Tauri 없이 테스트할 수 있는 일반 함수로 둔다.
- 워크스페이스는 `workspace.samwise`가 있는 폴더다. 이 파일은 형식 버전, id, 이름만 담는다. 파일 이름은 `spec_files`의 `WORKSPACE_FILE`, 앱과의 연결은 `tauri.conf.json`의 `fileAssociations`가 갖는다. 두 번 눌러 여는 것은 묶은 앱에서만 된다.
- 명령 이름은 모듈로 구분되지 않으므로 앱 전체에서 겹치지 않게 짓는다. 예: `load`가 아니라 `load_spec`.
- `lib.rs`는 앱 조립과 명령 등록만 맡는다.
- 화면으로 넘기는 오류는 `error.rs`의 공통 오류 타입 하나로 모은다. `thiserror`로 정의하고, 화면이 종류를 구분할 수 있게 코드와 메시지로 직렬화한다.

Pragmatic Rust Guidelines를 참고하되 아래는 이 프로젝트 규칙이 우선한다.

- crate는 하나로 유지한다. 독립적으로 쓸 수 있는 모듈이 커졌을 때만 별도 crate로 나눈다.
- 오류에 `anyhow` 계열을 쓰지 않는다.
- 메모리 할당기 교체와 `target-cpu` 지정은 하지 않는다.

## 테스트

- 이 프로젝트에서는 테스트를 추가하거나 범위를 넓힐 때 사용자 승인을 받지 않는다. 전역 지침의 "테스트 추가 — 사용자 사전 승인 필수"보다 이 규칙이 우선한다.
- 기능을 만들 때 필요한 테스트를 함께 작성하고, 무엇을 추가했는지 작업 결과에 적는다.

## 검수기

- 검수 결과의 형식과 설계 페이지의 약속은 `src/shared/inspection/`이 갖는다. 검수기가 만들고 화면이 읽으므로, 화면이 `inspector/`를 가져오지 않게 `src/` 쪽에 둔다.
- `inspector/src/measure/page/`의 함수는 글이 그대로 브라우저로 간다. 바깥의 이름(import한 값, 모듈의 상수)을 쓰지 않는다.
- 비밀번호를 다루는 입력창의 값은 페이지 밖으로 내보내지 않는다. 입력창 안쪽을 CDP로 읽는 것도 하지 않는다.

## 설계 원칙

- 컴포넌트 편집은 pencil.dev의 쓰는 방법을 기준으로 삼는다. 검수하기 어렵다는 이유로 편집을 제한하지 않는다. 검수할 수 없는 것은 검수에서 뺀다. 남은 단계는 설계 문서의 T22~T26이다.
- 컴포넌트 편집 화면은 실제 DOM으로 렌더링한다. SVG는 인라인 SVG로 다룬다. 선택·리사이즈·가이드는 그 위의 오버레이로 그린다.
- 캔버스의 제스처는 `src/features/edit-spec/ui/canvas/gestures/`에 하나씩 두고, 자리를 계산하는 일은 `model/`의 순수 함수로 둔다. 화면과 설계의 좌표는 `canvas/space.ts`로만 바꾼다. 끌기 한 번은 되돌리기 한 단계다.
- 단축키는 `event.key`가 아니라 `event.code`로 본다. 한글 입력기가 켜져 있으면 `key`가 한글이다.
- `SpecFrame`을 감싼 요소의 React 이벤트 함수는 `once()`로 감싼다. 그림자 영역 안의 이벤트가 바깥에 두 번 온다.
- `src/shared/ui-spec`의 형식을 바꾸면 `CURRENT_FORMAT_VERSION`과 `src-tauri/src/spec_files.rs`의 `FORMAT_VERSION`을 함께 올리고 `format/migrations/`에 바꾸는 함수를 둔다.
- 문서 모델과 undo 기록은 React에 의존하지 않는 순수 TypeScript로 둔다.
- UI 스펙은 json-render 형식이며 코드는 `src/shared/ui-spec/`에 둔다. 모든 요소에 `children` 배열이 있어야 하고(없으면 `[]`) `catalog.validate()`를 통과한다.
- 드래그처럼 연속으로 발생하는 입력마다 Rust를 호출하지 않는다. Rust는 파일 저장, 워크플로 실행, 무거운 연산에 쓴다.
- macOS와 Linux는 WebKit, Windows는 Chromium 계열 웹뷰를 쓴다. 편집 성능은 브라우저가 아니라 실제 앱에서 확인한다.

## 참고 문서

- [Tauri v2 문서 색인](docs/references/tauri-llms.txt) (원본: https://v2.tauri.app/llms.txt)
- [json-render 문서 색인](docs/references/json-render-llms.txt) (필요한 항목만 추린 버전, 원본: https://json-render.dev/llms.txt)
- [Feature-Sliced Design 문서 색인](docs/references/fsd-llms.txt) (프론트엔드 `src/` 구조의 기준, 원본: https://feature-sliced.design/llms.txt)
- [Rust 문서 색인](docs/references/rust-llms.txt) (`src-tauri/` 작성 기준, 직접 만든 색인)

Tauri API·설정·권한(ACL)·플러그인을 다룰 때는 기억에 의존하지 말고 Tauri 색인에 링크된 공식 문서를 확인한다.
색인에는 본문이 없으므로 필요한 문서를 링크에서 가져와 읽는다. Tauri v1 문서나 예제는 쓰지 않는다.
