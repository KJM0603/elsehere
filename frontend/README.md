# frontend

PC 웹 3D 프로토타입입니다. [제품 기획안](../docs/A305_기획안/03_AI용_제품기획안.md)과 [요구사항 명세서](../docs/A305_기획안/04_AI용_요구사항명세서.md)의 W1 행동 루프를 브라우저에서 확인하기 위해 만들었습니다.

> 이 폴더의 기술 구성(Vite + React + TypeScript + React Three Fiber)은 **프로토타입용 가정**입니다. 프론트엔드 기술은 팀에서 확정하지 않았습니다.

## 실행

Node.js 24 이상이 필요합니다.

```sh
npm install
npm run dev
```

## 검사

```sh
npm run lint          # ESLint
npm test              # Vitest 단위 테스트
npm run format:check  # Prettier 검사 (npm run format 으로 적용)
npm run build         # 타입 검사와 프로덕션 빌드
```
