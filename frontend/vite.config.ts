import react from '@vitejs/plugin-react';
import { defineConfig, type ProxyOptions } from 'vite';

// 로컬 프로토타입 AI 서버(ai/prototype_server). 꺼져 있으면 대화창에 실행 방법이 나온다.
const AI_SERVER = process.env.AI_SERVER_URL ?? 'http://127.0.0.1:8766';

const aiProxy: Record<string, ProxyOptions> = {
  '/api': {
    target: AI_SERVER,
    // 공유 링크(터널)로 열면 브라우저가 터널 주소를 Origin으로 보내 AI 서버가 거절한다.
    // 요청은 이 프록시를 거쳐서만 AI 서버에 닿으므로 프록시에서 Origin을 지운다.
    configure: (proxy) => proxy.on('proxyReq', (request) => request.removeHeader('origin')),
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: aiProxy },
  // 팀원 공유: 빌드 결과를 vite preview로 띄우고 임시 터널로 연다. Cloudflare(trycloudflare.com)는
  // 7844 포트를 쓰는데 SSAFY 네트워크에서 막혀, 443 포트 SSH 터널인 Pinggy를 쓴다.
  preview: {
    proxy: aiProxy,
    allowedHosts: ['.trycloudflare.com', '.pinggy.net', '.pinggy-free.link', '.pinggy.link'],
  },
});
