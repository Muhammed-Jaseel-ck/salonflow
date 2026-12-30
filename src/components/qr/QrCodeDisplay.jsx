import React, { useEffect, useState, useCallback } from 'react';
import QRCode from 'qrcode';
import { Download, Loader2, AlertCircle, RotateCcw, ImageDown } from 'lucide-react';
import {
  buildBrandedQrCardDataUrl,
  triggerDataUrlDownload,
} from '../../services/qrService';

/**
 * Reusable QR Code generator & downloader powered by `qrcode`.
 * Provides loading, error/retry, plain PNG download, and optional branded poster PNG export.
 */
export default function QrCodeDisplay({
  value,
  label = 'Scan to Book',
  caption,
  size = 240,
  downloadFilename = 'qr-code.png',
  posterOptions = null,
  showDownload = true,
  className = '',
  darkColor = '#073B32',
  lightColor = '#FFFFFF',
}) {
  const [dataUrl, setDataUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportingPoster, setExportingPoster] = useState(false);

  const generateQr = useCallback(async () => {
    if (!value) {
      setLoading(false);
      setError('Missing QR payload.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const url = await QRCode.toDataURL(value, {
        width: 640,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: darkColor,
          light: lightColor,
        },
      });
      setDataUrl(url);
    } catch {
      setError('Could not generate the QR code. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [value, darkColor, lightColor]);

  useEffect(() => {
    generateQr();
  }, [generateQr]);

  const handleDownloadQr = () => {
    if (!dataUrl) return;
    triggerDataUrlDownload(dataUrl, downloadFilename);
  };

  const handleDownloadPoster = async () => {
    if (!dataUrl || !posterOptions) return;
    setExportingPoster(true);
    try {
      const posterUrl = await buildBrandedQrCardDataUrl({
        qrDataUrl: dataUrl,
        ...posterOptions,
      });
      triggerDataUrlDownload(
        posterUrl,
        posterOptions.filename || `poster-${downloadFilename}`
      );
    } catch {
      setError('Could not export the printable poster. Use Download QR instead.');
    } finally {
      setExportingPoster(false);
    }
  };

  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      {label && (
        <span className="mb-3 inline-flex items-center gap-2 rounded-full bg-gold/25 border border-gold/55 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-forest">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-forest" aria-hidden="true" />
          {label}
        </span>
      )}

      {/* QR Frame — always square on every phone width including 320px */}
      <div
        className="relative aspect-square w-full rounded-2xl bg-white border border-gold/55 p-3 sm:p-3.5 shadow-[0_12px_34px_rgba(7,59,50,0.08)] flex items-center justify-center"
        style={{ maxWidth: size + 28 }}
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 text-forest/70 p-4">
            <Loader2 className="h-7 w-7 animate-spin text-gold" />
            <span className="text-[11px] font-medium">Generating QR...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <AlertCircle className="h-6 w-6 text-forest" />
            <p className="text-xs text-charcoal/75 leading-snug">{error}</p>
            <button
              type="button"
              onClick={generateQr}
              className="inline-flex items-center gap-1 rounded-full bg-forest px-3 py-1.5 text-[11px] font-semibold text-ivory"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          </div>
        ) : (
          <img
            src={dataUrl}
            alt={
              label
                ? label.toLowerCase().includes('qr')
                  ? label
                  : `${label} QR code`
                : 'QR code'
            }
            className="w-full h-full object-contain rounded-lg"
          />
        )}
      </div>

      {caption && (
        <p className="mt-3 text-xs text-charcoal/68 max-w-xs leading-relaxed">
          {caption}
        </p>
      )}

      {showDownload && dataUrl && !loading && !error && (
        <div className="mt-4 w-full flex flex-col min-[380px]:flex-row flex-wrap items-stretch min-[380px]:items-center justify-center gap-2.5 print:hidden">
          <button
            type="button"
            onClick={handleDownloadQr}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory hover:bg-charcoal transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-gold shrink-0" />
            Download QR
          </button>

          {posterOptions && (
            <button
              type="button"
              onClick={handleDownloadPoster}
              disabled={exportingPoster}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-forest/25 bg-white px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest hover:bg-ivory transition-colors disabled:opacity-60"
            >
              {exportingPoster ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <ImageDown className="h-3.5 w-3.5 text-gold shrink-0" />
              )}
              Save Poster PNG
            </button>
          )}
        </div>
      )}
    </div>
  );
}
