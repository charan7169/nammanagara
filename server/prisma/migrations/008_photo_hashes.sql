-- Migration 008: Add SHA-256 and perceptual dHash columns to complaint_photos for duplicate detection

ALTER TABLE complaint_photos
    ADD COLUMN IF NOT EXISTS image_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS perceptual_hash VARCHAR(16);

CREATE INDEX IF NOT EXISTS idx_complaint_photos_image_hash
    ON complaint_photos (photo_type, image_hash)
    WHERE image_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_complaint_photos_perceptual_hash
    ON complaint_photos (photo_type, perceptual_hash)
    WHERE perceptual_hash IS NOT NULL;
