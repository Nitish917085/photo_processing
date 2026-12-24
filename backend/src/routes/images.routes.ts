import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { config } from "../config/index.js";
import { deleteImageById, getImagePreview, listImages, uploadImages } from "../controllers/images.controller.js";
import { MAX_IMAGES } from "../utils/image-limits.js";

export const imagesRouter = Router();
const stagingDir = path.resolve(config.uploadDir, ".staging");
const upload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => {
      void mkdir(stagingDir, { recursive: true })
        .then(() => callback(null, stagingDir))
        .catch((error: Error) => callback(error, ""));
    },
    filename: (_request, _file, callback) => callback(null, randomUUID()),
  }),
  limits: { fileSize: 120 * 1024 * 1024, files: MAX_IMAGES },
});

imagesRouter.get("/", listImages);
imagesRouter.post("/", upload.array("images", MAX_IMAGES), uploadImages);
imagesRouter.get("/:id/preview", getImagePreview);
imagesRouter.delete("/:id", deleteImageById);
