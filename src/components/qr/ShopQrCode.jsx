import React from 'react';
import QrCodeDisplay from './QrCodeDisplay';
import { buildShopBookingUrl } from '../../services/qrService';

/**
 * Dedicated permanent Shop QR Code generator component.
 * Always encodes the shop's public booking route (`/shop/:slug/book`).
 * Kept separate from BookingTokenQrCode so shop and booking QR policies stay decoupled.
 */
export default function ShopQrCode({ shop, size = 230, className = '' }) {
  const shopBookingUrl = buildShopBookingUrl(shop);
  const slug = shop?.slug || 'shop';

  return (
    <QrCodeDisplay
      value={shopBookingUrl}
      label="Scan to Book"
      size={size}
      className={className}
      downloadFilename={`${slug}-shop-booking-qr.png`}
      caption={`${shop.name} · Point your phone camera to reserve a chair instantly.`}
      posterOptions={{
        filename: `${slug}-scan-to-book-poster.png`,
        shopName: shop.name,
        heading: 'Scan to Book',
        subtitle: `${shop.contact.addressLine1} · ${shop.contact.phone}`,
        footerNote: `Instant Online Booking · Powered by ${shop.platformName}`,
        colors: shop.theme,
      }}
    />
  );
}
