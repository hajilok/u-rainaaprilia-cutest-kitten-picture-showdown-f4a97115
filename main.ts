// SPDX-License-Identifier: MIT
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [
  join(here, "kitten.jpg"),
  resolve(process.cwd(), "kitten.jpg"),
  join(here, "assets", "kitten.jpg"),
];
const source = candidates.find((candidate) => existsSync(candidate));
if (!source) {
  throw new Error(`kitten.jpg not found; tried: ${candidates.join(", ")}`);
}

const image = readFileSync(source);
const maxBytes = 1024 * 1024;
if (image.length === 0 || image.length > maxBytes) {
  throw new Error(`kitten.jpg must be 1..${maxBytes} bytes, got ${image.length}`);
}

// Parse JPEG markers until a Start Of Frame segment yields the dimensions.
function jpegDimensions(data: Buffer): { width: number; height: number } {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) {
    throw new Error("kitten.jpg is not a JPEG (missing SOI marker)");
  }
  let offset = 2;
  while (offset + 4 <= data.length) {
    if (data[offset] !== 0xff) throw new Error(`bad JPEG marker at ${offset}`);
    const marker = data[offset + 1];
    // Standalone markers carry no length payload.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segmentLength = data.readUInt16BE(offset + 2);
    if (segmentLength < 2 || offset + 2 + segmentLength > data.length) {
      throw new Error(`truncated JPEG segment at ${offset}`);
    }
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) {
      if (segmentLength < 7) throw new Error("short JPEG SOF segment");
      return {
        height: data.readUInt16BE(offset + 5),
        width: data.readUInt16BE(offset + 7),
      };
    }
    if (marker === 0xda) break; // Start of scan: no SOF found before image data.
    offset += 2 + segmentLength;
  }
  throw new Error("JPEG dimensions not found (no SOF segment)");
}

const { width, height } = jpegDimensions(image);
if (width !== 1024 || height !== 1024) {
  throw new Error(`kitten.jpg must be 1024x1024, got ${width}x${height}`);
}

const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const destination = join(outputDir, "entry.png");
mkdirSync(outputDir, { recursive: true });
writeFileSync(destination, image);
console.log(`Wrote ${destination} (${width}x${height}, ${image.length} bytes)`);
