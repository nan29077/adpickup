# ===========================================================================
# SellerClip — Docker 이미지 (Next.js standalone 빌드)
# ---------------------------------------------------------------------------
# 빌드:  docker build -t sellerclip .
# 실행:  docker run -p 3071:3071 --env-file .env.production sellerclip
#
# 필수 환경변수 (.env.production 또는 ECS Task Definition):
#   SESSION_SECRET, DATA_ENCRYPTION_KEY, EMAIL_VERIFICATION_HASH_SECRET
#   RESEND_API_KEY, STORAGE_TYPE, DATABASE_TYPE
#   NEXT_PUBLIC_APP_URL
#   ADMIN_EMAIL, ADMIN_PASSWORD  (최초 실행 시 최고관리자 1명 생성 — 데모 계정은 만들지 않음)
#
# AI 숏츠 합성: ffmpeg-static(정적 ffmpeg) + assets/fonts(한글 자막 폰트)를 이미지에 포함한다.
# 작업 엔진은 서버 프로세스 안에서 돈다 → 컨테이너는 1개(단일 인스턴스)로 운영할 것.
#
# 주의: STORAGE_TYPE=local 시 /app/sellerclip-data 볼륨 마운트가 필요합니다.
#   docker run -v sellerclip-data:/app/sellerclip-data ...
#   db.json 과 private-uploads/ 는 컨테이너 재시작 사이에 유지돼야 합니다.
# ===========================================================================

# ── 1단계: 의존성 설치 ────────────────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# ── 2단계: 빌드 ───────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

# 빌드용 의존성 (devDependencies 포함)
COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# 표준 .next 경로 사용 → standalone 출력 경로가 예측 가능해짐
ENV SELLERCLIP_NEXT_DIST_DIR=.next
ENV NODE_ENV=production

# 빌드 타임 환경변수 (NEXT_PUBLIC_* 는 번들에 포함됨)
# 실제 값은 docker build --build-arg 또는 CI 시크릿으로 주입
ARG NEXT_PUBLIC_APP_URL=http://localhost:3071
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3071
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL

RUN npm run build

# ── 3단계: 런타임 이미지 (최소화) ─────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# 보안: 루트가 아닌 일반 사용자로 실행
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# standalone 빌드 복사
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
# AI 숏츠: 한글 자막 폰트 + 정적 ffmpeg 실행 파일 (standalone 출력에는 자동 포함되지 않음)
COPY --from=builder /app/assets ./assets
COPY --from=deps /app/node_modules/ffmpeg-static ./node_modules/ffmpeg-static
ENV FFMPEG_PATH=/app/node_modules/ffmpeg-static/ffmpeg
# 운영 관리 스크립트 (npm run admin:create · audit:ledgers · migrate:* 를 컨테이너 안에서 실행)
# 외부 패키지 없이 Node 내장 모듈만 사용한다
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/src/lib/runtime-path.mjs ./src/lib/runtime-path.mjs
COPY --from=builder /app/package.json ./package.json

# data/ 디렉토리 생성 (볼륨 마운트 포인트)
# STORAGE_TYPE=local 시 db.json, private-uploads/ 이 여기에 저장됨
RUN mkdir -p /app/sellerclip-data/production/private-uploads && \
    chown -R nextjs:nodejs /app/sellerclip-data

USER nextjs

EXPOSE 3071

ENV PORT=3071
ENV HOSTNAME="0.0.0.0"

# standalone 서버 진입점
CMD ["node", "server.js"]
