# Deployment

The production layout is a static frontend on Vercel and the Express API on Render. MongoDB Atlas stores application data and uploaded order files using GridFS. This requires no separate file-storage account or credentials.

## Render API

Create a Render Web Service from this repository and select the Docker runtime. The root `Dockerfile` installs LibreOffice for page counting and starts the Express API.

Set these Environment Variables in Render:

- `NODE_ENV=production`
- `DB_URI` — MongoDB Atlas connection string
- `JWT_SECRET` — a new, long random secret
- `CORS_ORIGIN` — the Vercel site origin, such as `https://your-site.vercel.app`

Uploaded files share MongoDB Atlas storage with application data, so monitor the cluster's storage usage. Add `MONGODB_DNS_SERVERS=1.1.1.1,1.0.0.1` only if the Render service has the same Atlas SRV DNS resolution issue.

Render provides `PORT`; the server uses it automatically. After deployment, opening the API root URL should return `{"message":"API Jasa Print berjalan"}`.

## Vercel frontend

Import the same repository into Vercel. Set this build-time Environment Variable:

- `VITE_API_URL` — the full Render API origin, such as `https://your-api.onrender.com`

Set it for each deployment environment you use and redeploy after changing it. The API's `CORS_ORIGIN` must exactly match the deployed Vercel origin.

## Existing files

Existing order files stored on a developer's computer are not automatically copied to Atlas, so those old attachments will not be available on Render unless migrated separately. New uploads use GridFS in production and local disk in development.
