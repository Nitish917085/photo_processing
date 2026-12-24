import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
  database: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/aragon_photos",
    ssl: process.env.DATABASE_SSL === "true",
    poolMax: Number(process.env.DB_POOL_MAX ?? 5),
  },
  uploadDir: process.env.UPLOAD_DIR ?? ".data/uploads",
};
