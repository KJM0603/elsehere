import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 로컬 프로토타입 AI 서버(ai/prototype_server). 꺼져 있으면 대화창에 실행 방법이 나온다.
const AI_SERVER = process.env.AI_SERVER_URL ?? 'http://127.0.0.1:8766';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': AI_SERVER },
  },
});
