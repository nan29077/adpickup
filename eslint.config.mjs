import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Next 16 부터 `next lint` 가 없어져 ESLint CLI(flat config)로 검사한다: `npm run lint`
const config = [
  ...nextVitals,
  ...nextTs,
  {
    // React Compiler 전용 규칙(eslint-plugin-react-hooks v6)은 이 프로젝트가 React Compiler 를 쓰지 않아 경고로만 둔다.
    // (서버 컴포넌트의 Date.now() 같은 오탐도 포함되어 있다)
    rules: {
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/static-components": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-*/**",
      ".work/**",
      ".local-archive/**",
      "sellerclip-data/**",
      "public/**",
      "next-env.d.ts",
    ],
  },
];

export default config;
