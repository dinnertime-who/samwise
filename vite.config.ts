import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Rust 컴파일 오류가 Vite 출력에 지워지지 않게 한다.
  clearScreen: false,
  server: {
    // src-tauri/tauri.conf.json 의 devUrl 과 같은 포트여야 한다.
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
