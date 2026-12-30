/**
 * QR Generation, Opaque Token, and Local Verification Service.
 *
 * IMPORTANT (Backend Readiness):
 * This module deliberately isolates all QR payload encoding and verification
 * logic from UI components. Currently verification runs strictly against local
 * demo state (`localStorage`) for demonstration purposes ONLY.
 *
 * In production, replace `verifyBookingTokenLocal` with a secure server call
 * (e.g., `POST /api/shops/:slug/bookings/verify`) that validates the opaque
 * token cryptographically and performs atomic check-ins across devices.
 */

const TOKEN_PREFIX = 'sfk_';
const BACKEND_TOKEN_PREFIX = 'sf-';

/**
 * Generates an opaque, URL-safe unique booking token containing zero personal data.
 */
export function generateOpaqueBookingToken() {
  try {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${TOKEN_PREFIX}${hex}`;
  } catch {
    const fallback = `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
    return `${TOKEN_PREFIX}${fallback}`;
  }
}

/**
 * Builds the permanent customer-facing booking URL encoded into the Shop QR Code.
 */
export function buildShopBookingUrl(shopConfig) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:5173';
  const slug = shopConfig?.slug || shopConfig?.id || 'urban-cuts';
  return `${origin}/shop/${slug}/book`;
}

/**
 * Builds an opaque booking verification URL for a customer's Booking Token QR.
 * Contains ONLY the opaque token — never customer name, phone, email, or price.
 */
export function buildBookingVerificationUrl(_shopConfig, token) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:5173';
  return `${origin}/verify/${encodeURIComponent(token || '')}`;
}

/**
 * Parses a scanned QR string or manual input into a normalized lookup query.
 * Supports:
 *   1. Full backend verification URL (`.../verify/SF-XXXX`)
 *   2. Legacy verification URL (`.../verify?token=sfk_...`)
 *   3. Raw opaque token (`SF-...` or `sfk_...`)
 *   4. Human-readable booking reference (`UC-482910`)
 */
export function parseVerificationInput(rawValue) {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) return { kind: 'empty', value: '' };

  if (trimmed.includes('token=')) {
    try {
      const url = new URL(trimmed);
      const tokenParam = url.searchParams.get('token');
      if (tokenParam) {
        return { kind: 'token', value: tokenParam.trim() };
      }
    } catch {
      const match = trimmed.match(/[?&]token=([^&#\s]+)/i);
      if (match?.[1]) {
        return { kind: 'token', value: decodeURIComponent(match[1]).trim() };
      }
    }
  }

  const verifyPathMatch = trimmed.match(/\/verify\/([^?&#/\s]+)/i);
  if (verifyPathMatch?.[1]) {
    return { kind: 'token', value: decodeURIComponent(verifyPathMatch[1]).trim() };
  }

  if (
    trimmed.toLowerCase().startsWith(TOKEN_PREFIX) ||
    trimmed.toLowerCase().startsWith(BACKEND_TOKEN_PREFIX)
  ) {
    return { kind: 'token', value: trimmed };
  }

  return { kind: 'reference', value: trimmed.toUpperCase() };
}

/**
 * Verifies a scanned QR token or manual booking reference against local demo data.
 *
 * Returns a typed result state:
 * - 'valid'              : Ready for check-in (status is pending or confirmed)
 * - 'already_checked_in' : Already checked in (prevents duplicate check-ins)
 * - 'cancelled'          : Cancelled booking (cannot be checked in)
 * - 'completed'          : Already completed visit
 * - 'not_found'          : No matching booking found
 */
export function verifyBookingTokenLocal({ rawInput, appointments = [] }) {
  const parsed = parseVerificationInput(rawInput);
  if (parsed.kind === 'empty') {
    return {
      state: 'invalid_input',
      message: 'Please scan a booking QR code or enter a booking reference.',
      booking: null,
      lookupType: parsed.kind,
      isLocalDemo: true,
    };
  }

  const booking = appointments.find((apt) => {
    if (parsed.kind === 'token') {
      return apt.token && apt.token.toLowerCase() === parsed.value.toLowerCase();
    }
    return (
      apt.reference.toUpperCase() === parsed.value ||
      (apt.token && apt.token.toLowerCase() === parsed.value.toLowerCase())
    );
  });

  if (!booking) {
    return {
      state: 'not_found',
      message: 'No booking matches this QR token or reference.',
      booking: null,
      lookupType: parsed.kind,
      query: parsed.value,
      isLocalDemo: true,
    };
  }

  if (booking.status === 'cancelled') {
    return {
      state: 'cancelled',
      message: 'This appointment was cancelled and cannot be checked in.',
      booking,
      lookupType: parsed.kind,
      isLocalDemo: true,
    };
  }

  if (booking.status === 'checked_in' || booking.checkedInAt) {
    return {
      state: 'already_checked_in',
      message: 'Duplicate check-in blocked — this guest has already been checked in.',
      booking,
      lookupType: parsed.kind,
      isLocalDemo: true,
    };
  }

  if (booking.status === 'completed') {
    return {
      state: 'completed',
      message: 'This appointment has already been marked completed.',
      booking,
      lookupType: parsed.kind,
      isLocalDemo: true,
    };
  }

  return {
    state: 'valid',
    message: 'Valid appointment — ready to check in.',
    booking,
    lookupType: parsed.kind,
    isLocalDemo: true,
  };
}

/**
 * Triggers a clean browser download for a PNG data URL.
 */
export function triggerDataUrlDownload(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Generates a branded downloadable poster PNG wrapping a QR data URL
 * in the shop's Deep Forest Green, Ivory, and Champagne Gold palette.
 */
export async function buildBrandedQrCardDataUrl({
  qrDataUrl,
  shopName,
  heading,
  subtitle,
  footerNote,
  colors = {},
}) {
  const forest = colors.forest || '#073B32';
  const ivory = colors.ivory || '#EDEFE5';
  const gold = colors.gold || '#D6B66E';
  const white = colors.white || '#FFFFFF';
  const charcoal = colors.charcoal || '#252A27';

  const img = new Image();
  img.src = qrDataUrl;
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error('Could not load QR image for export.'));
  });

  const width = 900;
  const height = 1140;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Outer Ivory Background
  ctx.fillStyle = ivory;
  ctx.fillRect(0, 0, width, height);

  // Forest Header Band
  ctx.fillStyle = forest;
  ctx.fillRect(48, 48, width - 96, 210);

  // Gold Accent Hairline
  ctx.fillStyle = gold;
  ctx.fillRect(48, 258, width - 96, 5);

  // Header Typography
  ctx.fillStyle = gold;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(shopName.toUpperCase(), width / 2, 128);

  ctx.fillStyle = ivory;
  ctx.font = '500 58px Georgia, serif';
  ctx.fillText(heading, width / 2, 206);

  // White QR Frame Card
  ctx.fillStyle = white;
  ctx.fillRect(150, 326, width - 300, 600);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3;
  ctx.strokeRect(150, 326, width - 300, 600);

  // QR Image Centered
  const qrSize = 510;
  ctx.drawImage(img, (width - qrSize) / 2, 371, qrSize, qrSize);

  // Subtitle + Footer Note
  ctx.fillStyle = forest;
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, width / 2, 996);

  ctx.fillStyle = charcoal;
  ctx.font = '400 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(footerNote, width / 2, 1046);

  return canvas.toDataURL('image/png');
}
