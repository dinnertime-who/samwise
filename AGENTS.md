# samwise

실제 UI 컴포넌트를 편집하는 에디터와 노드 기반 워크플로 에디터를 갖춘 Tauri v2 데스크톱 앱. 모바일은 대상이 아니다.

## 스택

- 프론트엔드(`src/`): React, TypeScript, Vite
- 백엔드(`src-tauri/`): Rust, Tauri v2
- 노드 편집: React Flow (`@xyflow/react`)
- UI 스펙 렌더링과 AI UI 생성: json-render (`@json-render/core`, `@json-render/react`)
- 스타일: Tailwind CSS v4
- 상태 관리: Zustand (`@json-render/zustand`)
- 린트와 포맷: Biome (`biome.json`)
- 패키지 매니저: pnpm

## 명령

- `pnpm tauri dev`: 앱 실행 (개발 모드)
- `pnpm build`: 타입 검사와 프론트엔드 빌드
- `pnpm tauri build`: 배포용 앱 빌드
- `pnpm check`: Biome 린트, 포맷, import 정렬 검사
- `pnpm check:fix`: 위 검사에서 자동 수정 가능한 항목 수정

## 파일 이름

- `src/`의 파일과 폴더 이름은 kebab-case로 쓴다. 컴포넌트 이름은 PascalCase를 유지한다. 예: `user-card.tsx`에서 `UserCard`를 내보낸다. `pnpm check`가 파일 이름을 검사한다.

## 테스트

- 이 프로젝트에서는 테스트를 추가하거나 범위를 넓힐 때 사용자 승인을 받지 않는다. 전역 지침의 "테스트 추가 — 사용자 사전 승인 필수"보다 이 규칙이 우선한다.
- 기능을 만들 때 필요한 테스트를 함께 작성하고, 무엇을 추가했는지 작업 결과에 적는다.

## 설계 원칙

- 컴포넌트 편집 화면은 실제 DOM으로 렌더링한다. SVG는 인라인 SVG로 다룬다. 선택·리사이즈·가이드는 그 위의 오버레이로 그린다.
- SVG 편집 범위는 가져오기, 크기, 색, 선 두께 변경, 아이콘 교체다. 패스 점 편집과 도형 합치기/빼기는 범위 밖이다.
- 문서 모델과 undo 기록은 React에 의존하지 않는 순수 TypeScript로 둔다.
- UI 스펙은 json-render 형식이며 코드는 `src/ui-spec/`에 둔다. 모든 요소에 `children` 배열이 있어야 하고(없으면 `[]`) `catalog.validate()`를 통과한다.
- 드래그처럼 연속으로 발생하는 입력마다 Rust를 호출하지 않는다. Rust는 파일 저장, 워크플로 실행, 무거운 연산에 쓴다.
- macOS와 Linux는 WebKit, Windows는 Chromium 계열 웹뷰를 쓴다. 편집 성능은 브라우저가 아니라 실제 앱에서 확인한다.

## 참고 문서

- [Tauri v2 문서 색인](docs/references/tauri-llms.txt) (원본: https://v2.tauri.app/llms.txt)
- [json-render 문서 색인](docs/references/json-render-llms.txt) (필요한 항목만 추린 버전, 원본: https://json-render.dev/llms.txt)

Tauri API·설정·권한(ACL)·플러그인을 다룰 때는 기억에 의존하지 말고 Tauri 색인에 링크된 공식 문서를 확인한다.
두 색인 모두 본문이 없으므로 필요한 문서를 링크에서 가져와 읽는다. Tauri v1 문서나 예제는 쓰지 않는다.
