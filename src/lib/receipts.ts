export const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;

// HEIC is left out on purpose: iPhones then send their photos as JPEG, which every browser can show.
export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type ReceiptType = (typeof RECEIPT_TYPES)[number];

export const TOO_LARGE = "El archivo pesa más de 3 MB. Usa uno más liviano.";
export const WRONG_TYPE = "Usa una foto (JPG, PNG o WebP) o un PDF.";

/** Reads the type from the file's first bytes, because its name and declared type can say anything. */
export function detectReceiptType(bytes: Uint8Array): ReceiptType | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(0, 5) === "%PDF-") return "application/pdf";
  return null;
}
