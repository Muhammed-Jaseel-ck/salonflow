import React from 'react';
import QrCodeDisplay from './QrCodeDisplay';
import { buildBookingVerificationUrl } from '../../services/qrService';
import { format24hTo12h } from '../../services/availabilityService';

/**
 * Dedicated Booking Verification Token QR component.
 * Always encodes an opaque token URL (`/verify/:token`) containing ZERO
 * personal customer information (no name, phone, email, or price).
 * Supports both Django backend appointments (`booking_token`, `local_date`,
 * `local_start_time`) and legacy formatted booking objects.
 */
export default function BookingTokenQrCode({
  shop,
  booking,
  serviceSummary = '',
  size = 210,
  className = '',
}) {
  const token = booking?.booking_token || booking?.token || booking?.reference || '';
  const reference = booking?.booking_token || booking?.reference || token;
  const dateLabel = booking?.local_date || booking?.date || '';
  const rawTime = booking?.local_start_time || booking?.time || '';
  const timeLabel = format24hTo12h(rawTime);
  const verificationUrl = buildBookingVerificationUrl(shop, token);
  const slug = booking?.salon_slug || shop?.slug || 'shop';
  const shopName = booking?.salon_name || shop?.name || 'SalonFlow';
  const summaryText = serviceSummary || booking?.service_name || '';

  return (
    <QrCodeDisplay
      value={verificationUrl}
      label="Booking Token QR"
      size={size}
      className={className}
      downloadFilename={`${slug}-token-${reference}.png`}
      caption={
        <>
          Present at the front desk. Token{' '}
          <span className="whitespace-nowrap font-mono font-semibold text-forest">
            {reference}
          </span>
          {summaryText ? ` · ${summaryText}.` : '.'}
        </>
      }
      posterOptions={{
        filename: `${slug}-token-card-${reference}.png`,
        shopName,
        heading: reference,
        subtitle: `${dateLabel}${timeLabel ? ` · ${timeLabel}` : ''}`,
        footerNote: `${summaryText || shopName} · Powered by ${shop?.platformName || 'SalonFlow'}`,
        colors: shop?.theme,
      }}
    />
  );
}
