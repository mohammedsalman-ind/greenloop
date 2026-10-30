import React, { useState } from "react";
import {
  calculateRollingWindow,
  resolveGateQueueStatus,
  type GateStatusType,
  type YardGateQueueStatus,
  type RollingDeliveryWindow,
} from "@/utils/deliveryWindow";
import { evaluateDelhiCurfew, type DelhiCurfewEvaluation } from "@/utils/delhiMcdCurfew";

interface RollingDeliveryWindowCardProps {
  baseDate?: string | Date;
  initialQueueStatus?: Partial<YardGateQueueStatus>;
  isReceiver?: boolean;
  onUpdateQueueStatus?: (newStatus: YardGateQueueStatus) => void;
  destinationYardName?: string;
  vehicleType?: string;
  payloadTonnes?: number;
}

export const RollingDeliveryWindowCard: React.FC<RollingDeliveryWindowCardProps> = ({
  baseDate,
  initialQueueStatus,
  isReceiver = false,
  onUpdateQueueStatus,
  destinationYardName = "EcoCrete C&D Recycling Yard (Gate 2)",
  vehicleType = "10-wheeler",
  payloadTonnes,
}) => {
  const windowInfo: RollingDeliveryWindow = calculateRollingWindow(baseDate, 48);
  const curfewInfo: DelhiCurfewEvaluation = evaluateDelhiCurfew({
    destination: destinationYardName,
    vehicleType,
    payloadTonnes,
    targetDateOrTime: baseDate,
  });

  const [queueStatus, setQueueStatus] = useState<YardGateQueueStatus>(
    resolveGateQueueStatus(initialQueueStatus)
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSetStatus = (type: GateStatusType) => {
    setIsUpdating(true);
    const updated = resolveGateQueueStatus({ status: type });
    setQueueStatus(updated);
    if (onUpdateQueueStatus) {
      onUpdateQueueStatus(updated);
    }
    setFeedback(`Gate status updated to: ${updated.label}`);
    setTimeout(() => setFeedback(null), 3000);
    setIsUpdating(false);
  };

  const statusBg =
    queueStatus.status === "clear"
      ? "bg-emerald-50 border-emerald-300 text-emerald-950 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
      : queueStatus.status === "busy"
      ? "bg-amber-50 border-amber-300 text-amber-950 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200"
      : "bg-red-50 border-red-300 text-red-950 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200";

  return (
    <div className="rounded-2xl border border-gray-200/90 bg-white p-4.5 sm:p-5 shadow-xs dark:border-steel-800 dark:bg-[#16271e] space-y-4">
      {/* Header: Rolling 48-Hour Window */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-gray-100 pb-3 dark:border-steel-800">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[#164b2d] text-white shadow-2xs dark:bg-emerald-600 font-bold text-xs">
            48H
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                Rolling 48-Hour Delivery Window
              </h4>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Expressway Jam Protection
              </span>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              No rigid hourly slots. Heavy dumpers never expire due to highway jams.
            </p>
          </div>
        </div>

        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-steel-800 px-2.5 py-1 rounded-lg font-mono">
          {destinationYardName}
        </span>
      </div>

      {/* Target Delivery Window Timeline Row */}
      <div className="rounded-xl border border-gray-100 bg-[#f9faf8] p-3.5 dark:border-steel-800 dark:bg-[#132219]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400 block">
              Flexible Target Intake Window
            </span>
            <p className="font-archivo text-sm sm:text-base font-bold text-[#164b2d] dark:text-emerald-400 mt-0.5">
              {windowInfo.windowLabel}
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 leading-snug">
              {windowInfo.nightTippingAdvice}
            </p>
          </div>

          <div className="sm:text-right shrink-0">
            <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-900 dark:bg-blue-950 dark:text-blue-300 inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-blue-600 animate-pulse" />
              <span>{windowInfo.hoursRemaining} Hours Active</span>
            </span>
            <p className="text-[10px] text-gray-500 mt-1">24x7 Night Tipping Allowed</p>
          </div>
        </div>
      </div>

      {/* Delhi MCD Curfew & No-Entry Engine Status Banner */}
      {curfewInfo.isDelhiMcdDestination && (
        <div
          className={`rounded-xl border p-3.5 transition-all ${
            curfewInfo.isDaytimeBanActive
              ? "border-amber-300 bg-amber-50/90 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
              : "border-indigo-200 bg-indigo-50/70 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-200"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="text-xl shrink-0">{curfewInfo.badgeEmoji}</span>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-archivo text-xs sm:text-sm font-bold">
                    {curfewInfo.statusLabel}
                  </span>
                  <span className="rounded bg-black/10 dark:bg-white/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wider">
                    DELHI MCD / TRAFFIC POLICE
                  </span>
                </div>
                <p className="text-[11px] mt-0.5 opacity-90 leading-relaxed">
                  {curfewInfo.recommendation}
                </p>
                {curfewInfo.isDaytimeBanActive && (
                  <p className="text-[10px] font-semibold text-amber-800 dark:text-amber-300 mt-1">
                    💡 Daytime Exemption: Switch to {curfewInfo.allowedVehicleAlternative} for legal daytime movement in Delhi.
                  </p>
                )}
              </div>
            </div>

            {curfewInfo.ecc.isApplicable && (
              <div className="sm:text-right shrink-0 border-t sm:border-t-0 sm:border-l border-amber-200/60 sm:pl-3 pt-2 sm:pt-0 dark:border-amber-800/40">
                <span className="text-[10px] font-bold opacity-75 block">Delhi Border Green Cess (ECC):</span>
                <span className="font-archivo text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
                  ₹{curfewInfo.ecc.eccTaxRupees.toLocaleString("en-IN")} Pre-cleared
                </span>
                <p className="text-[9px] text-gray-500 dark:text-gray-400">Border Checkpoint Pre-paid</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Yard Gate Queue Status Card */}
      <div className={`rounded-xl border p-3.5 transition-all ${statusBg}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <span className="text-2xl shrink-0">{queueStatus.badgeEmoji}</span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-archivo text-xs sm:text-sm font-bold tracking-tight">
                  {queueStatus.label}
                </span>
                <span className="rounded-md bg-white/70 px-1.5 py-0.5 text-[9px] font-bold dark:bg-black/30">
                  LIVE YARD TELEMETRY
                </span>
              </div>
              <p className="text-[11px] opacity-90 mt-0.5">
                {queueStatus.advice}
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <span className="text-[10px] font-bold opacity-75 block">Estimated Turnaround:</span>
            <span className="font-archivo text-base font-extrabold">
              {queueStatus.estimatedWaitMinutes === 0 ? "0 mins (Instant Unload)" : `~${queueStatus.estimatedWaitMinutes} mins`}
            </span>
          </div>
        </div>
      </div>

      {/* Receiver / Yard Supervisor 1-Tap Queue Controls */}
      {isReceiver && (
        <div className="pt-2 border-t border-gray-100 dark:border-steel-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs">
            <span className="font-semibold text-gray-700 dark:text-gray-300">
              Yard Gatekeeper / Supervisor Controls:
            </span>
            {feedback && <span className="ms-2 text-emerald-600 font-bold">{feedback}</span>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              id="set-gate-clear-btn"
              disabled={isUpdating || queueStatus.status === "clear"}
              onClick={() => handleSetStatus("clear")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                queueStatus.status === "clear"
                  ? "bg-emerald-600 text-white"
                  : "border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
              }`}
            >
              🟢 Set Clear (0 trucks)
            </button>

            <button
              type="button"
              id="set-gate-busy-btn"
              disabled={isUpdating || queueStatus.status === "busy"}
              onClick={() => handleSetStatus("busy")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                queueStatus.status === "busy"
                  ? "bg-amber-600 text-white"
                  : "border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
              }`}
            >
              🟡 Set Busy (3 trucks, ~40m)
            </button>

            <button
              type="button"
              id="set-gate-congested-btn"
              disabled={isUpdating || queueStatus.status === "congested"}
              onClick={() => handleSetStatus("congested")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                queueStatus.status === "congested"
                  ? "bg-red-600 text-white"
                  : "border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
              }`}
            >
              🔴 Set High Queue (~85m)
            </button>
          </div>
        </div>
      )}

      {/* Highway Traffic Jam Protection Explainer */}
      <div className="flex items-start gap-2 rounded-xl bg-gray-50/70 p-2.5 text-[11px] text-gray-500 border border-gray-200/50 dark:bg-steel-900/30 dark:border-steel-800 dark:text-gray-400">
        <span className="text-xs shrink-0">🚛</span>
        <span>
          <strong>Expressway Jam Protection:</strong> In Delhi-NCR, heavy trucks face sudden jams on the Delhi-Meerut Expressway or Western Peripheral Expressway (WPE). GreenLoop replaces rigid hour slots with 48-hour rolling windows so your booking never cancels or expires en route.
        </span>
      </div>
    </div>
  );
};
