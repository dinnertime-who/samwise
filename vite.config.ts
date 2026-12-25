import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 화면이 `TAURI_ENV_DEBUG`로 개발용 빌드를 알아본다.
  envPrefix: ["VITE_", "TAURI_ENV_"],
  // Rust 컴파일 오류가 Vite 출력에 지워지지 않게 한다.
  clearScreen: false,
  server: {
    // src-tauri/tauri.conf.json 의 devUrl 과 같은 포트여야 한다.
    port: 1520,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
