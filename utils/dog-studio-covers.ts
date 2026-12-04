import covers from "@/utils/data/dog-studio-covers.json";
import type { DogMediaItem } from "@/utils/dog-media";

type ReviewedCover = { sourceUrl: string; mediaId: string; studioUrl: string };
const reviewedCovers: Record<string, ReviewedCover> = covers;

/** Presentation only: never overwrite stored media or an editor's newer cover. */
export function applyDogStudioCover(dogId: string, status: string, media: DogMediaItem[]): DogMediaItem[] {
  const reviewed = reviewedCovers[dogId];
  const cover = media[0];
  if (status !== "available" || !reviewed || !cover || cover.type !== "photo"
    || cover.id !== reviewed.mediaId || cover.publicUrl !== reviewed.sourceUrl) return media;

  return [{ ...cover, publicUrl: reviewed.studioUrl, storagePath: null, originalPublicUrl: cover.publicUrl }, ...media.slice(1)];
}
