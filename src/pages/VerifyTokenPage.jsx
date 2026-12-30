import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShieldCheck, LockKeyhole, ArrowLeft, Info } from 'lucide-react';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';

/**
 * Lightweight landing page opened if a customer's phone scans a Booking Token QR
 * outside the Owner Scanner. Deliberately exposes ZERO personal information.
 */
export default function VerifyTokenPage() {
  const { shop } = useShop();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const maskedToken =
    token.length > 10 ? `${token.slice(0, 8)}••••${token.slice(-4)}` : 'Opaque token';

  return (
    <section className="min-h-[75vh] pt-36 pb-20 bg-ivory flex items-center">
      <div className="mx-auto max-w-xl px-5 w-full">
        <div className="rounded-[28px] bg-white border border-forest/12 p-8 sm:p-10 shadow-[0_20px_54px_rgba(7,59,50,0.08)] text-center space-y-6">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-forest text-gold">
            <ShieldCheck className="h-7 w-7" />
          </span>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
              {shop.name} &middot; {shop.platformName}
            </p>
            <h1 className="font-editorial text-4xl font-medium text-forest leading-tight">
              Booking Verification Token
            </h1>
            <p className="text-sm text-charcoal/74 leading-relaxed">
              This QR code contains only an opaque verification token — no personal customer details are stored inside it.
            </p>
          </div>

          <div className="rounded-2xl bg-ivory border border-forest/12 px-4 py-3 text-xs">
            <span className="text-charcoal/60 uppercase tracking-[0.14em] text-[10px] font-semibold block mb-1">
              Token Identifier
            </span>
            <span className="font-mono font-semibold text-forest">{maskedToken}</span>
          </div>

          <div className="rounded-xl bg-ivory/60 border border-gold/40 px-4 py-3 text-left flex items-start gap-2.5 text-xs text-charcoal/75">
            <Info className="h-4 w-4 text-gold shrink-0 mt-0.5" />
            <span>
              Present this QR code at the front desk to check in via the shop&rsquo;s Owner Scanner. (Demo verification uses local browser records.)
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button to="/owner/login" variant="primary" size="md">
              <LockKeyhole className="h-4 w-4 text-gold" />
              Open Owner Scanner
            </Button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest hover:text-charcoal px-3 py-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Shop Home
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
