import { Injectable } from "@nestjs/common";
import sharp from "sharp";

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export interface ImageVariant {
  body: Buffer;
  name: "small" | "medium" | "large";
}

const MIME_BY_FORMAT: Partial<Record<string, ImageMime>> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** WebP effort 2 takes about half the time of the default 4, same size. */
const WEBP_EFFORT = 2;

/**
 * Every picture is decoded and written again, which proves it is one and drops
 * its metadata (it may hold the place where it was taken). Each kind of upload
 * gets only the files it uses: the live server has a small part of one CPU.
 */
@Injectable()
export class ImageProcessor {
  /** The real format of the bytes. Throws when they are not a picture. */
  async inspect(body: Uint8Array): Promise<ImageMime> {
    const metadata = await sharp(body, {
      failOn: "warning",
      limitInputPixels: 40_000_000,
    }).metadata();
    const mime = MIME_BY_FORMAT[metadata.format];
    if (!metadata.width || !metadata.height || !mime) {
      throw new Error("Uploaded image content is invalid or unsupported.");
    }
    return mime;
  }

  /**
   * The same picture without metadata. A JPEG stays a JPEG, many times quicker
   * to write than WebP at the same size; others become WebP, which keeps
   * transparency.
   */
  async sanitize(
    body: Uint8Array,
    mime: ImageMime,
  ): Promise<{ body: Buffer; mime: "image/jpeg" | "image/webp" }> {
    const image = sharp(body).rotate();
    return mime === "image/jpeg"
      ? { body: await image.jpeg({ quality: 90 }).toBuffer(), mime }
      : {
          body: await image
            .webp({ effort: WEBP_EFFORT, quality: 90 })
            .toBuffer(),
          mime: "image/webp",
        };
  }

  /** The square sizes of a profile photo. */
  async profileVariants(body: Uint8Array): Promise<ImageVariant[]> {
    const sizes = [
      { name: "small" as const, width: 256 },
      { name: "medium" as const, width: 768 },
      { name: "large" as const, width: 1_440 },
    ];
    return Promise.all(
      sizes.map(async ({ name, width }) => ({
        body: await sharp(body)
          .rotate()
          .resize({
            width,
            height: width,
            fit: "cover",
            withoutEnlargement: true,
          })
          .webp({ effort: WEBP_EFFORT, quality: 82 })
          .toBuffer(),
        name,
      })),
    );
  }
}
