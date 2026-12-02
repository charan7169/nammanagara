import crypto from 'crypto';
import sharp from 'sharp';
import { env } from '../config/env';
import { logger } from './logger';

export type VisionCheckMode = 'trash_present' | 'area_clean';

export interface VisionAnalysisResult {
  trashPresent: boolean;
  confidence: number;
  reason: string;
}

export interface ComparisonAnalysisResult {
  surroundingsMatch: boolean;
  trashPresent: boolean;
  confidence: number;
  reason: string;
}

export interface VisionDecision {
  approved: boolean;
  reason: string;
  skipped?: boolean;
}

export interface ImageHashes {
  imageHash: string;
  perceptualHash: string;
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const MIN_REJECTION_CONFIDENCE = 0.65;

/**
 * Computes both exact SHA-256 and a 64-bit grayscale dHash (16 hex chars)
 * to catch both identical and re-compressed/resized duplicate uploads.
 */
export async function computeImageHashes(buffer: Buffer): Promise<ImageHashes> {
  const imageHash = crypto.createHash('sha256').update(buffer).digest('hex');

  const { data } = await sharp(buffer)
    .rotate()
    .grayscale()
    .resize(9, 8, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = 0n;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = data[row * 9 + col];
      const right = data[row * 9 + col + 1];
      bits = (bits << 1n) | (left > right ? 1n : 0n);
    }
  }
  const perceptualHash = bits.toString(16).padStart(16, '0');

  return { imageHash, perceptualHash };
}

/**
 * Evaluates whether a single photo passes the municipal waste-verification gate.
 */
export function evaluateVisionDecision(
  mode: VisionCheckMode,
  analysis: VisionAnalysisResult
): VisionDecision {
  const confident = analysis.confidence >= MIN_REJECTION_CONFIDENCE;

  if (mode === 'trash_present') {
    if (!analysis.trashPresent && confident) {
      return {
        approved: false,
        reason:
          analysis.reason ||
          'No garbage or waste detected in the uploaded photo. Please upload a clear photo showing the trash.',
      };
    }
    return { approved: true, reason: analysis.reason || 'Trash verified in photo' };
  }

  if (analysis.trashPresent && confident) {
    return {
      approved: false,
      reason:
        analysis.reason ||
        'Trash still appears to be present in the completion photo. Please clean the spot and upload a clear after-cleanup photo.',
    };
  }

  return { approved: true, reason: analysis.reason || 'Area confirmed clean' };
}

/**
 * Evaluates whether a driver's completion photo matches the citizen's complaint
 * surroundings and confirms that the waste has been cleared.
 */
export function evaluateComparisonDecision(
  analysis: ComparisonAnalysisResult
): VisionDecision {
  const confident = analysis.confidence >= MIN_REJECTION_CONFIDENCE;

  if (!analysis.surroundingsMatch && confident) {
    return {
      approved: false,
      reason:
        analysis.reason ||
        'Completion photo surroundings do not match the original complaint location. Please take a photo at the same spot.',
    };
  }

  if (analysis.trashPresent && confident) {
    return {
      approved: false,
      reason:
        analysis.reason ||
        'Trash still appears to be present in the completion photo. Please clean the spot and upload a clear after-cleanup photo.',
    };
  }

  return {
    approved: true,
    reason: analysis.reason || 'Surroundings matched and area confirmed clean',
  };
}

function getPromptForMode(mode: VisionCheckMode): string {
  return mode === 'trash_present'
    ? 'You are a strict municipal garbage-collection photo verifier. Inspect this image and decide if there is substantial, collectable municipal garbage or waste (such as trash piles, plastic bags, overflowing dustbins, dumped litter, or construction debris) that requires a garbage collector dispatch. Minor dust, loose hair, clean indoor tiled floors, selfies, empty roads, or normal household objects do NOT count as trash (trashPresent MUST be false). Return ONLY strict JSON with keys: {"trashPresent": boolean, "confidence": number (0 to 1), "reason": string (short user-friendly explanation)}.'
    : 'You are a municipal after-cleanup photo verifier. Inspect this completion photo and decide if substantial uncollected garbage, trash bags, overflowing bins, or debris piles are still visible on the spot. Normal pavement dirt, shadows, scattered leaves, or clean ground do NOT count as uncollected trash (trashPresent MUST be false). Return ONLY strict JSON with keys: {"trashPresent": boolean (true only if uncollected garbage/waste pile is still visible, false if cleaned), "confidence": number (0 to 1), "reason": string (short user-friendly explanation)}.';
}

function getComparisonPrompt(): string {
  return (
    'You are a municipal waste-collection verification AI. Image 1 is the citizen\'s BEFORE photo of a waste complaint. Image 2 is the driver\'s AFTER-cleanup completion photo.\n' +
    'Check two things:\n' +
    '1) surroundingsMatch (boolean): Do Image 1 and Image 2 appear to be taken at the same physical location/surroundings (matching pavement, road, curb, wall, tiles, fence, building, pole, or nearby background features, allowing for different camera angles or lighting)?\n' +
    '2) trashPresent (boolean): In Image 2 (the AFTER photo), is substantial uncollected garbage, trash bags, or debris pile still visible? (Minor dirt, shadows, or leaves do NOT count.)\n' +
    'Return ONLY strict JSON: {"surroundingsMatch": boolean, "trashPresent": boolean, "confidence": number (0 to 1), "reason": string (short user-friendly explanation)}.'
  );
}

