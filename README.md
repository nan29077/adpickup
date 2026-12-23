# 애드픽업 · AdPickup

애드픽업은 최고관리자가 등록한 블로그 글, Instagram 피드, 숏폼 제작 및 배포 일거리를 회원이 수행하는 서비스입니다. 운영센터에서 참여자를 선발하고 제출물을 검수합니다. 승인된 작업은 등록 당시의 단가로 회원 지갑에 반영합니다.

## 로컬 실행

Node.js 22 이상(권장 24)과 npm을 사용합니다.

Windows에서는 프로젝트 폴더의 **미리보기 시작.bat**을 두 번 클릭합니다. 첫 실행에는 필요한 패키지를 설치하고, 서버 준비가 끝나면 기본 브라우저에서 [애드픽업](http://127.0.0.1:3071/)을 엽니다. 다시 실행해도 같은 서버를 사용합니다. 미리보기를 마치면 **미리보기 종료.bat**을 두 번 클릭합니다. 다른 프로젝트와 브라우저 창은 닫지 않습니다.

터미널에서 직접 실행할 때는 다음 명령을 사용합니다.

```sh
npm ci
npm run dev
```

[홈](http://localhost:3071) · [로그인](http://localhost:3071/login) · [운영센터](http://localhost:3071/admin) · [일거리 등록](http://localhost:3071/admin/campaigns/new)

- 개발 서버는 이 컴퓨터의 3071번 포트에서 실행됩니다. Windows에서 실행 로그를 보려면 `start-dev.bat`을 사용하세요.
- 첫 실행 시 예시 계정과 캠페인을 생성합니다. `/login`의 테스트 버튼에서 프로 크리에이터(멘토), 일반 크리에이터(멘티), 대행사, 최고관리자를 선택할 수 있습니다. 대행사는 포인트를 충전해 광고를 등록합니다. 가상계좌와 상품권은 개발 전용 모의 결제입니다. 실제 입금과 상품권 번호 입력은 지원하지 않습니다.
- 계정별 활동은 로컬 DB에 남습니다. 예시 캠페인도 마감일과 정원을 따릅니다. `npm run seed:reset`은 개발 DB를 삭제하므로 서버를 정지하고 보존할 데이터를 따로 백업한 뒤 사용합니다.
- 일반회원의 프로 전환은 기본 990,000원입니다. 가입비·보상 단가와 추천 수당은 관리자 정책에 따릅니다. 운영 정책은 출시 전에 검토하세요.

## 공유 카드와 결제 확인

- 공개 페이지는 `src/lib/share-metadata.ts`에서 페이지별 제목과 주소를 지정하고 홈과 동일한 슬로건의 `public/og.png`를 공유합니다. 도메인 변경 시 두 공개 주소 환경 변수를 같은 HTTPS 주소로 설정한 뒤 재빌드하세요. 추천 코드는 가입 링크에만 포함됩니다.
- 일반회원은 `/payment/activate`에서 가입비를, 크리에이터는 `/creator/credit`에서 충전 금액과 결제 수단을 확인할 수 있습니다. AI 숏츠 충전이 닫혀 있어도 기존 내역과 충전 화면을 볼 수 있습니다.
- 가상계좌 입금 대기 중에는 **결제 취소**로 다시 시작하거나 **상품권 충전**을 눌러 기존 주문을 취소하고 새로 진행할 수 있습니다. 승인 완료 후 환불과 구분됩니다. 자세한 경로와 회원별 기능은 [서비스와 결제 안내](docs/서비스와-결제-안내.md)를 참고하세요.
- 개발용 결제는 테스트 계좌 발급 후 입금 확인, 상품권 모의 구매, 주문별 테스트 PIN 등록을 지원합니다. 테스트 승인은 개발 계정에 반영됩니다. 실제 송금이나 상품권 번호 입력은 하지 마세요.
- 실제 PG는 아직 연결되지 않았습니다. 운영 환경에서는 주문 승인과 계좌 발급 및 PIN 제출이 차단됩니다. 개발용 확인 버튼을 운영에 노출하지 마세요.

## 구성

| 항목 | 위치 |
| --- | --- |
| Next.js App Router, React, TypeScript, Tailwind | `src/app`, `src/components` |
| 홈 및 공개 안내 페이지 | `src/app/page.tsx`, `src/app/sellerclip.css`, `src/components/marketing` |
| 공개 캠페인 필터·공개 필드 | `src/lib/public-campaigns.ts` |
| 로그인과 권한 | `src/lib/actions/auth-actions.ts`, `src/lib/auth.ts`, `src/lib/membership.ts` |
| 저장 경로 공통 설정 | `src/lib/runtime-path.mjs` |
| 데이터 스키마·신규 DB | `src/lib/schema.ts`, `src/lib/seed.ts`, `src/lib/db/json-provider.ts` |
| 로고·콘텐츠·폰트 | `public/images/brand`, `public/images/clips`, `public/fonts` |
| 소개서 원본·생성 | `scripts/guides` · Playwright와 Chromium이 설치된 환경에서 `node scripts/guides/render.mjs` |

## 환경과 데이터

데이터 저장은 단일 서버의 JSON 파일 방식입니다. 같은 환경의 DB와 잠금, 비공개 파일과 백업은 같은 디렉터리를 사용합니다.

| 환경 | DB | Next.js 출력 |
| --- | --- | --- |
| 개발 | `sellerclip-data/development/db.json` | `.next-sellerclip` |
| 운영 | `sellerclip-data/production/db.json` | `.next-sellerclip-build` |

환경별 `private-uploads/`와 `backups/`는 Git에 포함하지 않습니다. 관리 CLI도 같은 규칙을 사용하므로 운영 작업을 할 때는 명령 실행 전 `NODE_ENV=production`을 설정합니다. Docker에서는 전용 볼륨을 `/app/sellerclip-data`에 마운트합니다. `supabase/`는 설계 참고용 SQL입니다.

## 검증

```sh
npm test
npm run typecheck
npm run lint
npm run audit:ledgers
npm run build
```

원장 점검은 DB가 생성된 뒤 실행하세요. 제작·배포 시나리오는 [테스트 안내](docs/TEST_SCENARIOS.md)에 있습니다.

## 운영 전 설정

- `.env.example`을 참고해 환경별 비밀값을 분리합니다. 운영용 `SESSION_SECRET`과 `DATA_ENCRYPTION_KEY`에 서로 다른 32자 이상의 무작위 값을 설정합니다. 메일 인증용 키도 별도 발급할 수 있습니다.
- 운영 주소를 `NEXT_PUBLIC_SITE_URL`과 `NEXT_PUBLIC_APP_URL`에 설정하고 빌드합니다. 개발 서버와 운영 서버는 기본 포트가 같아 한 번에 하나만 실행합니다.
- 운영 DB는 테스트 계정 없이 시작합니다. 최초 기동 시 `ADMIN_EMAIL`, `ADMIN_PASSWORD`로 관리자를 생성하거나 운영 환경에서 `npm run admin:create`를 사용합니다.
- 실제 가입·비밀번호 재설정에는 전용 Resend 키와 사이트 관리의 발신 주소가 필요합니다. 실결제 사업자 연동, 사업자 정보·약관, 백업 정책 및 외부 AI 모델·키를 별도로 준비합니다. 로컬 테스트 로그인은 운영에서 차단됩니다.
- FFmpeg 실행 파일은 `ffmpeg-static` 설치 과정에서 내려받습니다. 별도 경로를 쓸 때는 `FFMPEG_PATH`로 지정하세요.
