import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as wait } from "node:timers/promises";

// 미리보기 시작과 분리해 사용자가 외부 공유를 선택했을 때만 실행한다.
const local = "http://127.0.0.1:3071";
console.log("외부 미리보기는 링크를 아는 누구나 열 수 있습니다. 공유를 마치면 이 창에서 Ctrl+C를 누르세요.");
const tunnel = spawn("cloudflared.exe", ["tunnel", "--no-autoupdate", "--protocol", "http2", "--url", local], {
  stdio: ["ignore", "inherit", "pipe"],
});
let publicUrl;
let stopped = false;
function stop() {
  stopped = true;
  tunnel.kill();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
tunnel.on("error", error => {
  stopped = true;
  console.error(error.code === "ENOENT" ? "cloudflared를 설치한 뒤 다시 실행해 주세요." : error.message);
  process.exitCode = 1;
});
tunnel.on("close", () => {
  if (!stopped) {
    console.error("터널 연결이 끊겼습니다. 네트워크를 확인하고 ‘외부 터널 시작.bat’을 다시 실행해 주세요.");
    process.exitCode = 1;
  }
  stopped = true;
});

// 주소 발급 직후에는 DNS 등록 또는 Cloudflare 연결이 끝나지 않았을 수 있다.
async function monitor(url) {
  let ready = false;
  let missed = 0;
  let attempts = 0;
  while (!stopped) {
    await wait(5000, undefined, { ref: false });
    if (stopped) break;
    const localLogo = await fetch(local + "/images/brand/adpickup-logo.svg", {
      method: "HEAD", redirect: "error", signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (!localLogo?.ok) {
      if (++missed < 3) continue;
      console.log("로컬 미리보기가 응답하지 않아 터널을 종료합니다.");
      stop();
      break;
    }
    missed = 0;
    if (ready) continue;
    let status;
    try {
      const options = { redirect: "error", signal: AbortSignal.timeout(15000) };
      const response = await fetch(url, options);
      status = response.ok ? "공유 이미지 주소를 확인하고 있습니다." : `홈 응답 오류 (HTTP ${response.status})`;
      const html = await response.text();
      const image = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
      if (response.ok && image?.startsWith(url + "/og.png")) {
        const card = await fetch(image, { ...options, method: "HEAD" });
        if (card.ok && card.headers.get("content-type")?.startsWith("image/png")) {
          console.log(`\n외부 공유 준비 완료  ${url}/\n이 창을 닫으면 주소가 만료됩니다.\n`);
          ready = true;
          continue;
        }
      }
    } catch (error) {
      status = error.cause?.code === "ENOTFOUND" ? "새 주소가 아직 DNS에서 조회되지 않습니다." : "외부 사이트 연결을 확인하고 있습니다.";
    }
    if (++attempts % 6 === 0) console.log(status, "몇 분 걸릴 수 있으니 이 창을 유지해 주세요.");
    if (attempts === 60) console.log("오류가 계속되면 Ctrl+C를 누른 뒤 ‘외부 터널 시작.bat’을 다시 실행해 주세요.");
  }
}

createInterface({ input: tunnel.stderr }).on("line", line => {
  const url = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0];
  if (!publicUrl && url) {
    publicUrl = url;
    console.log("임시 주소를 발급받았습니다. 외부에서 홈과 공유 이미지를 읽을 수 있는지 확인 중입니다.");
    void monitor(url);
  } else if (line.includes(" ERR ") && !stopped) console.error(line);
});
