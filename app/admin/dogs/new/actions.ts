"use server";

import { parseBirthMonth } from "@/utils/dog-age";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { Database } from "@/types/database";
import { logAdminAuditEvent } from "@/utils/admin-audit";
import {
  closeAdminGate,
  requireShelterAccess,
} from "@/utils/admin-auth";
import { uploadBufferToBackblaze } from "@/utils/backblaze";
import { canonicalizeBreedLabel, isCanonicalDogBreed } from "@/utils/dog-breeds";
import { fetchRemoteAsset } from "@/utils/onedrive";
import { dedupePersonalityTags } from "@/utils/personality-tags";
import { saveDogCarePassportFromForm } from "@/utils/dog-care-passport-actions";
import { getShelterPortalTarget } from "@/utils/shelter-portal";
import { slugify } from "@/utils/slug";
import { createAdminClient } from "@/utils/supabase/admin";
import type { AdminGateState, CreateDogListingState } from "./form-state";

type DogInsert = Database["public"]["Tables"]["dogs"]["Insert"];
type DogPhotoInsert = Database["public"]["Tables"]["dog_photos"]["Insert"];
type DogTraitInsert = Database["public"]["Tables"]["dog_traits"]["Insert"];

const DOG_GENDERS = new Set<Database["public"]["Enums"]["dog_gender"]>([
  "female",
  "male",
  "unknown",
]);

const DOG_SIZES = new Set<Database["public"]["Enums"]["dog_size"]>([
  "small",
  "medium",
  "large",
  "extra_large",
]);

const DOG_ENERGY_LEVELS = new Set<Database["public"]["Enums"]["dog_energy_level"]>([
  "low",
  "medium",
  "high",
]);

const DOG_ADOPTION_STATUSES = new Set<Database["public"]["Enums"]["dog_adoption_status"]>([
  "draft",
  "available",
  "reserved",
  "adopted",
  "unavailable",
]);

const IMAGE_EXTENSIONS = new Set([".avif", ".gif", ".heic", ".heif", ".jpeg", ".jpg", ".png", ".webp"]);
const VIDEO_EXTENSIONS = new Set([".mov", ".mp4"]);
const VIDEO_MIME_TYPES = new Set(["video/mp4", "video/quicktime"]);
const DOG_PHOTOS_BUCKET = "dog-photos";
const DOG_MEDIA_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "video/mp4"];
const DOG_STORAGE_IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_DOG_PHOTO_WIDTH = 1800;
const MAX_DOG_PHOTO_HEIGHT = 2400;
const DOG_PHOTO_JPEG_QUALITY = 78;
const MAX_VIDEO_UPLOAD_BYTES = 50 * 1024 * 1024;
const DOG_MEDIA_BUCKET_FILE_SIZE_LIMIT_BYTES = 25 * 1024 * 1024;
const DOG_VIDEO_DURATION_SECONDS = 10;
const execFileAsync = promisify(execFile);

async function fileExists(filePath: string) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

type UploadedPhoto = {
  backblazeMirrorError?: string;
  publicUrl: string;
  storagePath: string;
};

type OptimizedPhoto = {
  body: Buffer;
  contentType: string;
  extension: string;
};

type UploadedVideo = {
  backblazeMirrorError?: string;
  publicUrl: string;
  storagePath: string;
};

type UploadedMediaItem = {
  id: string;
  isCover: boolean;
  posterUrl: string | null;
  publicUrl: string | null;
  sortOrder: number;
  storagePath: string | null;
  type: "photo" | "video";
};

type PendingPhotoMediaItem = {
  isCover: boolean;
  publicUrl: string;
  sortOrder: number;
  storagePath: string;
};

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function formatUploadSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function mediaFailureMessage(fileName: string, detail: string, wasRequestedPublic: boolean) {
  const visibilityCopy = wasRequestedPublic
    ? "The dog was saved as a draft so it is not public yet,"
    : "The dog was created,";

  return `${visibilityCopy} but ${fileName} could not be processed: ${detail}`;
}

function addDogRedirectMessage(
  path: string,
  message: string,
  options: { dogId?: string; publishState?: "draft" | "processing" | "published" } = {},
) {
  const url = new URL(path, "https://pawjai.local");
  if (message) url.searchParams.set("message", message);
  if (options.dogId) url.searchParams.set("newDogId", options.dogId);
  if (options.publishState) url.searchParams.set("newDogState", options.publishState);
  return `${url.pathname}${url.search}`;
}

async function redirectAfterShelterDogMutation(
  context: Awaited<ReturnType<typeof requireShelterAccess>>,
  returnTo: string,
  message: string,
  options: { dogId?: string; publishState?: "draft" | "processing" | "published" } = {},
): Promise<never | null> {
  const requested = returnTo.trim();

  if (!context.isGlobalAdmin) {
    const portalTarget = await getShelterPortalTarget(context);
    const fallback = portalTarget ? `${portalTarget}?view=dogs` : "/shelter";
    const allowedPortalReturn = portalTarget
      ? requested === portalTarget || requested.startsWith(`${portalTarget}?`)
      : requested === "/shelter" || requested.startsWith("/shelter?");

    redirect(addDogRedirectMessage(allowedPortalReturn ? requested : fallback, message, options));
  }

  if (requested.startsWith("/admin") || requested.startsWith("/admindraft")) {
    const canonicalReturnTo = requested.replace(/^\/admindraft/, "/admin");
    if (canonicalReturnTo === "/admin" || canonicalReturnTo.startsWith("/admin?")) {
      redirect(addDogRedirectMessage(canonicalReturnTo, message, options));
    }
  }

  return null;
}

function getOptionalString(formData: FormData, name: string) {
  const value = getString(formData, name);
  return value.length > 0 ? value : null;
}

function getStringValues(formData: FormData, name: string) {
  return formData
    .getAll(name)
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);
}

