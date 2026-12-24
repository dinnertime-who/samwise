/* 로그인 설계와 같은 화면을 손으로 짠 것. 설계의 코드를 쓰지 않는다. */

export const PLAIN = `<head><style>
  body { margin: 0; font-family: Arial, sans-serif; color: #111111; font-size: 14px; line-height: 1.5 }
  main { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 24px }
  h1 { margin: 0; font-size: 24px; font-weight: 700 }
  input { box-sizing: border-box; width: 320px; height: 39px; margin: 0; padding: 8px 12px;
    border: 1px solid #d4d4d8; border-radius: 6px; background: transparent;
    font: inherit; color: inherit; appearance: none }
  input::placeholder { color: #a1a1aa; opacity: 1 }
  button { box-sizing: border-box; width: 320px; margin: 0; padding: 8px 16px; border: 0;
    border-radius: 18.5px; background: #2563eb; color: #ffffff; font: inherit; appearance: none }
</style></head><body><main>
  <h1>로그인</h1>
  <input aria-label="이메일" placeholder="name@example.com">
  <input aria-label="비밀번호" type="password">
  <button>로그인</button>
</main></body>`;

/** 같은 모양을 grid, rem, <label>, oklch()와 hsl()로 적은 색, 9999px 둥글기, 투명한 그림자로 만든 것 */
export const OTHER_WAY = `<head><style>
  :root { font-size: 16px }
  body { margin: 0; font-family: Arial, sans-serif; color: rgb(17 17 17); font-size: .875rem; line-height: 1.3125rem }
  .page { display: grid; justify-items: start; align-content: start; row-gap: .75rem; padding: 1.5rem }
  .title { font-size: 1.5rem; line-height: 1.5; font-weight: bold; letter-spacing: normal }
  .field { display: grid }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
  input { box-sizing: content-box; width: calc(20rem - 1.5rem - 2px); height: 1.3125rem; margin: 0;
    padding: .5rem .75rem; border: .0625rem solid hsl(240 4.878% 83.92%); border-radius: .375rem;
    background: rgb(0 0 0 / 0); font: inherit; color: inherit; appearance: none;
    box-shadow: 0 0 0 0 rgb(0 0 0 / 0), 0 4px 6px transparent }
  input::placeholder { color: hsl(240 5.03% 64.9%); opacity: 1 }
  .submit { display: flex; justify-content: center; align-items: center; width: 20rem;
    height: 2.3125rem; border-radius: 9999px; background: oklch(0.54613 0.215194 262.885);
    color: white; text-decoration: none; outline: 0 }
</style></head><body><div class="page">
  <div class="title">로그인</div>
  <div class="field"><label class="hidden" for="a">이메일</label><input id="a" placeholder="name@example.com"></div>
  <div class="field"><label class="hidden" for="b">비밀번호</label><input id="b" type="password"></div>
  <div class="submit" role="button" tabindex="0"><span>로그인</span></div>
</div></body>`;
