import React, { useState } from "react";
import {
  calculateTwoStageEscrow,
  calculateContaminationPenalty,
  CONTAMINATION_PRESETS,
} from "@/utils/twoStageEscrow";

interface TwoStageEscrowCardProps {
  totalPayable: number;
  isWeightVerified: boolean;
  actualT?: number;
  expectedT?: number;
  isTippingApproved?: boolean;
  isContaminated?: boolean;
  penaltyDeductionRupees?: number;
  onApproveQuality?: () => void;
  onReportContamination?: (penaltyPct: number, reason: string, photoFile?: File) => void;
  isReceiver?: boolean;
  disabled?: boolean;
}

export const TwoStageEscrowCard: React.FC<TwoStageEscrowCardProps> = ({
  totalPayable,
  isWeightVerified,
  actualT,
  expectedT,
  isTippingApproved,
  isContaminated,
  penaltyDeductionRupees = 0,
  onApproveQuality,
  onReportContamination,
  isReceiver = true,
  disabled = false,
}) => {
  const escrow = calculateTwoStageEscrow(totalPayable);

  // Modal state for contamination reporting
  const [showModal, setShowModal] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState(CONTAMINATION_PRESETS[1]); // 30% mixed debris default
  const [customPenaltyPct, setCustomPenaltyPct] = useState(30);
  const [customReason, setCustomReason] = useState("");
  const [evidencePhoto, setEvidencePhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");

  const penaltyCalculation = calculateContaminationPenalty(
    escrow.milestoneBAmount,
    customPenaltyPct,
    customReason || selectedPreset.label
  );

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEvidencePhoto(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handlePresetSelect = (preset: typeof CONTAMINATION_PRESETS[0]) => {
    setSelectedPreset(preset);
    setCustomPenaltyPct(preset.penaltyPct);
    setCustomReason(preset.label);
  };

  const handleSubmitContamination = () => {
    if (onReportContamination) {
      onReportContamination(
        customPenaltyPct,
        customReason || selectedPreset.label,
        evidencePhoto || undefined
      );
    }
    setShowModal(false);
  };

  return (
    <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-50/50 via-white to-amber-50/30 p-5 shadow-xs dark:border-emerald-500/20 dark:from-emerald-950/20 dark:via-[#16271e] dark:to-steel-900/60">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3 dark:border-steel-800">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[#164b2d] text-white shadow-2xs dark:bg-emerald-600">
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <div>
            <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
              Two-Stage Anti-Fraud Escrow Release
            </h4>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Guaranteed protection against "Bait &amp; Switch" salvage scams
            </p>
          </div>
        </div>
        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
          Anti-Bait &amp; Switch Shield
        </span>
      </div>

      {/* Two-Stage Progress Split */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Milestone A: 30% Weight Verified */}
        <div
          className={`rounded-xl border p-3.5 transition-all ${
            isWeightVerified
              ? "border-emerald-300 bg-emerald-50/80 dark:border-emerald-800/80 dark:bg-emerald-950/30"
              : "border-gray-200 bg-gray-50/70 dark:border-steel-800 dark:bg-[#132219]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Stage 1 (30% Advance)
            </span>
            {isWeightVerified ? (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                ✓ Released
              </span>
            ) : (
              <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-steel-700 dark:text-gray-300">
                Pending Slip
              </span>
            )}
          </div>
          <p className="mt-1 font-archivo text-base sm:text-lg font-bold text-gray-900 dark:text-white">
            ₹{escrow.milestoneAAmount.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-300">
            <strong>Dharam Kanta Weight Verified:</strong> Released once Gross &amp; Tare slip confirms Net {actualT || expectedT || 12}t (±3%). Covers driver mobilization.
          </p>
        </div>

        {/* Milestone B: 70% Tipping Inspection */}
        <div
          className={`rounded-xl border p-3.5 transition-all ${
            isTippingApproved
              ? "border-emerald-300 bg-emerald-50/80 dark:border-emerald-800/80 dark:bg-emerald-950/30"
              : isContaminated
              ? "border-amber-300 bg-amber-50/80 dark:border-amber-800/80 dark:bg-amber-950/30"
              : "border-amber-200 bg-amber-50/40 dark:border-amber-900/40 dark:bg-[#19261c]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Stage 2 (70% Gate Hold)
            </span>
            {isTippingApproved ? (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                ✓ Approved &amp; Released
              </span>
            ) : isContaminated ? (
              <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                ⚠️ Penalty Deducted
              </span>
            ) : isWeightVerified ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200 animate-pulse">
                Awaiting Tipping Check
              </span>
            ) : (
              <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-steel-700 dark:text-gray-300">
                Locked in Escrow
              </span>
            )}
          </div>
          <p className="mt-1 font-archivo text-base sm:text-lg font-bold text-[#164b2d] dark:text-emerald-400">
            ₹{escrow.milestoneBAmount.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-300">
            <strong>Tipping &amp; Unloading Inspection:</strong> Released ONLY after truck dumps the load and supervisor verifies sub-surface layers have no mud or slag.
          </p>
        </div>
      </div>

      {/* Explainer Callout */}
      <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-gray-50/80 p-3 text-[11px] text-gray-600 border border-gray-200/60 dark:bg-steel-900/40 dark:border-steel-800 dark:text-gray-300">
        <span className="shrink-0 text-sm">💡</span>
        <div>
          <strong className="text-gray-800 dark:text-gray-200">Why Two-Stage Escrow?</strong> In Indian salvage markets, dishonest sellers put pristine straight rebar or dry rubble on top (first 1 foot), while the bottom 8 tonnes is soaked in mud or rusted wire to pump weighbridge tonnage. GreenLoop locks 70% until your yard dumps and verifies the core material.
        </div>
      </div>

      {/* Action Buttons for Yard Supervisor (Receiver) */}
      {isReceiver && isWeightVerified && !isTippingApproved && !isContaminated && (
        <div className="mt-4 pt-3 border-t border-gray-100 dark:border-steel-800 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
            Yard Supervisor Gate Actions:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="report-contamination-btn"
              onClick={() => setShowModal(true)}
              disabled={disabled}
              className="rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 px-3.5 py-2 text-xs font-bold shadow-2xs transition dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
            >
              ⚠️ Report Contamination / Bait &amp; Switch
            </button>

            <button
              type="button"
              id="approve-quality-btn"
              onClick={onApproveQuality}
              disabled={disabled}
              className="rounded-xl bg-[#164b2d] hover:bg-[#123e25] text-white px-4 py-2 text-xs font-bold shadow-sm transition dark:bg-[#1e5836] dark:hover:bg-[#266e44] cursor-pointer"
            >
              ✓ Quality Matches Listing (Release 70%)
            </button>
          </div>
        </div>
      )}

      {/* Contamination Outcome Banner */}
      {isContaminated && (
        <div className="mt-3.5 rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          <div className="flex items-center justify-between font-bold">
            <span>⚠️ Contamination Deduction Applied</span>
            <span>₹{penaltyDeductionRupees.toLocaleString("en-IN")} Refunded to Buyer</span>
          </div>
          <p className="mt-1 text-[11px] text-red-800 dark:text-red-300">
            Sub-surface quality penalty deducted from Gate Escrow before truck exited yard. Balance released to seller.
          </p>
        </div>
      )}

      {/* Contamination Reporting Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#16271e] border border-gray-200 dark:border-steel-800 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3 dark:border-steel-800">
              <div>
                <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                  Report Contamination / Bait &amp; Switch
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Auto-deduct penalty from the 70% Gate Escrow before driver exits
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ×
              </button>
            </div>

            {/* Presets Grid */}
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                Select Contamination Type:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CONTAMINATION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetSelect(preset)}
                    className={`rounded-xl border p-2.5 text-left text-xs transition cursor-pointer ${
                      selectedPreset.id === preset.id
                        ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 font-bold"
                        : "border-gray-200 bg-gray-50/50 hover:bg-gray-100 dark:border-steel-800 dark:bg-[#132219] text-gray-700 dark:text-gray-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{preset.label}</span>
                      <span className="rounded bg-amber-200/80 px-1.5 py-0.2 text-[10px] font-bold text-amber-900">
                        -{preset.penaltyPct}%
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] font-normal text-gray-500 dark:text-gray-400">
                      {preset.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Photo Evidence Upload */}
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                📸 Snap / Upload Photo Evidence (Bottom/Inner Layer):
              </label>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoSelect}
                className="text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#164b2d] file:text-white hover:file:bg-[#123e25]"
              />
              {photoPreview && (
                <div className="mt-2 rounded-xl overflow-hidden border border-gray-200 max-h-32 bg-gray-100">
                  <img src={photoPreview} alt="Contamination preview" className="max-h-32 w-full object-contain" />
                </div>
              )}
            </div>

            {/* Financial Penalty Breakdown Box */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-1 dark:border-amber-900/60 dark:bg-amber-950/30">
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Gate Escrow (70%):</span>
                <strong>₹{escrow.milestoneBAmount.toLocaleString("en-IN")}</strong>
              </div>
              <div className="flex justify-between text-red-700 dark:text-red-300 font-bold">
                <span>Penalty Deduction ({penaltyCalculation.penaltyPct}%):</span>
                <span>-₹{penaltyCalculation.penaltyAmount.toLocaleString("en-IN")} (Refund to Buyer)</span>
              </div>
              <div className="flex justify-between text-emerald-800 dark:text-emerald-300 font-bold pt-1 border-t border-amber-200 dark:border-amber-900/40">
                <span>Adjusted Net Release to Seller:</span>
                <span>₹{penaltyCalculation.releasedToSeller.toLocaleString("en-IN")}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-steel-800">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-steel-800"
              >
                Cancel
              </button>
              <button
                type="button"
                id="confirm-penalty-deduction-btn"
                onClick={handleSubmitContamination}
                className="rounded-xl bg-amber-700 hover:bg-amber-800 text-white px-4 py-2 text-xs font-bold shadow-sm transition"
              >
                🛡️ Deduct ₹{penaltyCalculation.penaltyAmount.toLocaleString("en-IN")} &amp; Settle Balance
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

