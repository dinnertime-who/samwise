/* 로그인 사이트의 화면. 설계의 코드를 쓰지 않는다. */

/** 일부러 고장 내는 방법 */
export interface SiteOptions {
  port?: number;
  password?: string;
  /** 로그인 버튼의 높이(px) */
  buttonHeight?: number;
  /** 로그인 버튼이 아무 일도 하지 않는다 */
  brokenButton?: boolean;
  /** `/login`을 열면 이 주소로 보낸다 */
  redirectLoginTo?: string;
  /** 이메일을 입력하면 이 주소로 옮긴다 */
  moveOnInputTo?: string;
  /** 로그인 버튼이 새 탭을 열거나 확인 창을 띄운다 */
  buttonOpens?: "tab" | "dialog";
  /** 응답을 늦춘다(ms) */
  delayMs?: number;
}

const STYLE = `
  body { margin: 0; font-family: sans-serif; font-size: 0.875rem; line-height: 1.5; color: #111111; }
  main { display: flex; flex-direction: column; align-items: flex-start; gap: 0.75rem; padding: 1.5rem; }
  h1 { margin: 0; font-size: 1.5rem; }
  p { margin: 0; }
  input { box-sizing: border-box; width: 20rem; margin: 0; padding: 0.5rem 0.75rem;
    border: 1px solid #d4d4d8; border-radius: 0.375rem; font: inherit; color: inherit; }
  input::placeholder { color: #a1a1aa; }
  button { margin: 0; padding: 0.5rem 1rem; border: 0; border-radius: 0.375rem;
    background: #2563eb; color: #ffffff; font: inherit; }
  .wide { width: 20rem; }
  .error { color: #b91c1c; }
  ul { display: flex; flex-direction: column; gap: 0.25rem; align-self: stretch;
    margin: 0; padding: 0; list-style: none; }
`;

const html = (body: string) =>
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>로그인 사이트</title>
<style>${STYLE}</style></head><body>${body}</body></html>`;

function onSubmit(options: SiteOptions): string {
  if (options.brokenButton) return "";
  if (options.buttonOpens === "tab") return `window.open("/login");`;
  if (options.buttonOpens === "dialog") return `confirm("계속할까요?");`;
  return `
    const response = await fetch("/api/login", { method: "POST",
      body: new URLSearchParams({ email: email.value, password: field().value }) });
    if (response.ok) location.href = "/dashboard";
    else error.hidden = false;`;
}

export function loginPage(options: SiteOptions): string {
  const height = options.buttonHeight
    ? ` style="height: ${options.buttonHeight}px"`
    : "";
  const move = options.moveOnInputTo
    ? `email.addEventListener("input", () => location.assign(${JSON.stringify(options.moveOnInputTo)}));`
    : "";
  return html(`<main>
  <h1>로그인</h1>
  <input id="email" aria-label="이메일" placeholder="name@example.com">
  <input id="password" aria-label="비밀번호" type="password">
  <button id="submit" type="button" class="wide"${height}>로그인</button>
  <p class="error" hidden>이메일 또는 비밀번호가 올바르지 않습니다</p>
  <button id="toggle" type="button" class="wide">비밀번호 보기</button>
</main>
<script>
  const email = document.querySelector("#email");
  const error = document.querySelector(".error");
  const field = () => document.querySelector("#password");
  // 종류를 바꾼 새 입력창으로 갈아 끼운다.
  document.querySelector("#toggle").addEventListener("click", () => {
    const next = field().cloneNode();
    next.type = next.type === "password" ? "text" : "password";
    next.value = field().value;
    field().replaceWith(next);
  });
  document.querySelector("#submit").addEventListener("click", async () => {${onSubmit(options)}
  });
  ${move}
</script>`);
}

const NAMES = ["홍길동", "김하늘", "이서준", "박지우"];

/** 이름과 목록의 길이는 열 때마다 다르다. */
export function dashboardPage(): string {
  const name = NAMES[Math.floor(Math.random() * NAMES.length)];
  const count = 2 + Math.floor(Math.random() * 4);
  const items = Array.from(
    { length: count },
    (_, index) => `<li>작업 ${index + 1}</li>`,
  );
  return html(`<main>
  <h1>대시보드</h1>
  <p class="user-name">${name}님</p>
  <ul>${items.join("")}</ul>
  <button type="button">새로고침</button>
</main>`);
}
