import "dotenv/config";
import cors from "cors";
import express from "express";
import { config } from "./config/index.js";
import { closeDb, initDb } from "./database/db.js";
import { resumePendingImages } from "./services/image-queue.js";
import { imagesRouter } from "./routes/images.routes.js";

const app = express();
app.use(cors({ origin: config.frontendOrigin }));
app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
app.use("/api/images", imagesRouter);
app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  console.error("API request failed:", error);
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  const status = error instanceof Error && error.name === "MulterError" ? 400 : 500;
  response.status(status).json({ error: status === 400 ? message : "The server couldn't complete this request." });
});

async function start(): Promise<void> {
  await initDb();
  await resumePendingImages();
  const server = app.listen(config.port, () => {
    console.log(`Photo API listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    server.close();
    await closeDb();
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

void start().catch(async (error: unknown) => {
  console.error("[server] startup failed:", error);
  await closeDb().catch((closeError: unknown) => console.error("[db] shutdown failed:", closeError));
  process.exitCode = 1;
});
