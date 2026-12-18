# Vercel Deployment

The frontend and Express API deploy together to Vercel. MongoDB Atlas stores application data and uploaded files through GridFS; no Render service or separate file-storage account is required.

## Vercel project

Import this repository into Vercel and deploy the `main` branch. The repository's `vercel.json` builds the Vite frontend and routes API paths to the Express function in `api/index.js`.

Set these server-side Environment Variables in Vercel for Production (and Preview if needed):

- `DB_URI` — MongoDB Atlas connection string
- `JWT_SECRET` — a long, newly generated random secret
- `MONGODB_DNS_SERVERS=1.1.1.1,1.0.0.1` — optional; use only if the function cannot resolve Atlas SRV DNS

Do not set `VITE_API_URL` for this same-origin deployment and do not use `VITE_` for secrets. Do not upload `.env` to GitHub. Set `DB_URI` and `JWT_SECRET` directly in Vercel's project settings.

## Vercel Hobby limitations

Vercel Functions accept request bodies up to 4.5 MB by default. This project caps combined uploaded files at 3 MB per request to leave room for multipart data, and accepts PDF or PNG/JPG images only. Convert Word, Excel, or PowerPoint documents to PDF before uploading. The Vercel deployment cannot run the LibreOffice renderer.

Uploaded files are stored in Atlas GridFS, not on Vercel's temporary filesystem. Monitor Atlas storage because file data shares the cluster's storage quota with application records.

Existing attachments stored only on a developer's computer are not automatically copied to Atlas and will not be available after deployment unless migrated separately.
