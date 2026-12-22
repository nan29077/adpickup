import path from "node:path";

// 서버와 관리 CLI 모두 같은 환경의 전용 디렉터리만 사용한다.
const environment = process.env.NODE_ENV === "production" ? "production" : "development";
export const DATA_DIR = path.join(process.cwd(), "sellerclip-data", environment);
