import sharp from 'sharp';
import { env } from '../config/env';
import { logger } from './logger';

export type VisionCheckMode = 'trash_present' | 'area_clean';

export interface VisionAnalysisResult {
  trashPresent: boolean;
  confidence: number;
  reason: string;
}

export interface VisionDecision {
  approved: boolean;
  reason: string;
  skipped?: boolean;
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const MIN_REJECTION_CONFIDENCE = 0.65;

/**
 * Evaluates whether a photo passes the municipal waste-verification gate.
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

function getPromptForMode(mode: VisionCheckMode): string {
  return mode === 'trash_present'
    ? 'You are a strict municipal garbage-collection photo verifier. Inspect this image and decide if there is substantial, collectable municipal garbage or waste (such as trash piles, plastic bags, overflowing dustbins, dumped litter, or construction debris) that requires a garbage collector dispatch. Minor dust, loose hair, clean indoor tiled floors, selfies, empty roads, or normal household objects do NOT count as trash (trashPresent MUST be false). Return ONLY strict JSON with keys: {"trashPresent": boolean, "confidence": number (0 to 1), "reason": string (short user-friendly explanation)}.'
    : 'You are a municipal after-cleanup photo verifier. Inspect this completion photo and decide if substantial uncollected garbage, trash bags, overflowing bins, or debris piles are still visible on the spot. Normal pavement dirt, shadows, scattered leaves, or clean ground do NOT count as uncollected trash (trashPresent MUST be false). Return ONLY strict JSON with keys: {"trashPresent": boolean (true only if uncollected garbage/waste pile is still visible, false if cleaned), "confidence": number (0 to 1), "reason": string (short user-friendly explanation)}.';
}

function parseVisionJson(rawText: string): VisionAnalysisResult | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return null;
  }

  const parsed = JSON.parse(jsonMatch[0]) as Partial<VisionAnalysisResult>;
  if (typeof parsed.trashPresent !== 'boolean') {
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

async function prepareVisionJpeg(buffer: Buffer): Promise<string> {
  const resized = await sharp(buffer)
    .rotate()
    .resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  return resized.toString('base64');
}

async function analyzeWithBazaarLink(
  buffer: Buffer,
  mode: VisionCheckMode
): Promise<VisionAnalysisResult | null> {
  if (!env.BAZAARLINK_API_KEY) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const base64Jpeg = await prepareVisionJpeg(buffer);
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
              { type: 'text', text: getPromptForMode(mode) },
              {
                type: 'image_url',
                image_url: { url: `data:image/jpeg;base64,${base64Jpeg}` },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      logger.warn('BazaarLink Vision API returned non-OK status; skipping check', {
        status: response.status,
        mode,
      });
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) {
      return null;
    }

    return parseVisionJson(rawText);
  } catch (err) {
    logger.warn('BazaarLink Vision verification skipped due to request error', {
      mode,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function analyzeWithGemini(
  buffer: Buffer,
  mimeType: string,
  mode: VisionCheckMode
): Promise<VisionAnalysisResult | null> {
  if (!env.GEMINI_API_KEY) {
    return null;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    env.GEMINI_API_KEY
  )}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: getPromptForMode(mode) },
              {
                inlineData: {
                  mimeType: mimeType || 'image/jpeg',
                  data: buffer.toString('base64'),
                },
              },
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
        mode,
      });
      return null;
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return null;
    }

    return parseVisionJson(rawText);
  } catch (err) {
    logger.warn('Gemini Vision verification skipped due to request error', {
      mode,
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

  for (const file of files) {
    const analysis =
      (await analyzeWithBazaarLink(file.buffer, mode)) ??
      (await analyzeWithGemini(file.buffer, file.mimetype, mode));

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
