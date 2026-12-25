# samwise

Tauri v2 데스크톱 앱. 모바일은 대상이 아니다. 지금은 첫 화면(워크스페이스 추가와 최근 목록)과 비어 있는 컴포넌트 페이지만 있다. 전의 편집기, 시나리오, 검수기는 지웠고 `backup/before-reset` 브랜치에 있다. 사용자가 말하지 않으면 거기서 되살리지 않는다.

## 스택

- 프론트엔드(`src/`): React, TypeScript, Vite
- 백엔드(`src-tauri/`): Rust, Tauri v2
- 스타일: Tailwind CSS v4
- UI 부품: shadcn/ui (`radix-nova` 모양, Radix, lucide 아이콘)
- 상태 관리: Zustand
- 테스트: Vitest, Rust 테스트
- 린트와 포맷: Biome (`biome.json`)
- 패키지 매니저: pnpm

앱 화면의 색, 글자, 간격, 움직임은 [디자인 기준](DESIGN.md)을 따른다. 값을 바꾸면 코드와 `DESIGN.md`를 함께 고친다.

## 명령

- `pnpm tauri dev`: 앱 실행 (개발 모드)
- `pnpm build`: 타입 검사와 프론트엔드 빌드
- `pnpm tauri build`: 배포용 앱 빌드
- `pnpm build:app-driver`: 실제 앱(WebKit)을 스크립트로 조작할 수 있는 개발용 빌드. `scripts/app-driver.mjs`의 `launchApp()`으로 켜서 화면을 읽고, 키를 누르고, 사진을 찍는다. `home`을 넘기면 사용자의 앱 데이터를 쓰지 않는다. `withKorean()`은 macOS의 한글 입력기로 치며, 그동안 앱이 맨 앞으로 오고 이 Mac의 입력기가 바뀐다. 화면이 잠겨 있으면 마우스와 한글 입력은 전달되지 않는다
- `pnpm test`: Vitest 실행. Rust 테스트는 `src-tauri/`에서 `cargo test`
- `pnpm check`: Biome 린트, 포맷, import 정렬 검사
- `pnpm check:fix`: 위 검사에서 자동 수정 가능한 항목 수정

## 파일 이름

- `src/`의 파일과 폴더 이름은 kebab-case로 쓴다. 컴포넌트 이름은 PascalCase를 유지한다. 예: `user-card.tsx`에서 `UserCard`를 내보낸다. `pnpm check`가 파일 이름을 검사한다.

## UI 부품

- `src/shared/ui/kit/`은 shadcn CLI가 만든 원본이다. 직접 고치지 않으며 린트에서 뺀다. 추가는 `pnpm dlx shadcn@latest add <이름>`, 가져오기는 `#kit/<이름>`으로 한다. 쓰지 않는 부품은 두지 않는다.
- 화면은 `src/shared/ui`의 감싼 부품을 먼저 쓴다. 한글 조합 중의 Enter와 Esc, 막힌 이유, 초점 되돌리기를 여기서 처리한다.
- 버튼을 막을 때는 `disabled` 대신 `disabledReason`에 이유를 준다.
- Radix는 문서에서 Esc를 먼저 받아 `defaultPrevented`로 만든다. Esc를 자기가 쓰는 입력칸은 `stopPropagation`으로 알린다.
- 메뉴와 창은 `body` 아래에 그려진다.
- 단축키는 `event.key`가 아니라 `event.code`로 본다. 한글 입력기가 켜져 있으면 `key`가 한글이다.
- 화면이 잠기면 애니메이션의 시계가 멈춘다. `scripts/app-driver.mjs`로 사진을 찍기 전에 `document.getAnimations()`를 끝낸다.

## Rust 구조

- `src-tauri/src/`는 기능별 모듈로 나눈다. 지금은 `workspace`(워크스페이스 열기와 만들기, 최근 목록) 하나다. `commands/`, `services/`처럼 종류별로 묶는 최상위 폴더는 만들지 않는다.
- 모듈은 `workspace.rs`와 `workspace/` 폴더로 구성하고 `mod.rs`는 쓰지 않는다. `workspace.rs`에는 밖에 공개할 것만 적고, 다른 기능은 공개된 것만 쓴다. 기능끼리 서로 순환해서 참조하지 않는다.
- `#[tauri::command]` 함수는 각 기능의 `commands.rs`에 두고 얇게 유지한다. 로직은 Tauri 없이 테스트할 수 있는 일반 함수로 둔다.
- 워크스페이스는 `workspace.samwise`가 있는 폴더다. 이 파일은 형식 버전, id, 이름만 담고 `workspace/manifest.rs`가 읽고 쓴다. 앱과의 연결은 `tauri.conf.json`의 `fileAssociations`가 갖는다. 두 번 눌러 여는 것은 묶은 앱에서만 된다.
- 전의 앱이 만든 워크스페이스에는 `components/`, `fonts/`, `projects/`가 있을 수 있다. 읽지도 지우지도 않는다.
- 명령 이름은 모듈로 구분되지 않으므로 앱 전체에서 겹치지 않게 짓는다. 예: `open`이 아니라 `open_workspace`.
- `lib.rs`는 앱 조립과 명령 등록만 맡는다.
- 화면으로 넘기는 오류는 `error.rs`의 공통 오류 타입 하나로 모은다. `thiserror`로 정의하고, 화면이 종류를 구분할 수 있게 코드와 메시지로 직렬화한다.

Pragmatic Rust Guidelines를 참고하되 아래는 이 프로젝트 규칙이 우선한다.

- crate는 하나로 유지한다. 독립적으로 쓸 수 있는 모듈이 커졌을 때만 별도 crate로 나눈다.
- 오류에 `anyhow` 계열을 쓰지 않는다.
- 메모리 할당기 교체와 `target-cpu` 지정은 하지 않는다.

## 테스트

- 이 프로젝트에서는 테스트를 추가하거나 범위를 넓힐 때 사용자 승인을 받지 않는다. 전역 지침의 "테스트 추가 — 사용자 사전 승인 필수"보다 이 규칙이 우선한다.
- 기능을 만들 때 필요한 테스트를 함께 작성하고, 무엇을 추가했는지 작업 결과에 적는다.

## 참고 문서

- [Tauri v2 문서 색인](docs/references/tauri-llms.txt) (원본: https://v2.tauri.app/llms.txt)
- [json-render 문서 색인](docs/references/json-render-llms.txt) (지금은 쓰지 않음. 필요한 항목만 추린 버전, 원본: https://json-render.dev/llms.txt)
- [Feature-Sliced Design 문서 색인](docs/references/fsd-llms.txt) (프론트엔드 `src/` 구조의 기준, 원본: https://feature-sliced.design/llms.txt)
- [Rust 문서 색인](docs/references/rust-llms.txt) (`src-tauri/` 작성 기준, 직접 만든 색인)

Tauri API·설정·권한(ACL)·플러그인을 다룰 때는 기억에 의존하지 말고 Tauri 색인에 링크된 공식 문서를 확인한다.
색인에는 본문이 없으므로 필요한 문서를 링크에서 가져와 읽는다. Tauri v1 문서나 예제는 쓰지 않는다.
