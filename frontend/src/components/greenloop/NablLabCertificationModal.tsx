import { useState } from 'react';
import type { MaterialPassport } from '@shared/domain/types';
import {
  NABL_PARTNER_LABS,
  type NablPartnerLab,
  calculateNablValuationUplift,
  type NablLabCertificate,
} from '@/utils/nablLabCertification';
import { api } from '@/lib/api';

interface NablLabCertificationModalProps {
  material: MaterialPassport;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedCert: NablLabCertificate) => void;
}

export default function NablLabCertificationModal({
  material,
  isOpen,
  onClose,
  onSuccess,
}: NablLabCertificationModalProps) {
  const [selectedLabId, setSelectedLabId] = useState<string>('shriram-institute');
  const [siteAddress, setSiteAddress] = useState<string>(material.surveyNotes || 'Demolition Site Yard, Okhla Phase 3, New Delhi');
  const [contactPhone, setContactPhone] = useState<string>('+91 98112 44781');
  const [pickupDate, setPickupDate] = useState<string>(
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string>('');

  if (!isOpen) return null;

  const isSteel = (material.type || '').toLowerCase() === 'steel';
  const selectedLab = NABL_PARTNER_LABS.find((l) => l.id === selectedLabId) || NABL_PARTNER_LABS[0];
  const valuation = calculateNablValuationUplift({
    type: material.type,
    name: material.name,
    quantityT: material.quantityT,
    pricePerT: material.pricePerT,
  });

  const handleRequestPickup = async () => {
    setIsSubmitting(true);
    setError('');
    try {
      const res = await api<{ success: boolean; certification: NablLabCertificate; message: string }>(
        '/lab-test/request-pickup',
        'POST',
        {
          materialId: material.id,
          labId: selectedLabId,
          siteLocation: siteAddress,
          siteContactPhone: contactPhone,
          preferredPickupDate: pickupDate,
        }
      );
      if (res?.certification) {
        onSuccess(res.certification);
        onClose();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to schedule lab pickup.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInstantDemoCertification = async () => {
    setIsSubmitting(true);
    setError('');
    try {
      const res = await api<{ success: boolean; certification: NablLabCertificate; message: string }>(
        '/lab-test/complete-demo',
        'POST',
        {
          materialId: material.id,
          labId: selectedLabId,
        }
      );
      if (res?.certification) {
        onSuccess(res.certification);
        onClose();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to issue instant certification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-3xl border border-steel-200 bg-white p-6 shadow-2xl dark:border-steel-800 dark:bg-steel-900 my-8">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-steel-100 pb-4 dark:border-steel-800">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-[#164b2d] text-white shadow-sm text-lg font-bold">
              🧪
            </span>
            <div>
              <h3 className="font-archivo text-base font-bold text-ink-900 dark:text-white">
                1-Click NABL Lab Sample Pickup &amp; IS Certification
              </h3>
              <p className="text-xs text-steel-500 dark:text-steel-400">
                Partnered with {selectedLab.name} ({selectedLab.accreditationNo})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-steel-400 hover:bg-steel-100 dark:hover:bg-steel-800"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/20 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-4">
          {/* Statutory Liability Context */}
          <div className="rounded-2xl border border-amber-500/20 bg-amber-50/60 p-3.5 text-xs text-amber-950 dark:bg-amber-950/20 dark:text-amber-200">
            <p className="font-semibold mb-1">⚖️ Structural Engineering Liability (IS 456 / IS 1786):</p>
            <p className="text-[11px] leading-relaxed">
              If a consulting engineer uses unverified rebar and the slab cracks, their engineering license is cancelled and they can be arrested for criminal negligence under Section 304A IPC / Section 106 BNS. For <strong>₹800</strong>, a lab technician takes 3 rebar cut pieces, verifies tensile/bendability, and attaches an official NABL certificate!
            </p>
          </div>

          {/* Step 1: Select NABL Lab */}
          <div>
            <label className="block text-xs font-bold text-ink-900 dark:text-white mb-2">
              1. Select NABL-Accredited Civil Testing Laboratory:
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {NABL_PARTNER_LABS.map((lab: NablPartnerLab) => {
                const isSelected = selectedLabId === lab.id;
                return (
                  <button
                    key={lab.id}
                    type="button"
                    onClick={() => setSelectedLabId(lab.id)}
                    className={`flex flex-col text-left p-3 rounded-2xl border transition ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/50 shadow-xs dark:border-emerald-500 dark:bg-emerald-950/30'
                        : 'border-steel-200 hover:border-steel-300 dark:border-steel-800 dark:hover:border-steel-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-archivo text-xs font-bold text-ink-900 dark:text-white truncate">
                        {lab.city} Lab
                      </span>
                      {isSelected && <span className="text-emerald-600 font-bold text-xs">✓</span>}
                    </div>
                    <span className="text-[11px] font-semibold text-steel-800 dark:text-steel-200 truncate">
                      {lab.name}
                    </span>
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium mt-0.5">
                      {lab.accreditationNo}
                    </span>
                    <span className="text-[9px] text-steel-500 dark:text-steel-400 mt-1">
                      Turnaround: {lab.turnaroundDays} business days
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Sampling Protocol & Standard */}
          <div className="rounded-2xl border border-steel-200/80 bg-steel-50/60 p-3.5 text-xs dark:border-steel-800 dark:bg-steel-900/40">
            <p className="font-bold text-ink-900 dark:text-white mb-1.5">
              2. On-Site Sample Collection Protocol:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-steel-600 dark:text-steel-300 text-[11px]">
              <div>
                <strong>Sample Required:</strong> {isSteel ? '3 x 1000mm Rebar cut pieces' : '10kg representative aggregate sample'}
              </div>
              <div>
                <strong>Governing Code:</strong> {isSteel ? 'IS 1786:2008 Grade Fe-500D' : 'IS 383:2016 Coarse RCA'}
              </div>
              <div>
                <strong>Tests Run:</strong> 0.2% Proof Stress, Tensile Ratio, 180° Bend, Chemistry
              </div>
              <div>
                <strong>Chain of Custody:</strong> Tamper-evident barcode attached at site
              </div>
            </div>
          </div>

          {/* Step 3: Site Address & Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="sm:col-span-1">
              <label className="block font-semibold text-ink-900 dark:text-white mb-1">
                Demolition Site Address:
              </label>
              <input
                type="text"
                value={siteAddress}
                onChange={(e) => setSiteAddress(e.target.value)}
                className="w-full rounded-xl border border-steel-200 px-3 py-2 text-xs text-ink-900 dark:border-steel-700 dark:bg-steel-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-ink-900 dark:text-white mb-1">
                Site Contact Phone:
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full rounded-xl border border-steel-200 px-3 py-2 text-xs text-ink-900 dark:border-steel-700 dark:bg-steel-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-ink-900 dark:text-white mb-1">
                Pickup Date:
              </label>
              <input
                type="date"
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full rounded-xl border border-steel-200 px-3 py-2 text-xs text-ink-900 dark:border-steel-700 dark:bg-steel-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Valuation Uplift Summary */}
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-950 dark:text-emerald-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold">Financial Return:</span> ₹800 test unlocks{' '}
                <strong>+₹{valuation.valueUpliftPerT.toLocaleString('en-IN')}/t</strong> premium.
              </div>
              <div className="font-bold text-emerald-800 dark:text-emerald-300">
                Net Profit on {material.quantityT}t lot: +₹{valuation.totalLotUpliftRupees.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-steel-100 pt-4 dark:border-steel-800">
          <button
            type="button"
            onClick={handleInstantDemoCertification}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
          >
            <span>⚡</span>
            <span>Simulate Immediate Test &amp; Issue Certificate (Demo)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-steel-200 px-4 py-2 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:text-steel-300 dark:hover:bg-steel-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleRequestPickup}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-[#164b2d] px-5 py-2 text-xs font-bold text-white shadow-md transition hover:from-emerald-500 hover:to-[#22633e] disabled:opacity-50"
            >
              <span>🔬</span>
              <span>{isSubmitting ? 'Booking Lab Tech...' : 'Confirm Lab Pickup (₹800)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