function getOptionalNumber(formData: FormData, name: string) {
  const value = getString(formData, name);
  if (!value) return null;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function getBoolean(formData: FormData, name: string) {
  return formData.get(name) === "on";
}

function getOptionalBooleanValue(formData: FormData, name: string) {
  const value = getString(formData, name);
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

function getEnumValue<T extends string>(formData: FormData, name: string, allowed: Set<T>, fallback?: T) {
  const value = getString(formData, name);
  if (allowed.has(value as T)) {
    return value as T;
  }

  return fallback ?? null;
}

function extensionFromContentType(contentType: string | null) {
  const type = contentType?.split(";")[0]?.trim().toLowerCase();

  switch (type) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/avif":
      return "avif";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    default:
      return "bin";
  }
}

function isHeicImage(contentType: string | null, extension: string | null) {
  const normalizedType = contentType?.split(";")[0]?.trim().toLowerCase();
  const normalizedExtension = extension?.replace(/^\./, "").toLowerCase();

  return (
    normalizedType === "image/heic" ||
    normalizedType === "image/heif" ||
    normalizedExtension === "heic" ||
    normalizedExtension === "heif"
  );
}

async function convertHeicToJpeg(body: Buffer) {
  try {
    const heicConvert = (await import("heic-convert")).default;
    const jpeg = await heicConvert({
      buffer: body as unknown as ArrayBufferLike,
      format: "JPEG",
      quality: DOG_PHOTO_JPEG_QUALITY / 100,
    });

    return Buffer.from(jpeg);
  } catch (heicConvertError) {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "pawjai-heic-"));
    const inputPath = path.join(tempDir, "input.heic");
    const outputPath = path.join(tempDir, "output.jpg");

    try {
      await fs.writeFile(inputPath, body);
      await execFileAsync("/usr/bin/sips", ["-s", "format", "jpeg", inputPath, "--out", outputPath]);
      return await fs.readFile(outputPath);
    } catch {
      throw new Error(
        `This HEIC photo could not be converted to JPG. Please try a different export of the same photo. ${
          heicConvertError instanceof Error ? heicConvertError.message : ""
        }`,
      );
    } finally {
      await fs.rm(tempDir, { force: true, recursive: true });
    }
  }
}

async function optimizeDogPhoto({
  body,
  contentType,
  extension,
}: {
  body: Buffer;
  contentType: string | null;
  extension: string | null;
}): Promise<OptimizedPhoto> {
  const isHeic = isHeicImage(contentType, extension);
  const sourceBody = isHeic ? await convertHeicToJpeg(body) : body;
  const sourceContentType = isHeic ? "image/jpeg" : contentType;
  const sourceExtension = isHeic ? "jpg" : extension;

  try {
    const { default: sharp } = await import("sharp");
    const optimizedBody = await sharp(sourceBody, { failOn: "none" })
      .rotate()
      .resize({
        fit: "inside",
        height: MAX_DOG_PHOTO_HEIGHT,
        width: MAX_DOG_PHOTO_WIDTH,
        withoutEnlargement: true,
      })
      .jpeg({
        mozjpeg: true,
        quality: DOG_PHOTO_JPEG_QUALITY,
      })
      .toBuffer();

    return {
      body: optimizedBody,
      contentType: "image/jpeg",
      extension: "jpg",
    };
  } catch {
    const fallbackContentType = sourceContentType?.split(";")[0]?.trim() || "application/octet-stream";

    if (!DOG_STORAGE_IMAGE_MIME_TYPES.has(fallbackContentType)) {
      throw new Error(
        "This image format could not be converted to JPG. Please upload a JPG, PNG, or WEBP image instead.",
      );
    }

    return {
      body: sourceBody,
      contentType: fallbackContentType,
      extension: sourceExtension?.replace(/^\./, "") || extensionFromContentType(sourceContentType),
    };
  }
}

function isHeicFile(file: File) {
  const normalizedType = file.type.split(";")[0]?.trim().toLowerCase();
  const normalizedName = file.name.toLowerCase();

  return (
    normalizedType === "image/heic" ||
    normalizedType === "image/heif" ||
    normalizedName.endsWith(".heic") ||
    normalizedName.endsWith(".heif")
  );
}

function normalizePhotoUrls(formData: FormData) {
  return formData
    .getAll("photo_url")
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);
}

function normalizeTraitPairs(formData: FormData) {
  const types = formData
    .getAll("trait_type")
    .map((value) => (typeof value === "string" ? value.trim() : ""));
  const values = formData
    .getAll("trait_value")
    .map((value) => (typeof value === "string" ? value.trim() : ""));

  const rows = [];

  for (let index = 0; index < Math.max(types.length, values.length); index += 1) {
    const traitType = types[index] ?? "";
    const traitValue = values[index] ?? "";

    if (!traitType && !traitValue) continue;

    rows.push({ traitType, traitValue });
  }

  return rows;
}

function normalizeStructuredTraits(formData: FormData) {
  const traits = [
    ["localized_name_th", getOptionalString(formData, "name_th")],
    ["protectiveness", getOptionalString(formData, "protectiveness")],
    ["affection_style", getOptionalString(formData, "affection_style")],
    ["training_preference_match", getOptionalString(formData, "training_preference_match")],
    ["people_friendliness", getOptionalString(formData, "people_friendliness")],
    ["dog_social_style", getOptionalString(formData, "dog_social_style")],
    ["intake_note", getOptionalString(formData, "intake_note")],
  ];

  const structuredTraits = traits
    .filter(([, traitValue]) => Boolean(traitValue))
    .map(([traitType, traitValue]) => ({
      traitType: traitType!,
      traitValue: traitValue!,
    }));

  const customPersonalityTags = getStringValues(formData, "custom_personality_tags")
    .flatMap((traitValue) => traitValue.split(/[\n,]+/))
    .map((traitValue) => traitValue.trim())
    .filter(Boolean);
  const personalityTraits = dedupePersonalityTags([
    ...getStringValues(formData, "personality_tag"),
    ...customPersonalityTags,
  ]).map((traitValue) => ({
      traitType: "personality",
      traitValue,
  }));

  const careTraits = getStringValues(formData, "care_tag")
    .filter((traitValue) => traitValue !== "No medical needs")
    .map((traitValue) => ({
      traitType: "medical_needs",
      traitValue,
    }));

  return [...structuredTraits, ...personalityTraits, ...careTraits];
}

