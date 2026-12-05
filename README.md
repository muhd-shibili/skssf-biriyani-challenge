# ബിരിയാണി ചലഞ്ച് – React app (SKSSF Hajiroad)

Order form at `/` · Admin (Orders + Delivery) at `/admin` (or `/#admin`)

## Easiest: deploy the ready-built `dist/` folder
1. Open `dist/config.js`, paste your Apps Script `/exec` URL into `API_URL`, and put your volunteers' names in `COLLECTORS`.
2. Drag the **dist** folder onto app.netlify.com/drop (or your existing site's Deploys page).

## Or build from source (GitHub → Netlify auto-deploys)
Edit `public/config.js`, push to GitHub, connect the repo in Netlify. `netlify.toml` already sets `npm run build` / `dist`.
Local: `npm install && npm run dev`

## Backend
`Code.gs` is unchanged from the previous version (same Google Sheet, same Apps Script URL, no redeploy needed).
On hosts other than Netlify, open the admin at `yoursite/#admin`.
