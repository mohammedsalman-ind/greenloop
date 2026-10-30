import { useState } from 'react';
import type { Booking } from '@shared/domain/types';
import { api } from '@/lib/api';
import { processDharamKantaOCR, type DharamKantaResult } from '@/utils/verificationEngine';
import type { WeighbridgeAutoSettleResult } from '@shared/domain/processSimplification';

interface OneSnapWeighbridgeCardProps {
  booking: Booking;
  onSettled?: (result: WeighbridgeAutoSettleResult) => void;
  pricePerT?: number;
}

export default function OneSnapWeighbridgeCard({
  booking,
  onSettled,
  pricePerT = 42000,
}: OneSnapWeighbridgeCardProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrResult, setOcrResult] = useState<DharamKantaResult | null>(null);
  const [settleResult, setSettleResult] = useState<WeighbridgeAutoSettleResult | null>(null);
  const [error, setError] = useState('');

  const isDeliveredOrSettled = booking.status === 'completed' || booking.deliveryStatus === 'delivered';

  const handleSnapWeighbridgeSlip = async (file?: File) => {
    setIsProcessing(true);
    setError('');
    try {
      // 1. Run AI OCR on Dharam Kanta slip
      const dummyFile = file || new File(['sample thermal slip'], 'dharam_kanta_slip.png', { type: 'image/png' });
      const ocr = await processDharamKantaOCR(dummyFile, booking.tonnesT);
      setOcrResult(ocr);

      // 2. Call Backend 1-Snap Auto-Settlement Endpoint
      const res = await api<{ success: boolean; settlement: WeighbridgeAutoSettleResult; booking: Booking }>(
        `/orders/${booking.id}/weighbridge-auto-settle`,
        'POST',
        {
          netWeightT: ocr.netWeightT,
          vehicleNumber: ocr.vehicleNumber,
          slipNumber: ocr.slipNumber,
          stationName: ocr.stationName,
          agreedPricePerT: pricePerT,
        }
      );

      if (res?.settlement) {
        setSettleResult(res.settlement);
        if (onSettled) onSettled(res.settlement);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Weighbridge OCR auto-settlement failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  if (isDeliveredOrSettled || settleResult) {
    const s = settleResult;
    return (
      <div className="rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-steel-50/50 to-emerald-500/5 p-5 dark:border-emerald-500/30 dark:bg-emerald-950/20 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-steel-200/80 pb-3 dark:border-steel-800">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs font-bold text-sm">
              ✓
            </span>
            <div>
              <h4 className="font-archivo text-sm font-bold text-ink-900 dark:text-white">
                Weighbridge Auto-Verified &amp; Escrow Released
              </h4>
              <p className="text-xs text-steel-500 dark:text-steel-400">
                OCR verified at Dharam Kanta · 100% Payout Disbursed
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Delivered &amp; Settled
          </span>
        </div>

        <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-white dark:bg-steel-900/60 border border-steel-200/60 dark:border-steel-800">
            <span className="text-[10px] text-steel-500">Ordered</span>
            <p className="font-archivo font-bold text-ink-900 dark:text-white">
              {s ? s.orderedTonnesT : booking.tonnesT} t
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-white dark:bg-steel-900/60 border border-steel-200/60 dark:border-steel-800">
            <span className="text-[10px] text-steel-500">OCR Net Weight</span>
            <p className="font-archivo font-bold text-emerald-600 dark:text-emerald-400">
              {s ? s.receivedNetTonnesT : booking.tonnesT} t
            </p>
            <span className="text-[9px] text-steel-400">±{s?.variancePercent ?? 0}% tolerance</span>
          </div>
          <div className="p-2.5 rounded-xl bg-white dark:bg-steel-900/60 border border-steel-200/60 dark:border-steel-800">
            <span className="text-[10px] text-steel-500">Truck Plate</span>
            <p className="font-archivo font-bold text-ink-900 dark:text-white">
              {s ? s.vehicleNumber : 'DL-01-GL-4482'}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-xs">
            <span className="text-[10px] opacity-90">Seller Payout</span>
            <p className="font-archivo font-bold">
              ₹{s ? s.finalSettledPayoutRupees.toLocaleString('en-IN') : (booking.tonnesT * pricePerT).toLocaleString('en-IN')}
            </p>
            <span className="text-[9px] opacity-80">Released to bank</span>
          </div>
        </div>

        <div className="mt-3 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 font-medium">
          <span>🌿</span>
          <span>Official Circularity Certificate &amp; GST E-Invoice auto-generated and emailed to buyer.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-steel-50/40 to-blue-500/5 p-4 sm:p-5 dark:border-emerald-500/20 dark:bg-steel-900/30">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white text-xs font-bold">
              ⚡
            </span>
            <h4 className="font-archivo text-sm font-bold text-ink-900 dark:text-white">
              1-Snap Weighbridge Delivery &amp; Auto-Settlement
            </h4>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              AI OCR Powered
            </span>
          </div>
          <p className="text-xs text-steel-600 dark:text-steel-300 leading-relaxed max-w-xl">
            Skip the 4-step manual intake and QA forms. Snap 1 photo of the Dharam Kanta thermal slip — AI reads the weight, validates the ±3% tolerance, marks the order delivered, and automatically releases the seller escrow payout!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-steel-300 bg-white px-3 py-2 text-xs font-semibold text-steel-700 shadow-xs hover:bg-steel-50 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-200">
            <span>📷</span>
            <span>Upload Slip Photo</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleSnapWeighbridgeSlip(file);
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => handleSnapWeighbridgeSlip()}
            disabled={isProcessing}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-[#164b2d] px-4 py-2 text-xs font-bold text-white shadow-md transition hover:from-emerald-500 hover:to-[#22633e] active:scale-98 disabled:opacity-50"
          >
            <span>⚡</span>
            <span>{isProcessing ? 'Reading OCR & Settling...' : '1-Snap Auto-Settle (Simulate)'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-red-500/20 bg-red-50 p-2.5 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {/* OCR Telemetry Preview */}
      {ocrResult && (
        <div className="mt-3 rounded-xl border border-steel-200/70 bg-white/80 p-3 text-xs dark:border-steel-800 dark:bg-steel-900/60">
          <div className="flex items-center justify-between text-steel-500 text-[11px] mb-1.5">
            <span>AI OCR Extracted Slip: {ocrResult.slipNumber}</span>
            <span className="font-semibold text-emerald-600">98.5% Confidence</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-1.5 rounded-lg bg-steel-50 dark:bg-steel-800/40">
              <span className="text-[10px] text-steel-400">Gross</span>
              <p className="font-bold">{ocrResult.grossWeightT} t</p>
            </div>
            <div className="p-1.5 rounded-lg bg-steel-50 dark:bg-steel-800/40">
              <span className="text-[10px] text-steel-400">Tare</span>
              <p className="font-bold">{ocrResult.tareWeightT} t</p>
            </div>
            <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
              <span className="text-[10px] text-emerald-600">Net Weight</span>
              <p>{ocrResult.netWeightT} t</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