function guessExtensionFromUrl(url: string) {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-zA-Z0-9]{2,5})$/);
    return match?.[1]?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

function guessExtensionFromFileName(fileName: string) {
  const extension = path.extname(fileName).replace(/^\./, "").toLowerCase();
  return extension || null;
}

function photoLetter(photoIndex: number) {
  let index = photoIndex;
  let label = "";

  do {
    label = String.fromCharCode(97 + (index % 26)) + label;
    index = Math.floor(index / 26) - 1;
  } while (index >= 0);

  return label;
}

function buildDogPhotoPath({
  dogName,
  dogNumber,
  extension,
  photoIndex,
}: {
  dogName: string;
  dogNumber: number;
  extension: string | null;
  photoIndex: number;
}) {
  const slug = buildDogMediaBaseName(dogName, dogNumber);
  const normalizedExtension = extension?.replace(/^\./, "") || "jpg";

  return `pawjaidogs/${crypto.randomUUID()}/${slug}-photo${photoLetter(photoIndex)}.${normalizedExtension}`;
}

function buildDogVideoPath({
  dogName,
  dogNumber,
  videoIndex,
}: {
  dogName: string;
  dogNumber: number;
  videoIndex: number;
}) {
  const slug = buildDogMediaBaseName(dogName, dogNumber);

  return `pawjaidogs/${crypto.randomUUID()}/${slug}-video${photoLetter(videoIndex)}.mp4`;
}

function buildDogMediaBaseName(dogName: string, dogNumber: number) {
  const fullNameSlug = slugify(dogName);
  if (fullNameSlug) return `${fullNameSlug}-dog${dogNumber}`;

  const romanizedAlias = dogName.match(/\(([^)]+)\)/)?.[1];
  const aliasSlug = romanizedAlias ? slugify(romanizedAlias) : "";
  if (aliasSlug) return `${aliasSlug}-dog${dogNumber}`;

  return `dog-${dogNumber}`;
}

async function getNextDogNumber(supabase: ReturnType<typeof createAdminClient>) {
  const { count, error } = await supabase
    .from("dogs")
    .select("id", { count: "exact", head: true });

  if (error) {
    return Date.now();
  }

  return (count ?? 0) + 1;
}

async function uploadPhotoFromSourceUrl({
  dogName,
  dogNumber,
  photoIndex,
  sourceUrl,
  supabase,
}: {
  dogName: string;
  dogNumber: number;
  photoIndex: number;
  sourceUrl: string;
  supabase: ReturnType<typeof createAdminClient>;
}) {
  const response = await fetchRemoteAsset(sourceUrl);
  const contentType = response.headers.get("content-type");

  if (!contentType?.startsWith("image/")) {
    throw new Error(
      `Photo ${photoIndex + 1} did not resolve to an image file. Received ${contentType ?? "unknown content type"}.`,
    );
  }

  const extension =
    guessExtensionFromUrl(sourceUrl) ?? extensionFromContentType(contentType);

  return uploadPhotoBuffer({
    body: Buffer.from(await response.arrayBuffer()),
    contentType,
    dogName,
    dogNumber,
    extension,
    photoIndex,
    supabase,
  });
}

async function uploadPhotoBuffer({
  body,
  contentType,
  dogName,
  dogNumber,
  extension,
  photoIndex,
  supabase,
}: {
  body: Buffer;
  contentType: string | null;
  dogName: string;
  dogNumber: number;
  extension: string | null;
  photoIndex: number;
  supabase: ReturnType<typeof createAdminClient>;
}): Promise<UploadedPhoto> {
  const optimizedPhoto = await optimizeDogPhoto({
    body,
    contentType,
    extension,
  });
  const desiredPath = buildDogPhotoPath({
    dogName,
    dogNumber,
    extension: optimizedPhoto.extension,
    photoIndex,
  });

  const { error: uploadError } = await supabase.storage.from(DOG_PHOTOS_BUCKET).upload(desiredPath, optimizedPhoto.body, {
    contentType: optimizedPhoto.contentType,
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Supabase photo upload failed: ${uploadError.message}`);
  }

  const uploaded = await uploadBufferToBackblaze({
    body: optimizedPhoto.body,
    contentType: optimizedPhoto.contentType,
    desiredPath,
  });

  return {
    publicUrl: uploaded.publicUrl,
    storagePath: desiredPath,
  };
}

async function optimizeDogVideo(body: Buffer) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "pawjai-video-"));
  const inputPath = path.join(tempDir, "input");
  const outputPath = path.join(tempDir, "output.mp4");

  try {
    const ffmpegModule = await import("ffmpeg-static");
    const ffmpegPath = ffmpegModule.default;

    if (!ffmpegPath || !(await fileExists(ffmpegPath))) {
      throw new Error("Video compression is unavailable on the server. The dog was saved as a draft; please try uploading the video again later.");
    }

    await fs.writeFile(inputPath, body);
    try {
      await execFileAsync(ffmpegPath, [
        "-y",
        "-i",
        inputPath,
        "-t",
        String(DOG_VIDEO_DURATION_SECONDS),
        "-an",
        "-vf",
        "scale='if(gt(iw,ih),720,-2)':'if(gt(iw,ih),-2,720)'",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "28",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        outputPath,
      ]);
    } catch (error) {
      throw error;
    }

    return fs.readFile(outputPath);
  } finally {
    await fs.rm(tempDir, { force: true, recursive: true });
  }
}

async function uploadVideoFile({
  dogName,
  dogNumber,
  file,
  supabase,
  videoIndex,
}: {
  dogName: string;
  dogNumber: number;
  file: File;
  supabase: ReturnType<typeof createAdminClient>;
  videoIndex: number;
}): Promise<UploadedVideo> {
  const body = Buffer.from(await file.arrayBuffer());
  const optimizedBody = await optimizeDogVideo(body);
  const desiredPath = buildDogVideoPath({ dogName, dogNumber, videoIndex });

  if (optimizedBody.length > DOG_MEDIA_BUCKET_FILE_SIZE_LIMIT_BYTES) {
    throw new Error(
      `The compressed video is still ${formatUploadSize(optimizedBody.length)}. Please trim it shorter or export a smaller clip.`,
    );
  }

  const { error: bucketError } = await supabase.storage.updateBucket(DOG_PHOTOS_BUCKET, {
    allowedMimeTypes: DOG_MEDIA_MIME_TYPES,
    fileSizeLimit: String(DOG_MEDIA_BUCKET_FILE_SIZE_LIMIT_BYTES),
    public: true,
  });

  if (bucketError) {
    throw new Error(`Supabase media bucket update failed: ${bucketError.message}`);
  }

  const { error: uploadError } = await supabase.storage.from(DOG_PHOTOS_BUCKET).upload(desiredPath, optimizedBody, {
    contentType: "video/mp4",
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Supabase video upload failed: ${uploadError.message}`);
  }

  const uploaded = await uploadBufferToBackblaze({
    body: optimizedBody,
    contentType: "video/mp4",
    desiredPath,
  });

  return {
    publicUrl: uploaded.publicUrl,
    storagePath: desiredPath,
  };
}

