// 전체 생성: node scripts/guides/render.mjs
// 개별 생성: node scripts/guides/render.mjs service 또는 creator
// 요구: playwright + chromium, sharp, public/fonts의 Pretendard
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

const guides = { creator: 'adpickup-guide-creator.pdf', service: 'adpickup-service.pdf' };
const selected = process.argv[2];
if (selected && !Object.hasOwn(guides, selected)) throw new Error('소개서 종류를 확인하세요 (service, creator).');

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  for (const name of selected ? [selected] : Object.keys(guides)) {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(here, name + '-guide.html')).href);
    // Chromium은 WebP를 PDF에 무손실 비트맵으로 삽입하므로 사진만 JPEG로 압축한다.
    for (const img of await page.locator('img[src$=".webp"]').elementHandles()) {
      const { src, width, height } = await img.evaluate(el => ({ src: el.src, width: el.width, height: el.height }));
      const jpeg = await sharp(fileURLToPath(src))
        .resize(width * 2, height * 2, { fit: 'outside', withoutEnlargement: true })
        .jpeg({ quality: 89 }).toBuffer();
      await img.evaluate((el, data) => { el.src = data; }, 'data:image/jpeg;base64,' + jpeg.toString('base64'));
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
      if (!document.fonts.check('16px Pretendard', '애드픽업')) throw new Error('Pretendard 로드 실패');
      await Promise.all([...document.images].map(img => img.decode()));
    });
    const outPath = path.join(root, 'public', guides[name]);
    await page.pdf({ path: outPath, format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true, outline: true });
    await page.close();
    console.log('wrote', path.relative(root, outPath));
  }
} finally {
  await browser.close();
}
