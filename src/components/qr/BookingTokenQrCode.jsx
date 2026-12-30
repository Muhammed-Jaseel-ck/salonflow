import React from 'react';
import QrCodeDisplay from './QrCodeDisplay';
import { buildBookingVerificationUrl } from '../../services/qrService';

/**
 * Dedicated Booking Verification Token QR component.
 * Always encodes an opaque token URL (`/shop/:slug/verify?token=sfk_...`)
 * containing ZERO personal customer information (no name, phone, email, or price).
 * Kept separate from ShopQrCode.
 */
export default function BookingTokenQrCode({
  shop,
  booking,
  serviceSummary = '',
  size = 210,
  className = '',
}) {
  const token = booking?.token || booking?.reference || '';
  const verificationUrl = buildBookingVerificationUrl(shop, token);
  const slug = shop?.slug || 'shop';

  return (
    <QrCodeDisplay
      value={verificationUrl}
      label="Booking Token QR"
      size={size}
      className={className}
      downloadFilename={`${slug}-token-${booking.reference}.png`}
      caption={
        <>
          Present at the front desk. Reference{' '}
          <span className="whitespace-nowrap font-mono font-semibold text-forest">
            {booking.reference}
          </span>
          {serviceSummary ? ` · ${serviceSummary}.` : '.'}
        </>
      }
      posterOptions={{
        filename: `${slug}-token-card-${booking.reference}.png`,
        shopName: shop.name,
        heading: booking.reference,
        subtitle: `${booking.date} · ${booking.time}`,
        footerNote: `${serviceSummary || shop.name} · Powered by ${shop.platformName}`,
        colors: shop.theme,
      }}
    />
  );
}
