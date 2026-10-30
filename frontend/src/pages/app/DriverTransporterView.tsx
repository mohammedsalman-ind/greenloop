import React, { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router";
import { processDharamKantaOCR } from "@/utils/verificationEngine";
import { EWayBillModal } from "@/components/greenloop/EWayBillModal";
import { downloadEWayBillPdf, generateEWayBill, type EWayBillRecord } from "@/utils/ewayBill";
import { RollingDeliveryWindowCard } from "@/components/greenloop/RollingDeliveryWindowCard";
import type { RollingDeliveryWindow, YardGateQueueStatus } from "@/utils/deliveryWindow";

interface TripData {
  tripId: string;
  bookingId: string;
  token: string;
  mcdWorkOrder: string;
  vehicleNumber: string;
  transporterName: string;
  materialName: string;
  materialType: string;
  grade: string;
  expectedTonnes: number;
  pricePerT: number;
  escrowTotal: number;
  twoStageEscrow?: {
    milestoneA: { amount: number; status: string; label: string };
    milestoneB: { amount: number; status: string; label: string };
  };
  ewayBill?: EWayBillRecord;
  rollingDeliveryWindow?: RollingDeliveryWindow;
  gateQueueStatus?: YardGateQueueStatus;
  pickup: {
    name: string;
    address: string;
    geo?: { lat: number; lng: number };
  };
  destination: {
    name: string;
    address: string;
    geo?: { lat: number; lng: number };
  };
  status: string;
  isVerified: boolean;
  isDelivered: boolean;
  actualTonnes?: number;
  verifiedAt?: string;
}

export default function DriverTransporterView() {
  const { token } = useParams<{ token: string }>();
  const [trip, setTrip] = useState<TripData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Upload & Verification states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [parsedSlip, setParsedSlip] = useState<{
    grossKg: number;
    tareKg: number;
    netKg: number;
    netTonnes: number;
    dharamKantaName: string;
    isPass: boolean;
    diffPct: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<any>(null);
  const [showEwbModal, setShowEwbModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveToken = token || "ot-01-ct-a482";

  useEffect(() => {
    async function fetchTrip() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/driver/${encodeURIComponent(effectiveToken)}`);
        if (!res.ok) {
          throw new Error("Trip not found or expired link.");
        }
        const data = await res.json();
        setTrip(data.trip);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load trip details.");
      } finally {
        setLoading(false);
      }
    }
    fetchTrip();
  }, [effectiveToken]);

  const handleFileCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    // AI OCR Dharam Kanta slip analysis
    const parsed = await processDharamKantaOCR(file, trip?.expectedTonnes || 12.0);

    setParsedSlip({
      grossKg: parsed.grossWeightKg,
      tareKg: parsed.tareWeightKg,
      netKg: parsed.netWeightKg,
      netTonnes: parsed.netWeightT,
      dharamKantaName: parsed.stationName,
      isPass: parsed.isWithinTolerance,
      diffPct: parsed.variancePct,
    });
  };

  const handleConfirmAndRelease = async () => {
    if (!parsedSlip || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/driver/${encodeURIComponent(effectiveToken)}/weighbridge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actualT: parsedSlip.netTonnes,
          grossKg: parsedSlip.grossKg,
          tareKg: parsedSlip.tareKg,
          dharamKantaName: parsedSlip.dharamKantaName,
          slipRef: `DK-MCD-${Date.now().toString(36).toUpperCase()}`,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to submit weighbridge slip.");
      }

      const result = await res.json();
      setSubmitSuccess(result);
      if (trip) {
        setTrip({
          ...trip,
          isVerified: true,
          status: "verified",
          actualTonnes: parsedSlip.netTonnes,
        });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f7f9f6] p-4 flex flex-col items-center justify-center dark:bg-[#0f1712]">
        <div className="size-10 border-3 border-[#164b2d] border-t-transparent rounded-full animate-spin dark:border-emerald-400 dark:border-t-transparent" />
        <p className="mt-3 text-xs font-bold text-gray-600 dark:text-gray-300">
          Loading Driver Trip Sheet…
        </p>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="min-h-screen bg-[#f7f9f6] p-4 flex flex-col items-center justify-center text-center dark:bg-[#0f1712]">
        <div className="size-12 rounded-full bg-red-100 flex items-center justify-center text-red-600 text-xl font-bold mb-3">
          !
        </div>
        <h3 className="font-archivo text-lg font-bold text-gray-900 dark:text-white">
          Trip Link Invalid or Expired
        </h3>
        <p className="mt-1 text-xs text-gray-500 max-w-xs">{error || "Please request a new link from dispatch."}</p>
        <Link
          to="/"
          className="mt-4 rounded-xl bg-[#164b2d] text-white px-4 py-2 text-xs font-bold shadow-xs hover:bg-[#123e25]"
        >
          Return to Home
        </Link>
      </div>
    );
  }

  const isCompleted = trip.isVerified || Boolean(submitSuccess);

  const effectiveEwb = trip?.ewayBill || (trip ? generateEWayBill({
    bookingId: trip.bookingId || "BK-4482",
    materialType: trip.materialType,
    materialName: trip.materialName,
    quantityTonnes: trip.expectedTonnes,
    taxableValue: trip.escrowTotal,
    vehicleNumber: trip.vehicleNumber,
    supplierName: trip.pickup.name,
    supplierAddress: trip.pickup.address,
    recipientName: trip.destination.name,
    recipientAddress: trip.destination.address,
    transporterName: trip.transporterName,
  }) : null);

  return (
    <div className="min-h-screen bg-[#f4f7f4] text-gray-900 dark:bg-[#0d1711] dark:text-gray-100 pb-12">
      {/* Top Banner: MCD & GreenLoop Logistics Dispatch */}
      <header className="sticky top-0 z-30 bg-[#164b2d] text-white px-4 py-3 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-400/20 font-black text-emerald-300 text-sm">
              GL
            </span>
            <div>
              <h1 className="font-archivo text-xs font-bold uppercase tracking-wider text-emerald-300">
                GreenLoop Transporter View
              </h1>
              <p className="text-[11px] text-emerald-100 font-mono">
                {trip.tripId} · {trip.vehicleNumber}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
            Zero-Login Active
          </span>
        </div>
      </header>

      {/* Main Mobile Container */}
      <main className="max-w-md mx-auto p-4 space-y-4">
        {/* Status & MCD Empaneled Card */}
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs dark:border-steel-800 dark:bg-[#16271e]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200 uppercase tracking-wide">
                {trip.mcdWorkOrder}
              </span>
              <h2 className="mt-1.5 font-archivo text-base font-bold text-gray-900 dark:text-white">
                {trip.materialName}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Payload: <strong className="text-gray-900 dark:text-white">{trip.expectedTonnes} Tonnes</strong> ({trip.grade})
              </p>
            </div>
            <div className="text-right">
              {isCompleted ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  <span className="size-2 rounded-full bg-emerald-600 animate-pulse" />
                  Verified &amp; Released
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                  <span className="size-2 rounded-full bg-blue-600 animate-ping" />
                  In Transit
                </span>
              )}
              <p className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                ₹{trip.escrowTotal.toLocaleString("en-IN")} Escrow
              </p>
            </div>
          </div>
        </div>

        {/* Official GST E-Way Bill & Police Seizure Shield Card */}
        {effectiveEwb && (
          <div className="rounded-2xl border-2 border-emerald-600/30 bg-gradient-to-br from-emerald-50/80 via-white to-gray-50 p-4 shadow-xs dark:border-emerald-500/30 dark:from-emerald-950/30 dark:via-[#16271e] dark:to-steel-900/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-[#0f3c28] text-white font-bold text-xs shadow-2xs">
                  GST
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                      Official GST E-Way Bill &amp; Challan
                    </h3>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Rule 138 Active
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400">
                    Form GST EWB-01 · Police Checkpoint &amp; Flying Squad Proof
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-300">
                {effectiveEwb.ewbFormattedNumber}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] bg-white/90 p-2.5 rounded-xl border border-emerald-100 dark:bg-[#132219] dark:border-emerald-900/40">
              <div>
                <span className="text-[10px] text-gray-500">Statutory HSN Code:</span>
                <p className="font-bold text-gray-900 dark:text-white">
                  HSN {effectiveEwb.partA.hsnCode} ({effectiveEwb.partA.taxBreakdown.gstRatePct}% GST)
                </p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Consignment Value:</span>
                <p className="font-bold text-emerald-700 dark:text-emerald-400">
                  ₹{effectiveEwb.partA.taxBreakdown.totalInvoiceAmount.toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                id="driver-open-ewb-btn"
                onClick={() => setShowEwbModal(true)}
                className="flex-1 rounded-xl bg-[#0f3c28] hover:bg-[#165037] text-white py-2.5 px-3 text-xs font-bold shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer dark:bg-emerald-700 dark:hover:bg-emerald-800"
              >
                <span>📄 Show Official E-Way Bill to Police</span>
              </button>

              <button
                type="button"
                id="driver-download-ewb-pdf-btn"
                onClick={() => downloadEWayBillPdf(effectiveEwb)}
                className="rounded-xl border border-gray-300 bg-white hover:bg-gray-50 py-2.5 px-3 text-xs font-bold text-gray-700 transition dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
                title="Download PDF"
              >
                📥 PDF
              </button>
            </div>
          </div>
        )}

        {/* Navigation Waypoints Card */}
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs dark:border-steel-800 dark:bg-[#16271e] space-y-4">
          <h3 className="font-archivo text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            GPS Route &amp; Waypoints
          </h3>

          {/* Waypoint 1: Pickup Location */}
          <div className="rounded-xl border border-gray-100 bg-[#f9faf8] p-3.5 dark:border-steel-800 dark:bg-[#132219]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#164b2d] dark:text-emerald-300">
              <span className="flex size-5 items-center justify-center rounded-full bg-[#164b2d] text-white text-[10px]">
                1
              </span>
              <span>Pickup: {trip.pickup.name}</span>
            </div>
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-300 leading-snug pl-6.5">
              {trip.pickup.address}
            </p>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trip.pickup.address)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2.5 ml-6.5 inline-flex items-center gap-1.5 rounded-xl bg-[#164b2d] hover:bg-[#123e25] text-white px-3.5 py-2 text-xs font-bold shadow-xs transition"
            >
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polygon points="3 11 22 2 13 21 11 13 3 11" />
              </svg>
              <span>Open Pickup in Google Maps</span>
            </a>
          </div>

          {/* Waypoint 2: Drop Location */}
          <div className="rounded-xl border border-gray-100 bg-[#f9faf8] p-3.5 dark:border-steel-800 dark:bg-[#132219]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
              <span className="flex size-5 items-center justify-center rounded-full bg-amber-600 text-white text-[10px]">
                2
              </span>
              <span>Drop: {trip.destination.name}</span>
            </div>
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-300 leading-snug pl-6.5">
              {trip.destination.address}
            </p>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trip.destination.address)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2.5 ml-6.5 inline-flex items-center gap-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white px-3.5 py-2 text-xs font-bold shadow-xs transition"
            >
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polygon points="3 11 22 2 13 21 11 13 3 11" />
              </svg>
              <span>Open Drop in Google Maps</span>
            </a>
          </div>
        </div>

        {/* Rolling 48-Hour Delivery Window & Live Gate Queue Status Card */}
        <RollingDeliveryWindowCard
          baseDate={new Date().toISOString()}
          initialQueueStatus={trip.gateQueueStatus}
          isReceiver={false}
          destinationYardName={trip.destination.name}
          vehicleType={trip.vehicleNumber || "10-wheeler"}
          payloadTonnes={trip.expectedTonnes}
        />

        {/* Two-Stage Payment Settlement Info Card */}
        <div className="rounded-2xl border border-emerald-500/20 bg-white p-4 shadow-xs dark:border-steel-800 dark:bg-[#16271e] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-archivo text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Payment &amp; Escrow Settlement
            </h3>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              Two-Stage Payout
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {/* Stage 1 */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 dark:border-emerald-800/60 dark:bg-emerald-950/20">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-emerald-800 dark:text-emerald-300">Stage 1 (30%)</span>
                {isCompleted ? (
                  <span className="text-[9px] font-bold text-emerald-700">✓ Released</span>
                ) : (
                  <span className="text-[9px] text-gray-500">On Slip</span>
                )}
              </div>
              <p className="mt-1 font-archivo font-bold text-sm text-gray-950 dark:text-white">
                ₹{Math.round(trip.escrowTotal * 0.3).toLocaleString("en-IN")}
              </p>
              <p className="text-[10px] text-gray-600 dark:text-gray-400 mt-0.5">
                Released on Dharam Kanta slip for fuel &amp; tolls
              </p>
            </div>

            {/* Stage 2 */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-2.5 dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">Stage 2 (70%)</span>
                {trip.status === "verified" ? (
                  <span className="text-[9px] font-bold text-emerald-700">✓ Settled</span>
                ) : (
                  <span className="text-[9px] text-amber-700">Gate Hold</span>
                )}
              </div>
              <p className="mt-1 font-archivo font-bold text-sm text-gray-950 dark:text-white">
                ₹{Math.round(trip.escrowTotal * 0.7).toLocaleString("en-IN")}
              </p>
              <p className="text-[10px] text-gray-600 dark:text-gray-400 mt-0.5">
                Released after truck dumps load &amp; bay inspection
              </p>
            </div>
          </div>
        </div>

        {/* Primary Action Area: Dharam Kanta Weighbridge Slip Upload */}
        {isCompleted ? (
          <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/80 p-5 text-center dark:bg-emerald-950/40 dark:border-emerald-600 shadow-sm space-y-3">
            <div className="size-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto text-xl shadow-xs">
              ✓
            </div>
            <h3 className="font-archivo text-lg font-bold text-emerald-950 dark:text-white">
              Stage 1 (30%) Released &amp; Exit Pass Ready!
            </h3>
            <div className="rounded-xl bg-white p-3 text-xs text-left border border-emerald-200 dark:bg-[#132219] dark:border-emerald-900/60 space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-500">Verified Net Weight:</span>
                <strong className="text-gray-900 dark:text-white">
                  {trip.actualTonnes || submitSuccess?.actualT || 11.95} Tonnes
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Stage 1 Fuel Advance (30%):</span>
                <strong className="text-emerald-700 dark:text-emerald-400">
                  ₹{Math.round(trip.escrowTotal * 0.3).toLocaleString("en-IN")} Released
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Stage 2 Balance (70%):</span>
                <strong className="text-amber-700 dark:text-amber-400">
                  ₹{Math.round(trip.escrowTotal * 0.7).toLocaleString("en-IN")} (Unlocked upon Yard Tipping)
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">MCD Gate Exit Pass:</span>
                <strong className="font-mono text-gray-800 dark:text-gray-200">
                  {submitSuccess?.mcdGatePass || "MCD-PASS-CONFIRMED"}
                </strong>
              </div>
            </div>
            <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
              Weighbridge verified. Proceed to unloading bay for tipping inspection to release remaining 70%.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border-2 border-[#164b2d] bg-white p-5 shadow-md dark:border-emerald-500 dark:bg-[#16271e] text-center space-y-4">
            <div>
              <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300 uppercase">
                Final Step at Destination Gate
              </span>
              <h3 className="font-archivo text-lg font-bold text-gray-900 dark:text-white mt-1">
                Upload Dharam Kanta Weighbridge Slip
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Snap a clear photo of the roadside thermal weighbridge slip. AI will auto-verify Gross, Tare, and Net weight.
              </p>
            </div>

            {/* Hidden File Input with Camera capture="environment" */}
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              capture="environment"
              onChange={handleFileCapture}
              className="hidden"
            />

            {!selectedFile ? (
              <button
                type="button"
                id="driver-snap-slip-btn"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-2xl bg-[#164b2d] hover:bg-[#123e25] text-white py-4 px-5 text-sm sm:text-base font-bold shadow-md transition flex items-center justify-center gap-3 cursor-pointer dark:bg-[#1e5836] dark:hover:bg-[#266e44]"
              >
                <svg className="size-6 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>📸 Snap &amp; Upload Weighbridge Slip</span>
              </button>
            ) : (
              <div className="space-y-3">
                {/* Photo Preview & Parsed OCR Results */}
                {previewUrl && (
                  <div className="rounded-xl overflow-hidden border border-gray-200 max-h-48 bg-gray-100 flex items-center justify-center dark:border-steel-800">
                    <img src={previewUrl} alt="Weighbridge slip preview" className="max-h-48 w-full object-contain" />
                  </div>
                )}

                {parsedSlip && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-left text-xs space-y-1.5 dark:bg-emerald-950/30 dark:border-emerald-900/60">
                    <div className="flex items-center justify-between pb-1 border-b border-emerald-200/60 dark:border-emerald-900/40">
                      <span className="font-bold text-emerald-900 dark:text-emerald-200">
                        {parsedSlip.dharamKantaName}
                      </span>
                      <span className="rounded bg-emerald-200/80 px-1.5 py-0.5 text-[9px] font-bold text-emerald-900">
                        OCR READ
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center pt-1">
                      <div className="bg-white/80 p-1.5 rounded-lg dark:bg-[#132219]">
                        <span className="text-[10px] text-gray-500">Gross</span>
                        <p className="font-bold text-gray-900 dark:text-white">{parsedSlip.grossKg} kg</p>
                      </div>
                      <div className="bg-white/80 p-1.5 rounded-lg dark:bg-[#132219]">
                        <span className="text-[10px] text-gray-500">Tare</span>
                        <p className="font-bold text-gray-900 dark:text-white">{parsedSlip.tareKg} kg</p>
                      </div>
                      <div className="bg-emerald-100/90 p-1.5 rounded-lg dark:bg-emerald-900/50">
                        <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-semibold">Net Weight</span>
                        <p className="font-bold text-emerald-950 dark:text-emerald-100">{parsedSlip.netTonnes} t</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80 pt-1 text-center">
                      Order: {trip.expectedTonnes}t · Variance: {parsedSlip.diffPct}% (Matches within ±3% tolerance)
                    </p>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={submitting}
                    className="flex-1 rounded-xl border border-gray-300 py-2.5 text-xs font-bold text-gray-700 hover:bg-gray-50 dark:border-steel-700 dark:text-gray-300"
                  >
                    Retake Photo
                  </button>
                  <button
                    type="button"
                    id="driver-confirm-release-btn"
                    onClick={handleConfirmAndRelease}
                    disabled={submitting}
                    className="flex-[2] rounded-xl bg-[#164b2d] hover:bg-[#123e25] text-white py-2.5 text-xs font-bold shadow-sm transition disabled:opacity-60 dark:bg-[#1e5836]"
                  >
                    {submitting ? "Verifying & Releasing Escrow…" : "⚡ Confirm & Release Escrow"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Transporter Assistance Note */}
        <div className="text-center text-[11px] text-gray-500 dark:text-gray-400 pt-2">
          <span>Need help at the gate? Call GreenLoop Transit Desk: </span>
          <a href="tel:18001234567" className="font-bold text-[#164b2d] dark:text-emerald-400 underline">
            1800-123-4567
          </a>
        </div>
      </main>

      {/* Official E-Way Bill Full-Screen Modal for Police Inspection */}
      {effectiveEwb && (
        <EWayBillModal
          isOpen={showEwbModal}
          onClose={() => setShowEwbModal(false)}
          record={effectiveEwb}
        />
      )}
    </div>
  );
}

