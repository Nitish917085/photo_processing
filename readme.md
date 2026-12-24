# Aragon.ai photo upload

Separate React/Vite frontend and Express/TypeScript API for the photo upload and review flow.

## Features

- Upload up to 10 JPEG, PNG, or HEIC photos; drag-and-drop and previews are supported.
- The API verifies file signatures, enforces a 120 MB limit, and stores metadata in Supabase PostgreSQL using `pg` and parameterized SQL.
- Multer writes incoming files to a configurable local disk directory. HEIC images are converted to JPEG previews.
- The API reads image dimensions and creates JPEG previews. For this demo, each group of five decodable photos is randomly assigned three accepted and two rejected outcomes; rejected photos receive one of three sample reasons. These outcomes are random and do not assess photo quality.
- The frontend polls while checks are running and groups results with rejection feedback.

## Requirements

- Node.js 20.9+
- A Supabase project with PostgreSQL enabled

## Configure Supabase

1. Copy `backend/.env.example` to `backend/.env`.
2. In Supabase, open **Project Settings → Database → Connection string** and use the direct URL (port `5432`) or transaction pooler URL (port `6543`) as `DATABASE_URL`. URL-encode special characters in the database password and set `DATABASE_SSL=true`. The direct host may require IPv6; use the transaction pooler if your network cannot reach it.
3. Configure the local photo directory with `UPLOAD_DIR` (defaults to `backend/.data/uploads` when started from `backend/`).

The backend connects to Supabase's hosted PostgreSQL using the same `pg` pool/raw-SQL pattern as the calorie service; it does not need a Supabase API key or the Supabase JS client for database access. It creates the image table/indexes idempotently at startup. Image bytes use Multer's local disk storage, not Supabase Storage or S3. For deployment, mount a persistent volume at `UPLOAD_DIR`; the volume must be shared by all API workers.

This interview demo does not include user authentication or per-user data isolation. Do not expose it publicly as-is; add authenticated user/session scoping to image listing, preview, upload, and delete endpoints before a multi-user deployment.

## Run locally

On macOS, double-click `run.command`. On its first run it creates and opens `backend/.env` so you can add your PostgreSQL connection string, then installs dependencies, starts both apps, and opens the frontend. The backend initializes the schema at startup. Keep the Terminal window open while using the app; close it to stop the services.

On Windows, run `.\run.ps1` from PowerShell. If script execution is restricted, use `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\run.ps1`. The launcher creates and opens `backend/.env` if needed, installs missing dependencies, starts both apps, and opens the frontend. Keep the PowerShell window open while using the app; press Ctrl+C to stop both services.

You can also start each app manually in separate terminals:

```sh
cd backend
cp .env.example .env
npm install
npm run dev
```

```sh
cd frontend
npm install
npm run dev
```

Set `DATABASE_URL` in `backend/.env` to the Supabase PostgreSQL connection URL before starting the API. The frontend defaults to `http://localhost:4000`; override it with `VITE_API_URL` in `frontend/.env` if needed. Set `FRONTEND_ORIGIN` in the backend to the frontend's origin.

## API

- `GET /api/health` — liveness check
- `GET /api/images` — list image metadata and statuses
- `POST /api/images` — multipart upload; append files as `images`; returns `202` while background checks run
- `GET /api/images/:id/preview` — serve an image preview
- `DELETE /api/images/:id` — remove the image and its metadata

Photos are checked locally for supported image metadata and preview conversion; no image-recognition model is used. A file that cannot be decoded is marked `FAILED` with a retry message.

The asynchronous queue is in-process and intended for one API instance. Add a durable shared job queue and object storage before running multiple API instances or scaling beyond this demo.
