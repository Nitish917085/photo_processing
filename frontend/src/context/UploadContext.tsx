import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ImageListResponse, Photo } from "../types";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
const MAX_FILE_BYTES = 120 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/heic"]);
const allowedExtensions = /\.(jpe?g|png|heic)$/i;

interface UploadContextValue {
  images: Photo[];
  pendingUploads: Array<{ id: string; name: string }>;
  isLoading: boolean;
  isUploading: boolean;
  error: string | null;
  uploadFiles: (files: FileList | File[]) => Promise<void>;
  deleteImage: (id: string) => Promise<void>;
  dismissError: () => void;
}

const UploadContext = createContext<UploadContextValue | null>(null);

async function responseError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null) as { error?: string } | null;
  return body?.error ?? "Something went wrong. Please try again.";
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const [images, setImages] = useState<Photo[]>([]);
  const [pendingUploads, setPendingUploads] = useState<Array<{ id: string; name: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dismissError = useCallback(() => setError(null), []);

  const loadImages = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/images`);
      if (!response.ok) throw new Error(await responseError(response));
      const result = await response.json() as ImageListResponse;
      setImages(result.images);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The photo service is unavailable.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void loadImages(); }, [loadImages]);
  useEffect(() => {
    if (!images.some((image) => image.status === "PROCESSING")) return;
    const timer = window.setInterval(() => void loadImages(), 1800);
    return () => window.clearInterval(timer);
  }, [images, loadImages]);

  const uploadFiles = useCallback(async (selected: FileList | File[]) => {
    const files = Array.from(selected);
    if (!files.length) return;
    if (images.length + files.length > 10) {
      setError("You can upload up to 10 photos. Remove a photo before adding more.");
      return;
    }
    const invalid = files.find((file) => !allowedExtensions.test(file.name)
      || (!allowedTypes.has(file.type) && file.type !== "")
      || file.size > MAX_FILE_BYTES
      || file.size === 0);
    if (invalid) {
      setError(invalid.size > MAX_FILE_BYTES
        ? `${invalid.name} is larger than 120 MB.`
        : `${invalid.name} isn't a supported JPG, PNG, or HEIC image.`);
      return;
    }
    setIsUploading(true);
    setError(null);
    setPendingUploads(files.map((file) => ({ id: crypto.randomUUID(), name: file.name })));
    const body = new FormData();
    files.forEach((file) => body.append("images", file));
    try {
      const response = await fetch(`${API_URL}/api/images`, { method: "POST", body });
      if (!response.ok) throw new Error(await responseError(response));
      const result = await response.json() as { images: Photo[] };
      setImages((current) => [...current, ...result.images]);
      setPendingUploads([]);
      await loadImages();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Upload failed. Please try again.");
    } finally {
      setPendingUploads([]);
      setIsUploading(false);
    }
  }, [images.length, loadImages]);

  const deleteImage = useCallback(async (id: string) => {
    try {
      const response = await fetch(`${API_URL}/api/images/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await responseError(response));
      setImages((current) => current.filter((image) => image.id !== id));
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't remove this image.");
    }
  }, []);

  const value = useMemo(() => ({
    images, pendingUploads, isLoading, isUploading, error, uploadFiles, deleteImage, dismissError,
  }), [images, pendingUploads, isLoading, isUploading, error, uploadFiles, deleteImage, dismissError]);

  return <UploadContext.Provider value={value}>{children}</UploadContext.Provider>;
}

export function useUpload(): UploadContextValue {
  const context = useContext(UploadContext);
  if (!context) throw new Error("useUpload must be used within an UploadProvider.");
  return context;
}
