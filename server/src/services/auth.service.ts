import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { query } from '../config/database';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { Citizen, JwtPayload, User, UserRole } from '../types';

export interface StaffAuthRecord extends User {
  passwordHash: string;
}

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface UserProfileResponse extends User {
  googleId?: string | null;
  licenseNumber?: string | null;
  rating?: number;
  totalCollections?: number;
  zonalOfficeName?: string | null;
  zonalOfficeCode?: string | null;
}

interface StaffRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  zonal_office_id: string | null;
  is_active: boolean;
  avatar_url: string | null;
  phone: string | null;
  created_at: Date;
  updated_at: Date;
}

interface CitizenRow {
  id: string;
  google_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

interface ProfileRow {
  id: string;
  name: string;
  email: string | null;
  role: UserRole;
  zonal_office_id: string | null;
  zonal_office_name: string | null;
  zonal_office_code: string | null;
  phone: string | null;
  avatar_url: string | null;
  google_id: string | null;
  license_number: string | null;
  rating: string | number | null;
  total_collections: number | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);

function mapCitizenRow(row: CitizenRow): Citizen {
  return {
    id: row.id,
    googleId: row.google_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    avatarUrl: row.avatar_url,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Searches super_admins, office_users, and drivers tables by email (case-insensitive).
 */
export async function findStaffByEmail(
  email: string
): Promise<StaffAuthRecord | null> {
  const normalizedEmail = email.trim().toLowerCase();

  const sql = `
    SELECT
      id,
      name::text AS name,
      email::text AS email,
      password_hash,
      'super_admin'::text AS role,
      NULL::uuid AS zonal_office_id,
      is_active,
      NULL::text AS avatar_url,
      NULL::text AS phone,
      created_at,
      updated_at
    FROM super_admins
    WHERE LOWER(email) = $1

    UNION ALL

    SELECT
      ou.id,
      ou.name::text AS name,
      ou.email::text AS email,
      ou.password_hash,
      ou.role::text AS role,
      ou.zonal_office_id,
      (ou.is_active AND COALESCE(zo.is_active, true)) AS is_active,
      NULL::text AS avatar_url,
      NULL::text AS phone,
      ou.created_at,
      ou.updated_at
    FROM office_users ou
    LEFT JOIN zonal_offices zo ON zo.id = ou.zonal_office_id
    WHERE LOWER(ou.email) = $1

    UNION ALL

    SELECT
      d.id,
      d.name::text AS name,
      d.email::text AS email,
      d.password_hash,
      'driver'::text AS role,
      d.zonal_office_id,
      (d.is_active AND COALESCE(zo.is_active, true)) AS is_active,
      d.avatar_url,
      d.phone::text AS phone,
      d.created_at,
      d.updated_at
    FROM drivers d
    LEFT JOIN zonal_offices zo ON zo.id = d.zonal_office_id
    WHERE d.email IS NOT NULL AND LOWER(d.email) = $1

    LIMIT 1
  `;

  const result = await query<StaffRow>(sql, [normalizedEmail]);
  const row = result.rows[0];

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    zonalOfficeId: row.zonal_office_id,
    isActive: row.is_active,
    avatarUrl: row.avatar_url,
    phone: row.phone,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Verifies a plaintext password against an Argon2 hash.
 */
export async function verifyPassword(
  hash: string,
  password: string
): Promise<boolean> {
  if (!hash || !password) {
    return false;
  }

  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * Hashes a plaintext password using Argon2id.
 */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

/**
 * Generates a signed JWT for an authenticated user.
 */
export function generateToken(payload: JwtPayload): string {
  const tokenPayload: JwtPayload = {
    userId: payload.userId,
    role: payload.role,
    ...(payload.zonalOfficeId ? { zonalOfficeId: payload.zonalOfficeId } : {}),
  };

  return jwt.sign(tokenPayload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  } as jwt.SignOptions);
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedFirebaseCerts && Date.now() < cachedFirebaseCerts.expiresAt) {
    return cachedFirebaseCerts.certs;
  }

  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) {
    throw new AppError('Unable to verify Firebase authentication certificate', 503);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedFirebaseCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

async function verifyFirebaseIdToken(token: string): Promise<GoogleProfile | null> {
  const decoded = jwt.decode(token, { complete: true });
  if (!decoded || typeof decoded === 'string') {
    return null;
  }

  const kid = decoded.header?.kid;
  const rawPayload = decoded.payload as jwt.JwtPayload | undefined;
  const iss = typeof rawPayload?.iss === 'string' ? rawPayload.iss : '';
  const match = iss.match(/^https:\/\/securetoken\.google\.com\/([a-z0-9-]+)$/i);
  if (!kid || !match) {
    return null;
  }

  const projectId = match[1];
  const certs = await getFirebasePublicCerts();
  const cert = certs[kid];
  if (!cert) {
    return null;
  }

  const verified = jwt.verify(token, cert, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: iss,
  }) as jwt.JwtPayload & {
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    firebase?: { identities?: Record<string, string[]> };
  };

  if (!verified.sub || !verified.email) {
    throw new AppError('Invalid Firebase ID token payload', 401);
  }
  if (verified.email_verified === false) {
    throw new AppError('Google account email is not verified', 401);
  }

  const googleIdentity = verified.firebase?.identities?.['google.com']?.[0];
  return {
    googleId: googleIdentity || verified.sub,
    email: verified.email.trim().toLowerCase(),
    name: verified.name?.trim() || verified.email.split('@')[0],
    avatarUrl: verified.picture ?? null,
  };
}

/**
 * Verifies a Google OAuth ID token or Firebase Auth ID token and returns the normalized profile.
 */
export async function verifyGoogleIdToken(
  token: string
): Promise<GoogleProfile> {
  if (!env.GOOGLE_CLIENT_ID) {
    try {
      const firebaseProfile = await verifyFirebaseIdToken(token);
      if (firebaseProfile) {
        return firebaseProfile;
      }
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
    }
    throw new AppError(
      'Google authentication is not configured on this server',
      503
    );
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: token,
      audience: env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      throw new AppError('Invalid Google ID token payload', 401);
    }

    if (payload.email_verified === false) {
      throw new AppError('Google account email is not verified', 401);
    }

    return {
      googleId: payload.sub,
      email: payload.email.trim().toLowerCase(),
      name: payload.name?.trim() || payload.email.split('@')[0],
      avatarUrl: payload.picture ?? null,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    try {
      const firebaseProfile = await verifyFirebaseIdToken(token);
      if (firebaseProfile) {
        return firebaseProfile;
      }
    } catch (fbErr) {
      if (fbErr instanceof AppError) {
        throw fbErr;
      }
    }
    throw new AppError('Invalid or expired Google ID token', 401);
  }
}

/**
 * Inserts a new citizen or updates an existing citizen record from Google profile data.
 */
export async function upsertCitizen(
  googleProfile: GoogleProfile
): Promise<Citizen> {
  const upsertByGoogleIdSql = `
    INSERT INTO citizens (google_id, name, email, avatar_url)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (google_id)
    DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      avatar_url = COALESCE(EXCLUDED.avatar_url, citizens.avatar_url),
      updated_at = NOW()
    RETURNING
      id,
      google_id,
      name,
      email,
      phone,
      avatar_url,
      is_active,
      created_at,
      updated_at
  `;

  try {
    const result = await query<CitizenRow>(upsertByGoogleIdSql, [
      googleProfile.googleId,
      googleProfile.name,
      googleProfile.email.trim().toLowerCase(),
      googleProfile.avatarUrl,
    ]);

    return mapCitizenRow(result.rows[0]);
  } catch (err) {
    const pgErr = err as { code?: string; constraint?: string };

    // Handle pre-existing citizen row created by email without google_id
    if (pgErr.code === '23505') {
      const linkByEmailSql = `
        UPDATE citizens
        SET
          google_id = COALESCE(google_id, $1),
          name = $2,
          avatar_url = COALESCE($3, avatar_url),
          updated_at = NOW()
        WHERE LOWER(email) = $4
        RETURNING
          id,
          google_id,
          name,
          email,
          phone,
          avatar_url,
          is_active,
          created_at,
          updated_at
      `;

      const fallbackResult = await query<CitizenRow>(linkByEmailSql, [
        googleProfile.googleId,
        googleProfile.name,
        googleProfile.avatarUrl,
        googleProfile.email.trim().toLowerCase(),
      ]);

      if (fallbackResult.rows[0]) {
        return mapCitizenRow(fallbackResult.rows[0]);
      }
    }

    throw err;
  }
}

/**
 * Fetches the active user profile from the database table corresponding to the user's role.
 */
export async function getUserProfile(
  userId: string,
  role: UserRole
): Promise<UserProfileResponse | null> {
  let sql: string;

  switch (role) {
    case UserRole.SUPER_ADMIN:
      sql = `
        SELECT
          id,
          name,
          email,
          'super_admin'::text AS role,
          NULL::uuid AS zonal_office_id,
          NULL::text AS zonal_office_name,
          NULL::text AS zonal_office_code,
          NULL::text AS phone,
          NULL::text AS avatar_url,
          NULL::text AS google_id,
          NULL::text AS license_number,
          NULL::numeric AS rating,
          NULL::int AS total_collections,
          is_active,
          created_at,
          updated_at
        FROM super_admins
        WHERE id = $1
      `;
      break;

    case UserRole.MANAGER:
    case UserRole.OPERATOR:
    case UserRole.VERIFIER:
      sql = `
        SELECT
          ou.id,
          ou.name,
          ou.email,
          ou.role::text AS role,
          ou.zonal_office_id,
          zo.name AS zonal_office_name,
          zo.code AS zonal_office_code,
          NULL::text AS phone,
          NULL::text AS avatar_url,
          NULL::text AS google_id,
          NULL::text AS license_number,
          NULL::numeric AS rating,
          NULL::int AS total_collections,
          ou.is_active,
          ou.created_at,
          ou.updated_at
        FROM office_users ou
        LEFT JOIN zonal_offices zo ON zo.id = ou.zonal_office_id
        WHERE ou.id = $1
      `;
      break;

    case UserRole.DRIVER:
      sql = `
        SELECT
          d.id,
          d.name,
          d.email,
          'driver'::text AS role,
          d.zonal_office_id,
          zo.name AS zonal_office_name,
          zo.code AS zonal_office_code,
          d.phone,
          d.avatar_url,
          NULL::text AS google_id,
          d.license_number,
          d.rating,
          d.total_collections,
          d.is_active,
          d.created_at,
          d.updated_at
        FROM drivers d
        LEFT JOIN zonal_offices zo ON zo.id = d.zonal_office_id
        WHERE d.id = $1
      `;
      break;

    case UserRole.CITIZEN:
      sql = `
        SELECT
          id,
          name,
          email,
          'citizen'::text AS role,
          NULL::uuid AS zonal_office_id,
          NULL::text AS zonal_office_name,
          NULL::text AS zonal_office_code,
          phone,
          avatar_url,
          google_id,
          NULL::text AS license_number,
          NULL::numeric AS rating,
          NULL::int AS total_collections,
          is_active,
          created_at,
          updated_at
        FROM citizens
        WHERE id = $1
      `;
      break;

    default:
      return null;
  }

  const result = await query<ProfileRow>(sql, [userId]);
  const row = result.rows[0];

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email ?? '',
    role: row.role,
    zonalOfficeId: row.zonal_office_id,
    zonalOfficeName: row.zonal_office_name,
    zonalOfficeCode: row.zonal_office_code,
    phone: row.phone,
    avatarUrl: row.avatar_url,
    googleId: row.google_id,
    licenseNumber: row.license_number,
    rating: row.rating !== null ? Number(row.rating) : undefined,
    totalCollections:
      row.total_collections !== null ? row.total_collections : undefined,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface CitizenPasswordRow extends CitizenRow {
  password_hash: string | null;
}

/**
 * Registers a new citizen account with email and Argon2id-hashed password.
 * If a Google-only citizen record exists for the same email without a password,
 * sets its password_hash cleanly.
 */
export async function registerCitizenWithEmail(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}): Promise<Citizen> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedName = input.name.trim();
  const normalizedPhone = input.phone?.trim() || null;

  const existing = await query<CitizenPasswordRow>(
    `SELECT id, google_id, name, email, phone, avatar_url, is_active, created_at, updated_at, password_hash
     FROM citizens
     WHERE LOWER(email) = $1
     LIMIT 1`,
    [normalizedEmail]
  );

  const passwordHash = await hashPassword(input.password);

  if (existing.rows[0]) {
    if (existing.rows[0].password_hash) {
      throw new AppError('An account with this email already exists', 409);
    }

    const updated = await query<CitizenRow>(
      `UPDATE citizens
       SET password_hash = $1,
           name = COALESCE(NULLIF($2, ''), name),
           phone = COALESCE($3, phone),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, google_id, name, email, phone, avatar_url, is_active, created_at, updated_at`,
      [passwordHash, normalizedName, normalizedPhone, existing.rows[0].id]
    );
    return mapCitizenRow(updated.rows[0]);
  }

  const inserted = await query<CitizenRow>(
    `INSERT INTO citizens (name, email, phone, password_hash)
     VALUES ($1, $2, $3, $4)
     RETURNING id, google_id, name, email, phone, avatar_url, is_active, created_at, updated_at`,
    [normalizedName, normalizedEmail, normalizedPhone, passwordHash]
  );

  return mapCitizenRow(inserted.rows[0]);
}

/**
 * Authenticates a citizen account via email and Argon2id password.
 */
export async function loginCitizenWithEmail(
  email: string,
  password: string
): Promise<Citizen> {
  const normalizedEmail = email.trim().toLowerCase();

  const result = await query<CitizenPasswordRow>(
    `SELECT id, google_id, name, email, phone, avatar_url, is_active, created_at, updated_at, password_hash
     FROM citizens
     WHERE LOWER(email) = $1
     LIMIT 1`,
    [normalizedEmail]
  );

  const row = result.rows[0];
  if (!row || !row.password_hash) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!row.is_active) {
    throw new AppError(
      'Your account has been deactivated. Please contact support.',
      403
    );
  }

  const valid = await verifyPassword(row.password_hash, password);
  if (!valid) {
    throw new AppError('Invalid email or password', 401);
  }

  return mapCitizenRow(row);
}
