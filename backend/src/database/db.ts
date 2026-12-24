import { Pool } from "pg";
import { config } from "../config/index.js";

export interface ImageRow {
  id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  status: "PROCESSING" | "ACCEPTED" | "REJECTED" | "FAILED";
  reason_code: string | null;
  reason_title: string | null;
  reason: string | null;
  storage_key: string;
  preview_key: string | null;
  width: number | null;
  height: number | null;
  perceptual_hash: string | null;
  created_at: Date;
  updated_at: Date;
}

const schema = `
DO $$ BEGIN
  CREATE TYPE image_status AS ENUM ('PROCESSING', 'ACCEPTED', 'REJECTED', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS images (
  id UUID PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  status image_status NOT NULL DEFAULT 'PROCESSING',
  reason_code TEXT,
  reason_title TEXT,
  reason TEXT,
  storage_key TEXT NOT NULL UNIQUE,
  preview_key TEXT,
  width INTEGER,
  height INTEGER,
  perceptual_hash TEXT CHECK (perceptual_hash IS NULL OR length(perceptual_hash) = 16),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE images ADD COLUMN IF NOT EXISTS reason_title TEXT;

CREATE INDEX IF NOT EXISTS idx_images_status_created_at ON images(status, created_at);
CREATE INDEX IF NOT EXISTS idx_images_perceptual_hash ON images(perceptual_hash);
`;

export const pool = new Pool({
  connectionString: config.database.url,
  max: config.database.poolMax,
  // Match the managed-Postgres TLS setup used by the calorie service.
  ssl: config.database.ssl ? { rejectUnauthorized: false } : undefined,
});

pool.on("error", (error) => {
  console.error("[db] unexpected error on idle PostgreSQL client:", error);
});

export async function initDb(): Promise<void> {
  await pool.query(schema);
}

export async function closeDb(): Promise<void> {
  await pool.end();
}