function normalizePhotoFiles(formData: FormData) {
  return formData
    .getAll("photo_files")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

function normalizeMediaFiles(formData: FormData) {
  return formData
    .getAll("media_files")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

function getOptionalVideoFile(formData: FormData) {
  const file = formData.get("video_file");
  return file instanceof File && file.size > 0 ? file : null;
}

function isVideoFile(file: File) {
  const normalizedType = file.type.split(";")[0]?.trim().toLowerCase();
  const extension = path.extname(file.name).toLowerCase();

  return VIDEO_MIME_TYPES.has(normalizedType) || VIDEO_EXTENSIONS.has(extension);
}

function getOrderedMediaKeys(formData: FormData, mediaFileCount: number) {
  const validKeys = new Set(Array.from({ length: mediaFileCount }, (_, index) => `file-${index}`));
  const requestedKeys = getStringValues(formData, "media_order").filter((key) => validKeys.has(key));
  const missingKeys = [...validKeys].filter((key) => !requestedKeys.includes(key));

  return [...requestedKeys, ...missingKeys];
}

async function readLocalPhotoFolder(folderInput: string) {
  if (!folderInput) return [];

  const repoRoot = process.cwd();
  const baseDir = path.join(repoRoot, "pawjaidogs");
  const requestedDir = path.resolve(baseDir, folderInput);
  const normalizedBaseDir = path.resolve(baseDir);

  if (requestedDir !== normalizedBaseDir && !requestedDir.startsWith(`${normalizedBaseDir}${path.sep}`)) {
    throw new Error("Local photo folder must be inside the pawjaidogs directory.");
  }

  const entries = await fs.readdir(requestedDir, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => path.join(requestedDir, entry.name))
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b), undefined, { numeric: true }));

  if (files.length === 0) {
    throw new Error("No image files were found in that folder.");
  }

  return Promise.all(
    files.map(async (filePath) => ({
      body: await fs.readFile(filePath),
      contentType: contentTypeFromExtension(path.extname(filePath)),
      extension: path.extname(filePath).replace(/^\./, ""),
    })),
  );
}

function contentTypeFromExtension(extension: string) {
  switch (extension.toLowerCase()) {
    case ".avif":
      return "image/avif";
    case ".gif":
      return "image/gif";
    case ".heic":
      return "image/heic";
    case ".heif":
      return "image/heif";
    case ".jpeg":
    case ".jpg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    default:
      return "application/octet-stream";
  }
}

export async function unlockAdminGateAction(
  _prevState: AdminGateState,
  _formData: FormData,
): Promise<AdminGateState> {
  return {
    message: "Sign in with your own PawJai admin email and password.",
    status: "error",
  };
}

export async function lockAdminGateAction() {
  await closeAdminGate();
}

