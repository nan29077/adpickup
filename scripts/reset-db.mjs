// 로컬 JSON DB를 시드 상태로 초기화하는 스크립트
// 사용: npm run seed:reset
import { rmSync, existsSync } from "fs";
import { DB_PATH as dbPath } from "./lib/env-db.mjs";

if (process.env.NODE_ENV === "production") throw new Error("개발 DB만 초기화할 수 있습니다.");
if (existsSync(dbPath)) {
  rmSync(dbPath);
  console.log("✅ 환경별 db.json 삭제 완료. 다음 실행 시 시드가 자동 생성됩니다.");
} else {
  console.log("ℹ️  환경별 db.json 이 없습니다. 다음 실행 시 시드가 생성됩니다.");
}
