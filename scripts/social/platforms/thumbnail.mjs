import { downloadImage } from "../livePage.mjs";

// A missing thumbnail is cosmetic, so a failure is logged and the card goes out
// without one.
export async function uploadThumbnailOrSkip({
  imageUrl,
  upload,
  fetchImpl,
  log,
}) {
  try {
    return await upload(await downloadImage(imageUrl, fetchImpl));
  } catch (error) {
    log(`Continuing without a thumbnail: ${error.message}`);
    return undefined;
  }
}