export async function createDogListingAction(
  _prevState: CreateDogListingState,
  formData: FormData,
): Promise<CreateDogListingState> {
  const fieldErrors: Record<string, string> = {};
  const name = getString(formData, "name");
  const shelterId = getString(formData, "shelter_id");
  const breed = canonicalizeBreedLabel(getOptionalString(formData, "breed"));
  const returnTo = getString(formData, "returnTo");
  const accessRedirectPath = returnTo.startsWith("/admin") || returnTo.startsWith("/admindraft") || returnTo.startsWith("/shelter/")
    ? returnTo.replace(/^\/admindraft/, "/admin")
    : "/admin";
  let birthMonth: string | null = null;
  try { birthMonth = parseBirthMonth(getString(formData, "birth_month")); }
  catch (error) { fieldErrors.birth_month = (error as Error).message; }
  const weightKg = getOptionalNumber(formData, "weight_kg");
  const mediaFiles = normalizeMediaFiles(formData);
  // Large media travels directly to private storage, avoiding the host's request limit.
  if (formData.get("staged_media")) {
    const context = await requireShelterAccess(shelterId, accessRedirectPath);
    const storage = createAdminClient().storage.from("dog-upload-staging");
    try {
      const staged: unknown = JSON.parse(String(formData.get("staged_media")));
      if (!Array.isArray(staged) || staged.length > 30) throw new Error("Invalid upload list.");
      for (const item of staged) {
        const prefix = `${shelterId}/${context.userId}/`;
        if (!item || typeof item.path !== "string" || !item.path.startsWith(prefix) || !/^[a-f0-9-]+\.(jpg|jpeg|png|webp|heic|heif|mp4|mov)$/.test(item.path.slice(prefix.length)) || typeof item.name !== "string") throw new Error("Invalid upload reference.");
        const { data, error } = await storage.download(item.path);
        if (error || !data) throw new Error(`Could not read ${item.name}. Please upload it again.`);
        if (data.size > MAX_VIDEO_UPLOAD_BYTES) throw new Error(`${item.name} must be under 50MB.`);
        mediaFiles.push(new File([data], item.name, { type: data.type }));
        await storage.remove([item.path]);
      }
    } catch (error) {
      return { status: "error", message: error instanceof Error ? error.message : "Could not read uploaded media." };
    }
  }
  const photoUrls = normalizePhotoUrls(formData);
  const photoFiles = normalizePhotoFiles(formData);
  const videoFile = getOptionalVideoFile(formData);
  const orderedMediaKeys = getOrderedMediaKeys(formData, mediaFiles.length);
  const coverMediaKey = getString(formData, "cover_media_key") || orderedMediaKeys[0] || "";
  const localPhotoFolder = getString(formData, "local_photo_folder");
  const careTags = getStringValues(formData, "care_tag");
  const traitPairs = [
    ...normalizeStructuredTraits(formData),
    ...normalizeTraitPairs(formData),
  ];

  if (!name) {
    fieldErrors.name = "Dog name is required.";
  }
  if (!getString(formData, "name_th")) fieldErrors.name_th = "Please enter the dog's Thai name.";
  if (!["male", "female", "unknown"].includes(getString(formData, "gender"))) fieldErrors.gender = "Choose a gender, or Unknown if you are not sure.";

  if (!shelterId) {
    fieldErrors.shelter_id = "Choose a shelter for this listing.";
  }

  if (!breed || !isCanonicalDogBreed(breed)) {
    fieldErrors.breed = "Choose a breed from the shared PawJai breed list.";
  }


  if (Number.isNaN(weightKg) || (typeof weightKg === "number" && weightKg < 0)) {
    fieldErrors.weight_kg = "Weight must be a non-negative number.";
  }

  for (const [index, url] of photoUrls.entries()) {
    try {
      // Validate formatting while still allowing any public host.
      new URL(url);
    } catch {
      fieldErrors[`photo_url_${index}`] = `Photo ${index + 1} needs a valid URL.`;
    }
  }

  const uploadedVideoFiles = [
    ...mediaFiles.filter(isVideoFile),
    ...(videoFile ? [videoFile] : []),
  ];

  if (uploadedVideoFiles.length > 6) {
    fieldErrors.media_files = "Please upload 6 videos or fewer per dog for speed and storage cost.";
  }

  for (const [index, file] of mediaFiles.entries()) {
    if (isVideoFile(file)) {
      if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
        fieldErrors[`media_file_${index}`] = `${file.name} must be under 50MB before compression.`;
      }
      continue;
    }

    if (!isHeicFile(file) && !file.type.startsWith("image/")) {
      fieldErrors[`media_file_${index}`] = `${file.name} is not supported. Upload JPG, PNG, WEBP, HEIC, MP4, or MOV. Videos must be under 50MB.`;
    }
  }

  if (mediaFiles.length > 0 && coverMediaKey && !orderedMediaKeys.includes(coverMediaKey)) {
    fieldErrors.cover_media_key = "Choose a cover from the uploaded media list.";
  }

  for (const [index, file] of photoFiles.entries()) {
    if (!isHeicFile(file) && !file.type.startsWith("image/")) {
      fieldErrors[`photo_file_${index}`] = `${file.name} is not an image file.`;
    }
  }

  if (videoFile) {
    if (!isVideoFile(videoFile)) {
      fieldErrors.video_file = `${videoFile.name} is not supported. Upload an MP4 or MOV video under 50MB.`;
    } else if (videoFile.size > MAX_VIDEO_UPLOAD_BYTES) {
      fieldErrors.video_file = "Please use a video under 50MB. It will be trimmed and compressed after upload.";
    }
  }

  for (const [index, pair] of traitPairs.entries()) {
    if (!pair.traitType || !pair.traitValue) {
      fieldErrors[`trait_${index}`] = "Each trait needs both a label and a value.";
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      fieldErrors,
      message: "Please fix the listed fields and try again.",
      status: "error",
    };
  }

  const adminContext = await requireShelterAccess(shelterId, accessRedirectPath);
  const supabase = createAdminClient();

  const dogSocialStyle = getOptionalString(formData, "dog_social_style");
  const peopleFriendliness = getOptionalString(formData, "people_friendliness");
  const goodWithDogs =
    getOptionalBooleanValue(formData, "good_with_dogs_value") ??
    (dogSocialStyle === "Friendly and playful"
      ? true
      : dogSocialStyle === "Prefer to be solo"
        ? false
        : null);
  const goodWithCats = getOptionalBooleanValue(formData, "good_with_cats_value");
  const goodWithKids = getOptionalBooleanValue(formData, "good_with_kids_value");
  const humanFriendly =
    getOptionalBooleanValue(formData, "human_friendly_value") ??
    (peopleFriendliness === "Comfortable being petted by strangers"
      ? true
      : peopleFriendliness
        ? false
        : null);
  const visibleCareTags = careTags.filter((tag) => tag !== "No medical needs");
  const specialNeeds =
    getOptionalString(formData, "special_needs") ??
    (visibleCareTags.length > 0 ? visibleCareTags.join(", ") : null);
  const dogNumber = await getNextDogNumber(supabase);
  const requestedAdoptionStatus = getEnumValue(formData, "adoption_status", DOG_ADOPTION_STATUSES, "draft") ?? "draft";
  const initialAdoptionStatus = requestedAdoptionStatus === "available" ? "draft" : requestedAdoptionStatus;
  const wasRequestedPublic = requestedAdoptionStatus === "available";

  const dogPayload: DogInsert = {
    adoption_status: initialAdoptionStatus,
    birth_month: birthMonth,
    birth_month_estimated: formData.get("birth_month_estimated") === "true",
    animal_friendly: getBoolean(formData, "animal_friendly"),
    background: getOptionalString(formData, "background"),
    breed,
    dog_friendly: goodWithDogs,
    energy_level: getEnumValue(formData, "energy_level", DOG_ENERGY_LEVELS) ?? null,
    gender: getEnumValue(formData, "gender", DOG_GENDERS, "unknown") ?? "unknown",
    good_with_cats: goodWithCats,
    good_with_dogs: goodWithDogs,
    good_with_kids: goodWithKids,
    house_trained: getOptionalBooleanValue(formData, "house_trained_value") ?? getBoolean(formData, "house_trained"),
    human_friendly: humanFriendly,
    leash_trained: getBoolean(formData, "leash_trained"),
    name,
    shelter_id: shelterId,
    size: getEnumValue(formData, "size", DOG_SIZES) ?? null,
    special_needs: specialNeeds,
    sterilized: getBoolean(formData, "sterilized"),
    weight_kg: weightKg,
  };

  const { data: insertedDog, error: insertDogError } = await supabase
    .from("dogs")
    .insert(dogPayload)
    .select("id")
    .single();

  if (insertDogError || !insertDogError && !insertedDog) {
    return {
      message:
        insertDogError?.message ??
        "Something went wrong while creating the dog listing.",
      status: "error",
    };
  }

  await logAdminAuditEvent({
    action: "dog.create",
    context: adminContext,
    metadata: {
      name,
      initialStatus: initialAdoptionStatus,
      requestedStatus: requestedAdoptionStatus,
      submittedMatchingTags: traitPairs,
    },
    shelterId,
    targetId: insertedDog.id,
    targetTable: "dogs",
  });

  // Preserve submitted answers even when later media processing fails.
  if (traitPairs.length > 0) {
    const traitRows: DogTraitInsert[] = traitPairs.map((pair) => ({
      dog_id: insertedDog.id,
      trait_type: pair.traitType,
      trait_value: pair.traitValue,
    }));
    const { error: traitError } = await supabase.from("dog_traits").insert(traitRows);
    if (traitError) {
      return {
        dogId: insertedDog.id,
        publishState: "draft",
        message: mediaFailureMessage("the custom traits", `saving failed. ${traitError.message}`, wasRequestedPublic),
        status: "error",
      };
    }
  }

  let backblazeMirrorWarningCount = 0;
  const videoWarnings: string[] = [];
  const uploadWarning = getString(formData, "media_upload_warning");
  if (uploadWarning) videoWarnings.push(uploadWarning.slice(0, 500));
  let coverPhotoUrl: string | null = null;
  const mediaManifestItems: UploadedMediaItem[] = [];
  const pendingPhotoManifestItems: PendingPhotoMediaItem[] = [];
  let mediaSortOrder = 0;
  let photoIndex = 0;
  let videoIndex = 0;

  if (mediaFiles.length > 0 || photoUrls.length > 0 || photoFiles.length > 0 || localPhotoFolder) {
    const uploadedPhotos: UploadedPhoto[] = [];
    const backblazeMirrorWarnings: string[] = [];
    const photoRows: DogPhotoInsert[] = [];

    for (const key of orderedMediaKeys) {
      const fileIndex = Number(key.replace("file-", ""));
      const file = mediaFiles[fileIndex];
      if (!file) continue;

      if (isVideoFile(file)) {
        try {
          const uploadedVideo = await uploadVideoFile({
            dogName: name,
            dogNumber,
            file,
            supabase,
            videoIndex,
          });
          if (uploadedVideo.backblazeMirrorError) {
            backblazeMirrorWarnings.push(`${file.name}: ${uploadedVideo.backblazeMirrorError}`);
          }
          mediaManifestItems.push({
            id: `video-${videoIndex}`,
            isCover: key === coverMediaKey,
            posterUrl: null,
            publicUrl: uploadedVideo.publicUrl,
            sortOrder: mediaSortOrder,
            storagePath: uploadedVideo.storagePath,
            type: "video",
          });
          mediaSortOrder += 1;
          videoIndex += 1;
        } catch (error) {
          videoWarnings.push(`${file.name}: ${error instanceof Error ? error.message : "Video compression failed."}`);
        }

        continue;
      }

      try {
        const uploaded = await uploadPhotoBuffer({
          body: Buffer.from(await file.arrayBuffer()),
          contentType: file.type,
          dogName: name,
          dogNumber,
          extension: guessExtensionFromFileName(file.name) ?? extensionFromContentType(file.type),
          photoIndex,
          supabase,
        });
        if (uploaded.backblazeMirrorError) {
          backblazeMirrorWarnings.push(`${file.name}: ${uploaded.backblazeMirrorError}`);
        }
        uploadedPhotos.push(uploaded);
        photoRows.push({
          dog_id: insertedDog.id,
          is_cover: key === coverMediaKey,
          public_url: uploaded.publicUrl,
          sort_order: mediaSortOrder,
          storage_path: uploaded.storagePath,
        });
        pendingPhotoManifestItems.push({
          isCover: key === coverMediaKey,
          publicUrl: uploaded.publicUrl,
          sortOrder: mediaSortOrder,
          storagePath: uploaded.storagePath,
        });
        if (key === coverMediaKey) coverPhotoUrl = uploaded.publicUrl;
        mediaSortOrder += 1;
        photoIndex += 1;
      } catch (error) {
        return {
          dogId: insertedDog.id,
          publishState: "draft",
          message: mediaFailureMessage(
            file.name,
            `photo upload failed. ${error instanceof Error ? error.message : "Unknown upload error"}`,
            wasRequestedPublic,
          ),
          status: "error",
        };
      }
    }

    if (localPhotoFolder) {
      try {
        const localPhotos = await readLocalPhotoFolder(localPhotoFolder);

        for (const photo of localPhotos) {
          const uploaded = await uploadPhotoBuffer({
            body: photo.body,
            contentType: photo.contentType,
            dogName: name,
            dogNumber,
            extension: photo.extension,
            photoIndex,
            supabase,
          });
          if (uploaded.backblazeMirrorError) {
            backblazeMirrorWarnings.push(`photo ${photoIndex + 1}: ${uploaded.backblazeMirrorError}`);
          }
          uploadedPhotos.push(uploaded);
          photoRows.push({
            dog_id: insertedDog.id,
            is_cover: mediaManifestItems.length === 0 && pendingPhotoManifestItems.length === 0,
            public_url: uploaded.publicUrl,
            sort_order: mediaSortOrder,
            storage_path: uploaded.storagePath,
          });
          pendingPhotoManifestItems.push({
            isCover: mediaManifestItems.length === 0 && pendingPhotoManifestItems.length === 0,
            publicUrl: uploaded.publicUrl,
            sortOrder: mediaSortOrder,
            storagePath: uploaded.storagePath,
          });
          if (!coverPhotoUrl) coverPhotoUrl = uploaded.publicUrl;
          mediaSortOrder += 1;
          photoIndex += 1;
        }
      } catch (error) {
        return {
          dogId: insertedDog.id,
          publishState: "draft",
          message: mediaFailureMessage(
            "the local photo folder",
            error instanceof Error ? error.message : "Unknown folder import error",
            wasRequestedPublic,
          ),
          status: "error",
        };
      }
    }

    for (const file of photoFiles) {
      try {
        const uploaded = await uploadPhotoBuffer({
          body: Buffer.from(await file.arrayBuffer()),
          contentType: file.type,
          dogName: name,
          dogNumber,
          extension: guessExtensionFromFileName(file.name) ?? extensionFromContentType(file.type),
          photoIndex,
          supabase,
        });
        if (uploaded.backblazeMirrorError) {
          backblazeMirrorWarnings.push(`${file.name}: ${uploaded.backblazeMirrorError}`);
        }
        uploadedPhotos.push(uploaded);
        photoRows.push({
          dog_id: insertedDog.id,
          is_cover: mediaManifestItems.length === 0 && pendingPhotoManifestItems.length === 0,
          public_url: uploaded.publicUrl,
          sort_order: mediaSortOrder,
          storage_path: uploaded.storagePath,
        });
        pendingPhotoManifestItems.push({
          isCover: mediaManifestItems.length === 0 && pendingPhotoManifestItems.length === 0,
          publicUrl: uploaded.publicUrl,
          sortOrder: mediaSortOrder,
          storagePath: uploaded.storagePath,
        });
        if (!coverPhotoUrl) coverPhotoUrl = uploaded.publicUrl;
        mediaSortOrder += 1;
        photoIndex += 1;
      } catch (error) {
        return {
          dogId: insertedDog.id,
          publishState: "draft",
          message: mediaFailureMessage(
            file.name,
            `photo upload failed. ${error instanceof Error ? error.message : "Unknown upload error"}`,
            wasRequestedPublic,
          ),
          status: "error",
        };
      }
    }

    for (const [index, url] of photoUrls.entries()) {
      try {
        const uploaded = await uploadPhotoFromSourceUrl({
          dogName: name,
          dogNumber,
          photoIndex,
          sourceUrl: url,
          supabase,
        });
        if (uploaded.backblazeMirrorError) {
          backblazeMirrorWarnings.push(`photo URL ${index + 1}: ${uploaded.backblazeMirrorError}`);
        }
        uploadedPhotos.push(uploaded);
        photoRows.push({
          dog_id: insertedDog.id,
          is_cover: mediaManifestItems.length === 0 && pendingPhotoManifestItems.length === 0,
          public_url: uploaded.publicUrl,
          sort_order: mediaSortOrder,
          storage_path: uploaded.storagePath,
        });
        pendingPhotoManifestItems.push({
          isCover: mediaManifestItems.length === 0 && pendingPhotoManifestItems.length === 0,
          publicUrl: uploaded.publicUrl,
          sortOrder: mediaSortOrder,
          storagePath: uploaded.storagePath,
        });
        if (!coverPhotoUrl) coverPhotoUrl = uploaded.publicUrl;
        mediaSortOrder += 1;
        photoIndex += 1;
      } catch (error) {
        return {
          dogId: insertedDog.id,
          publishState: "draft",
          message: mediaFailureMessage(
            `photo URL ${index + 1}`,
            `could not be moved to public photo storage. ${error instanceof Error ? error.message : "Unknown upload error"}`,
            wasRequestedPublic,
          ),
          status: "error",
        };
      }
    }

    const { data: savedPhotos, error: photoError } = photoRows.length > 0
      ? await supabase.from("dog_photos").insert(photoRows).select("id, is_cover, public_url, sort_order, storage_path")
      : { data: [], error: null };

    if (photoError) {
      return {
        dogId: insertedDog.id,
        publishState: "draft",
        message: mediaFailureMessage("the uploaded photos", `saving failed. ${photoError.message}`, wasRequestedPublic),
        status: "error",
      };
    }

    const savedPhotoByPath = new Map((savedPhotos ?? []).map((photo) => [photo.storage_path, photo]));
    for (const photo of pendingPhotoManifestItems) {
      const savedPhoto = savedPhotoByPath.get(photo.storagePath);
      mediaManifestItems.push({
        id: savedPhoto?.id ?? photo.storagePath,
        isCover: photo.isCover,
        posterUrl: null,
        publicUrl: photo.publicUrl,
        sortOrder: photo.sortOrder,
        storagePath: photo.storagePath,
        type: "photo",
      });
    }

    if (backblazeMirrorWarnings.length > 0) {
      backblazeMirrorWarningCount = backblazeMirrorWarnings.length;
    }
  }

  if (videoFile) {
    try {
      const uploadedVideo = await uploadVideoFile({
        dogName: name,
        dogNumber,
        file: videoFile,
        supabase,
        videoIndex,
      });
      const videoRows: DogTraitInsert[] = [
        {
          dog_id: insertedDog.id,
          trait_type: "cover_video_url",
          trait_value: uploadedVideo.publicUrl,
        },
        {
          dog_id: insertedDog.id,
          trait_type: "cover_video_storage_path",
          trait_value: uploadedVideo.storagePath,
        },
      ];

      if (coverPhotoUrl) {
        videoRows.push({
          dog_id: insertedDog.id,
          trait_type: "cover_video_poster_url",
          trait_value: coverPhotoUrl,
        });
      }

      const { error: videoError } = await supabase.from("dog_traits").insert(videoRows);

      if (videoError) {
        return {
          dogId: insertedDog.id,
          publishState: "draft",
          message: mediaFailureMessage("the video metadata", `saving failed. ${videoError.message}`, wasRequestedPublic),
          status: "error",
        };
      }

      if (uploadedVideo.backblazeMirrorError) {
        backblazeMirrorWarningCount += 1;
      }
      mediaManifestItems.push({
        id: `video-${videoIndex}`,
        isCover: mediaManifestItems.length === 0,
        posterUrl: coverPhotoUrl,
        publicUrl: uploadedVideo.publicUrl,
        sortOrder: mediaSortOrder,
        storagePath: uploadedVideo.storagePath,
        type: "video",
      });
      mediaSortOrder += 1;
      videoIndex += 1;
    } catch (error) {
      return {
        dogId: insertedDog.id,
        publishState: "draft",
        message: mediaFailureMessage(
          "the video",
          error instanceof Error ? error.message : "Unknown video upload error",
          wasRequestedPublic,
        ),
        status: "error",
      };
    }
  }

  if (mediaManifestItems.length > 0) {
    const orderedManifestItems = mediaManifestItems
      .map((item) => ({
        ...item,
        posterUrl:
          item.type === "video"
            ? item.posterUrl ?? coverPhotoUrl ?? mediaManifestItems.find((media) => media.type === "photo")?.publicUrl ?? null
            : null,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const coverIndex = orderedManifestItems.findIndex((item) => item.isCover);
    if (coverIndex === -1) {
      orderedManifestItems[0].isCover = true;
    }

    const manifestRows: DogTraitInsert[] = [
      {
        dog_id: insertedDog.id,
        trait_type: "media_manifest",
        trait_value: JSON.stringify({ items: orderedManifestItems }),
      },
    ];
    const coverVideo = orderedManifestItems.find((item) => item.isCover && item.type === "video");
    if (coverVideo?.publicUrl) {
      manifestRows.push(
        {
          dog_id: insertedDog.id,
          trait_type: "cover_video_url",
          trait_value: coverVideo.publicUrl,
        },
        {
          dog_id: insertedDog.id,
          trait_type: "cover_video_storage_path",
          trait_value: coverVideo.storagePath ?? "",
        },
      );
      if (coverVideo.posterUrl) {
        manifestRows.push({
          dog_id: insertedDog.id,
          trait_type: "cover_video_poster_url",
          trait_value: coverVideo.posterUrl,
        });
      }
    }

    const { error: manifestError } = await supabase.from("dog_traits").insert(manifestRows);
    if (manifestError) {
      return {
        dogId: insertedDog.id,
        publishState: "draft",
        message: mediaFailureMessage("the media order", `saving failed. ${manifestError.message}`, wasRequestedPublic),
        status: "error",
      };
    }
  }

  try {
    await saveDogCarePassportFromForm({
      actorProfileId: adminContext.userId,
      dogId: insertedDog.id,
      formData,
      shelterId,
      supabase,
    });
  } catch (error) {
    return {
      dogId: insertedDog.id,
      publishState: "draft",
      message: mediaFailureMessage(
        "the care passport",
        error instanceof Error ? error.message : "Unknown care passport error",
        wasRequestedPublic,
      ),
      status: "error",
    };
  }

  if (videoWarnings.length > 0) {
    const { error } = await supabase.from("dogs").update({ adoption_status: "draft" }).eq("id", insertedDog.id);
    revalidatePath("/shelter", "layout");
    revalidatePath("/admin", "layout");
    return {
      dogId: insertedDog.id,
      publishState: "draft",
      status: "error",
      message: `${error ? "Profile saved, but could not reset it to draft." : "Profile saved as a draft, including successfully processed photos."} ${videoWarnings.join(" ")} Open the saved draft to continue; do not create another listing.`,
    };
  }

  if (requestedAdoptionStatus !== initialAdoptionStatus) {
    const { error: publishError } = await supabase
      .from("dogs")
      .update({ adoption_status: requestedAdoptionStatus })
      .eq("id", insertedDog.id);

    if (publishError) {
      return {
        dogId: insertedDog.id,
        publishState: "draft",
        message: `The dog was created as a draft, but could not be published: ${publishError.message}`,
        status: "error",
      };
    }
  }

  revalidatePath("/");
  revalidatePath("/swipe");
  revalidatePath("/dogs");
  revalidatePath("/admin");
  revalidatePath("/admin/listings");
  revalidatePath("/admin/dogs/new");
  revalidatePath(`/dogs/${insertedDog.id}`);

  const publishState = requestedAdoptionStatus === "available" ? "published" : "draft";
  const successMessage = publishState === "published"
    ? "Dog listing published successfully. It is live on the public dog profile."
    : `Dog listing saved as ${requestedAdoptionStatus}. It is not live in the public adoption feed until status is Available.`;
  const message = backblazeMirrorWarningCount > 0
    ? `${successMessage} Backblaze mirror needs attention for ${backblazeMirrorWarningCount} photo(s).`
    : successMessage;
  await redirectAfterShelterDogMutation(adminContext, returnTo, message, {
    dogId: insertedDog.id,
    publishState,
  });

  return {
    dogId: insertedDog.id,
    message,
    publishState,
    status: "success",
  };
}