function extractJsonObject<T>(rawText: string): T | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return null;
  }

  return JSON.parse(jsonMatch[0]) as T;
}

function parseVisionJson(rawText: string): VisionAnalysisResult | null {
  const parsed = extractJsonObject<Partial<VisionAnalysisResult>>(rawText);
  if (!parsed || typeof parsed.trashPresent !== 'boolean') {
    return null;
  }

  return {
    trashPresent: parsed.trashPresent,
    confidence:
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.85,
    reason: typeof parsed.reason === 'string' ? parsed.reason.trim() : '',
  };
}

function parseComparisonJson(rawText: string): ComparisonAnalysisResult | null {
  const parsed = extractJsonObject<Partial<ComparisonAnalysisResult>>(rawText);
  if (
    !parsed ||
    typeof parsed.surroundingsMatch !== 'boolean' ||
    typeof parsed.trashPresent !== 'boolean'
  ) {
    return null;
  }

  return {
    surroundingsMatch: parsed.surroundingsMatch,
    trashPresent: parsed.trashPresent,
    confidence:
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.85,
    reason: typeof parsed.reason === 'string' ? parsed.reason.trim() : '',
  };
}

async function prepareVisionJpeg(buffer: Buffer): Promise<string> {
  const resized = await sharp(buffer)
    .rotate()
    .resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  return resized.toString('base64');
}

async function callBazaarLinkVision(
  prompt: string,
  base64Images: string[]
): Promise<string | null> {
  if (!env.BAZAARLINK_API_KEY) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);

  try {
    const endpoint = `${env.BAZAARLINK_BASE_URL.replace(/\/$/, '')}/chat/completions`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.BAZAARLINK_API_KEY}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.BAZAARLINK_MODEL,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              ...base64Images.map((b64) => ({
                type: 'image_url' as const,
                image_url: { url: `data:image/jpeg;base64,${b64}` },
              })),
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      logger.warn('BazaarLink Vision API returned non-OK status; skipping check', {
        status: response.status,
      });
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? null;
  } catch (err) {
    logger.warn('BazaarLink Vision verification skipped due to request error', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGeminiVision(
  prompt: string,
  base64Images: string[]
): Promise<string | null> {
  if (!env.GEMINI_API_KEY) {
    return null;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    env.GEMINI_API_KEY
  )}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              ...base64Images.map((b64) => ({
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: b64,
                },
              })),
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });

    if (!response.ok) {
      logger.warn('Gemini Vision API returned non-OK status; skipping check', {
        status: response.status,
      });
      return null;
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  } catch (err) {
    logger.warn('Gemini Vision verification skipped due to request error', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Verifies uploaded photos using BazaarLink Vision (or Gemini fallback)
 * for citizen complaint submission or driver task completion.
 */
export async function verifyUploadedPhotos(
  files: Array<{ buffer: Buffer; mimetype: string }>,
  mode: VisionCheckMode
): Promise<VisionDecision> {
  if ((!env.BAZAARLINK_API_KEY && !env.GEMINI_API_KEY) || files.length === 0) {
    return { approved: true, reason: 'AI vision check skipped', skipped: true };
  }

  const prompt = getPromptForMode(mode);

  for (const file of files) {
    const b64 = await prepareVisionJpeg(file.buffer);
    const raw =
      (await callBazaarLinkVision(prompt, [b64])) ??
      (await callGeminiVision(prompt, [b64]));
    const analysis = raw ? parseVisionJson(raw) : null;

    if (!analysis) {
      continue;
    }

    logger.info('AI photo verification verdict', {
      mode,
      trashPresent: analysis.trashPresent,
      confidence: analysis.confidence,
      reason: analysis.reason,
    });

    const decision = evaluateVisionDecision(mode, analysis);
    if (!decision.approved) {
      return decision;
    }
  }

  return { approved: true, reason: 'Photo verification passed' };
}

/**
 * Compares the citizen's original before-photo with the driver's completion photo(s)
 * to confirm matching surroundings AND that trash has been cleared.
 */
export async function verifyCompletionAgainstComplaint(
  beforeBuffers: Buffer[],
  afterFiles: Array<{ buffer: Buffer; mimetype: string }>
): Promise<VisionDecision> {
  if (beforeBuffers.length === 0) {
    return verifyUploadedPhotos(afterFiles, 'area_clean');
  }

  if ((!env.BAZAARLINK_API_KEY && !env.GEMINI_API_KEY) || afterFiles.length === 0) {
    return { approved: true, reason: 'AI vision check skipped', skipped: true };
  }

  const beforeB64 = await prepareVisionJpeg(beforeBuffers[0]);
  const prompt = getComparisonPrompt();

  for (const afterFile of afterFiles) {
    const afterB64 = await prepareVisionJpeg(afterFile.buffer);
    const raw =
      (await callBazaarLinkVision(prompt, [beforeB64, afterB64])) ??
      (await callGeminiVision(prompt, [beforeB64, afterB64]));
    const analysis = raw ? parseComparisonJson(raw) : null;

    if (!analysis) {
      continue;
    }

    logger.info('AI before/after surroundings comparison verdict', {
      surroundingsMatch: analysis.surroundingsMatch,
      trashPresent: analysis.trashPresent,
      confidence: analysis.confidence,
      reason: analysis.reason,
    });

    const decision = evaluateComparisonDecision(analysis);
    if (!decision.approved) {
      return decision;
    }
  }

  return { approved: true, reason: 'Surroundings matched and area confirmed clean' };
}
