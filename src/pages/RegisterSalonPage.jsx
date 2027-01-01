import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import SectionHeading from '../components/common/SectionHeading';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';
import { api } from '../services/apiClient';

export default function RegisterSalonPage() {
  const { user, isAuthenticated, register, refreshUser } = useShop();

  // Owner account fields (if not authenticated yet)
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  // Salon fields
  const [salonName, setSalonName] = useState('');
  const [slug, setSlug] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [address, setAddress] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [createdSalon, setCreatedSalon] = useState(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (!isAuthenticated) {
        const regRes = await register({
          name: ownerName,
          email: ownerEmail,
          phone: ownerPhone,
          password: ownerPassword,
          role: 'salon_owner',
        });
        if (!regRes.ok) {
          setError(regRes.error || 'Could not create owner account.');
          setSubmitting(false);
          return;
        }
      }

      const salon = await api.createSalon({
        name: salonName.trim(),
        slug: slug.trim() || undefined,
        city: city.trim(),
        address: address.trim(),
        timezone,
        contact_phone: contactPhone.trim() || ownerPhone.trim(),
        contact_email: contactEmail.trim() || ownerEmail.trim() || user?.email || '',
      });
      await refreshUser();
      setCreatedSalon(salon);
    } catch (err) {
      const fieldMsg =
        err?.errors && typeof err.errors === 'object'
          ? Object.values(err.errors).flat().join(' ')
          : '';
      setError(fieldMsg || err?.detail || 'Could not register salon.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section className="pt-28 pb-10 sm:pt-36 bg-forest text-ivory">
        <div className="mx-auto max-w-4xl px-4 sm:px-8">
          <SectionHeading
            eyebrow="SalonFlow Multi-Tenant SaaS"
            tone="light"
            title="Register Your Salon"
            subtitle="Launch your own branded booking page, live queue board, staff attendance QR, and P&L console on SalonFlow."
          />
        </div>
      </section>

      <section className="py-12 sm:py-16 bg-ivory min-h-[65vh]">
        <div className="mx-auto max-w-3xl px-4 sm:px-8">
          {createdSalon ? (
            <div className="rounded-[28px] bg-white border border-forest/12 p-8 sm:p-10 text-center space-y-5 shadow-md">
              <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-forest text-gold">
                <CheckCircle2 className="h-7 w-7" />
              </span>
              <h2 className="font-editorial text-4xl font-medium text-forest">
                {createdSalon.name} submitted!
              </h2>
              <p className="text-sm text-charcoal/75 max-w-md mx-auto">
                Your salon slug is <span className="font-mono font-semibold text-forest">/s/{createdSalon.slug}</span>.
                Status: <strong className="uppercase text-forest">{createdSalon.approval_status}</strong> — awaiting Super Admin approval before public booking goes live.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button to="/owner/dashboard" variant="primary" size="lg">
                  Open Owner Dashboard
                  <ArrowRight className="h-4 w-4 text-gold" />
                </Button>
                <Button to="/" variant="outline" size="lg">
                  Back to Home
                </Button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="rounded-[28px] bg-white border border-forest/12 p-6 sm:p-9 shadow-sm space-y-6"
            >
              {!isAuthenticated && (
                <div className="space-y-4 pb-6 border-b border-forest/10">
                  <h2 className="font-editorial text-2xl font-medium text-forest">
                    1. Owner Account
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Full Name *</label>
                      <input type="text" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Phone</label>
                      <input type="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Email *</label>
                      <input type="email" required value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Password (8+ chars) *</label>
                      <input type="password" required minLength={8} value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-gold" />
                  <h2 className="font-editorial text-2xl font-medium text-forest">
                    {isAuthenticated ? 'Salon Details' : '2. Salon Details'}
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Salon Name *</label>
                    <input type="text" required value={salonName} onChange={(e) => setSalonName(e.target.value)} placeholder="e.g. Crown & Blade Grooming" className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Custom URL Slug (Optional)</label>
                    <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="crown-and-blade" className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Timezone *</label>
                    <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm">
                      <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                      <option value="America/New_York">America/New_York (EST/EDT)</option>
                      <option value="Europe/London">Europe/London (GMT/BST)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">City</label>
                    <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Contact Phone</label>
                    <input type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Contact Email (Optional)</label>
                    <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="hello@yoursalon.com" className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-forest/80 mb-1">Street Address</label>
                    <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                  </div>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-950">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" variant="primary" size="lg" disabled={submitting} className="w-full min-h-[50px]">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin text-gold" /> : 'Submit Salon Registration'}
              </Button>

              {!isAuthenticated && (
                <p className="text-center text-xs text-charcoal/60">
                  Already have an account?{' '}
                  <Link to="/owner/login?next=/register-salon" className="font-semibold text-forest underline">
                    Sign in first
                  </Link>
                </p>
              )}
            </form>
          )}
        </div>
      </section>
    </>
  );
}
