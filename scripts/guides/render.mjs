// 애드픽업 서비스 소개서(크리에이터) HTML → PDF 렌더러
//
// 실행: 저장소 루트에서  node scripts/guides/render.mjs
// 입력: scripts/guides/creator-guide.html
// 출력: public/adpickup-guide-creator.pdf (덮어씀)
// 요구: playwright + chromium, public/fonts의 Pretendard
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

const jobs = [
  ['creator-guide.html', 'public/adpickup-guide-creator.pdf'],
];

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  for (const [src, out] of jobs) {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(here, src)).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const outPath = path.join(root, out);
    await page.pdf({ path: outPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
    await page.close();
    console.log('wrote', path.relative(root, outPath));
  }
} finally {
  await browser.close();
}
