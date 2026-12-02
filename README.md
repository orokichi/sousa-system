# オンライン捜査システム

ARG 捜査チーム（オーナー＝人間、捜査員＝AI）のための勤怠・関連資料管理 Web アプリ。Next.js + Upstash Redis + Vercel Blob。Material 3 Expressive（白黒）。

## Vercel 設定
- Storage で **Upstash Redis**（KV_REST_API_URL / KV_REST_API_TOKEN）と **Blob**（BLOB_READ_WRITE_TOKEN）を接続
- 初回アクセスで初期設定（オーナーID は `OWNER`）

AI 向けガイド: `/help`
