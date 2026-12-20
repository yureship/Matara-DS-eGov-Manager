# Matara DS Social Services System — Serverless Deployment Guide (Google Sheet + Apps Script + GitHub + Cloudflare)

## 1. Google Sheet & Apps Script Setup
1. Open your existing Matara DS Social Services Google Sheet (with the 12 columns: අනු අංකය to පුණරුත්තාපන සැලසුම්).
2. Click **Extensions → Apps Script**.
3. Replace `Code.gs` with `/serverless/google-apps-script/Code.gs`.
4. Open **Project Settings → Script Properties** and add `API_SECRET` with a strong random token.
5. Click **Deploy → New deployment → Web app** (`Execute as: Me`, `Who has access: Anyone`) and copy the Web App URL.

## 2. GitHub + Cloudflare Pages Frontend Deployment
1. Push this project repository to GitHub.
2. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Select your GitHub repository and configure:
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Add your Cloudflare Pages domain (`*.pages.dev` or custom `.gov.lk` / domain) to Firebase Authentication Authorized Domains in your Firebase Console.

## 3. Cloudflare Worker Proxy (Optional Secret Isolation)
1. Deploy `/serverless/cloudflare-worker/worker.js` as a Cloudflare Worker.
2. Add encrypted Worker Secrets:
   - `APPS_SCRIPT_URL` = your Google Apps Script Web App URL
   - `APPS_SCRIPT_SECRET` = your `API_SECRET`
   - `ALLOWED_ORIGIN` = your Cloudflare Pages URL
3. Paste the Worker URL inside the app's **Google Sheets & Serverless** tab.
