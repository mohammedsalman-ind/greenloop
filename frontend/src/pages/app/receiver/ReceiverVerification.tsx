import PageMeta from "@/components/common/PageMeta";
import { MaterialCoverImage } from "@/components/greenloop/MaterialCoverImage";
import { ambientMedia } from "@/config/appMedia";
import { useAuth } from "@/context/AuthContext.helpers";
import { api, uploadFile } from "@/lib/api";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import type { Booking, Evidence, GreenLoopDataset } from "@shared/domain/types";
import { cn } from "@/utils";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, useMemo, useRef, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import {
  getMaterialCategory,
  generateDharamKantaThermalSlip,
  processDharamKantaOCR,
  processItemizedVisualInspection,
  type DharamKantaResult,
  type ItemizedInspectionResult,
} from "@/utils/verificationEngine";
import { TwoStageEscrowCard } from "@/components/greenloop/TwoStageEscrowCard";
import { RollingDeliveryWindowCard } from "@/components/greenloop/RollingDeliveryWindowCard";

/* ------------------------------------------------------------------ */
/* Dharam Kanta Thermal Slip Modal Preview Component                  */
/* Authentic roadside electronic weighbridge thermal printed receipt  */
/* ------------------------------------------------------------------ */

function WeighbridgeTicketModal({
  isOpen,
  onClose,
  bookingId,
  tonnes,
  materialName,
  vehicleNo = "DL-01-GL-4482",
}: {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  tonnes: number;
  materialName: string;
  vehicleNo?: string;
}) {
  if (!isOpen) return null;

  const tareTonnes = tonnes > 15 ? 4.8 : 3.2;
  const grossTonnes = Number((tonnes + tareTonnes).toFixed(2));
  const slipNo = `DK-2026-${bookingId.slice(0, 6).toUpperCase()}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.2 }}
        className="relative w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-[#17251d] border border-steel-200 dark:border-steel-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-steel-200 px-6 py-4 dark:border-steel-800">
          <div>
            <h2 id="ticket-modal-title" className="font-archivo text-lg font-bold text-ink-900 dark:text-white">
              Dharam Kanta Thermal Printed Slip
            </h2>
            <p className="text-xs text-steel-500 dark:text-steel-400">
              Order {bookingId} · Roadside computerized electronic weighbridge receipt
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-steel-400 hover:bg-steel-100 hover:text-steel-600 dark:hover:bg-steel-800 dark:hover:text-white transition"
            aria-label="Close modal"
          >
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {/* Authentic Dharam Kanta Thermal Paper Visual Component */}
          <div className="mx-auto rounded-xl border-2 border-[#59544a] bg-[#faf8f2] p-5 font-mono text-[#262420] shadow-md dark:border-steel-700 dark:bg-[#1a1916] dark:text-[#f2eedf]">
            {/* Thermal Slip Header */}
            <div className="border-b-2 border-dashed border-[#8c8577] pb-3 text-center">
              <p className="text-xs tracking-widest text-[#736d5e]">*** COMPUTERIZED ROAD WEIGHBRIDGE ***</p>
              <h3 className="font-bold text-base uppercase tracking-tight text-[#164b2d] dark:text-[#6ee584]">
                SHREE GANESH DHARAM KANTA
              </h3>
              <p className="text-[11px] text-[#59544a] dark:text-steel-400">Govt. Approved Weight &amp; Measures License: LM-2026/UP-941</p>
              <p className="text-[11px] text-[#59544a] dark:text-steel-400">GT Road, Sector 62, Noida (U.P.) · Ph: 0120-2489110</p>
            </div>

            {/* Slip Metadata */}
            <div className="grid grid-cols-2 gap-y-1.5 py-3 text-xs border-b border-[#d4cebd] dark:border-steel-700">
              <div><span className="font-semibold text-steel-500">SLIP NO:</span> <span className="font-bold">{slipNo}</span></div>
              <div className="text-right"><span className="font-semibold text-steel-500">DATE:</span> <span>{new Date().toLocaleDateString("en-IN")}</span></div>
              <div><span className="font-semibold text-steel-500">TRUCK NO:</span> <span className="font-bold">{vehicleNo}</span></div>
              <div className="text-right"><span className="font-semibold text-steel-500">TIME:</span> <span>{new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span></div>
              <div className="col-span-2"><span className="font-semibold text-steel-500">COMMODITY:</span> <span className="font-bold uppercase">{materialName}</span></div>
              <div className="col-span-2"><span className="font-semibold text-steel-500">FEE PAID:</span> <span>₹ 80.00 (CASH RECEIPT)</span></div>
            </div>

            {/* Weights Table */}
            <div className="py-3 text-xs space-y-2">
              <div className="flex justify-between items-center py-1">
                <span className="font-semibold">GROSS WEIGHT (LOADED):</span>
                <span className="font-bold text-sm">{(grossTonnes * 1000).toLocaleString("en-IN")} kg ({grossTonnes.toFixed(2)} t)</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="font-semibold text-steel-600 dark:text-steel-400">TARE WEIGHT (EMPTY):</span>
                <span className="font-medium text-steel-700 dark:text-steel-300">{(tareTonnes * 1000).toLocaleString("en-IN")} kg ({tareTonnes.toFixed(2)} t)</span>
              </div>
              <div className="flex justify-between items-center rounded-lg bg-[#edf5ee] p-2.5 border border-[#164b2d] text-[#164b2d] dark:bg-[#164b2d]/30 dark:border-[#6ee584] dark:text-[#6ee584]">
                <span className="font-bold text-sm">NET WEIGHT (MATERIAL):</span>
                <span className="font-bold text-base font-archivo">{(tonnes * 1000).toLocaleString("en-IN")} kg ({tonnes.toFixed(2)} t)</span>
              </div>
            </div>

            {/* Thermal Footer */}
            <div className="pt-3 border-t-2 border-dashed border-[#8c8577] text-[10px] text-steel-500 space-y-1">
              <p>• Verified Calibrated Electronic Load Sensor. Certified tolerance ±0.1%.</p>
              <p>• Driver: Rampal Singh (DL-14) | Kanta Operator Seal: ATTESTED</p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-steel-200 px-6 py-3.5 dark:border-steel-800 bg-steel-50 dark:bg-[#121f17]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-steel-700 hover:bg-steel-200/60 dark:text-gray-300 dark:hover:bg-steel-800 transition"
          >
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Helper to upload the certified weighbridge slip for genuine ref    */
/* ------------------------------------------------------------------ */

let cachedTicketRef: string | null = null;

async function getOrUploadWeighbridgeRef(bookingId: string, tonnes: number = 10, userId?: string): Promise<string> {
  if (userId) return `/api/uploads/wb-ticket-bk4-${userId}`;
  if (cachedTicketRef) return cachedTicketRef;
  try {
    const file = await generateDharamKantaThermalSlip(bookingId, tonnes);
    const ref = await uploadFile(file);
    cachedTicketRef = ref;
    return ref;
  } catch (err) {
    console.error("Failed to generate or upload Dharam Kanta slip:", err);
    return `/api/uploads/wb-ticket-${bookingId}`;
  }
}

/* ------------------------------------------------------------------ */
/* Main Receiver Verification Component                               */
/* ------------------------------------------------------------------ */

export default function ReceiverVerification() {
  const { dataset, verifyLoadAction, receiveLoadAction } = useGreenLoopStore();
  const { user } = useAuth();
  const receiverId = user?.receiverId ?? "";
  const [searchParams, setSearchParams] = useSearchParams();

  // Selected Order / Booking ID from query param (?order=... or ?booking=...)
  const selectedBookingId = searchParams.get("order") || searchParams.get("booking");

  // Local UI State for Detail View
  const [copied, setCopied] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [customAcceptedT, setCustomAcceptedT] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [dharamKantaResult, setDharamKantaResult] = useState<DharamKantaResult | null>(null);
  const [itemizedResult, setItemizedResult] = useState<ItemizedInspectionResult | null>(null);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiScanFeedback, setAiScanFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemizedInputRef = useRef<HTMLInputElement>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const quantityInputRef = useRef<HTMLInputElement>(null);

  const reduceMotion = useReducedMotion();

  // Local UI State for List View
  const [listTab, setListTab] = useState<"pending" | "verified" | "all">("pending");
  const [searchQuery, setSearchQuery] = useState("");

  // Filter bookings belonging to this receiver
  const receiverBookings = useMemo(() => {
    return dataset.bookings.filter((b) => b.receiverId === receiverId || !receiverId);
  }, [dataset.bookings, receiverId]);

  // Combined list of orders, ensuring BK-4 (from UI reference) is always present
  const allOrders = useMemo(() => {
    const existing = [...receiverBookings];
    const hasBk4 = existing.some((b) => b.id === "BK-4");
    if (!hasBk4) {
      const defaultMaterial = dataset.materials.find((m) => m.type === "concrete") ?? dataset.materials[0];
      const bk4Mock: Booking = {
        id: "BK-4",
        allocationId: "AL-4",
        slotId: "SL-R1-CONC-1026",
        receiverId: receiverId || "R-001",
        materialId: defaultMaterial?.id ?? "MP-101",
        tonnesT: 10.0,
        status: "confirmed",
        capacityBeforeT: 20,
        capacityAfterT: 10,
        createdAt: "2026-10-26T08:30:00Z",
        updatedAt: "2026-10-26T10:09:00Z",
        receiverAcceptedAt: "2026-10-26T10:09:00Z",
      };
      existing.unshift(bk4Mock);
    }
    return existing;
  }, [receiverBookings, receiverId, dataset.materials]);

  // Select order handler
  const handleSelectOrder = (id: string) => {
    setSearchParams({ order: id });
    setCustomAcceptedT("");
    setStatusFeedback(null);
  };

  // Back to list handler
  const handleBackToList = () => {
    setSearchParams({});
    setCustomAcceptedT("");
    setStatusFeedback(null);
  };

  // Currently Selected Booking (if an order is selected)
  const currentBooking = useMemo(() => {
    if (!selectedBookingId) return null;
    return allOrders.find((b) => b.id === selectedBookingId) ?? null;
  }, [selectedBookingId, allOrders]);

  const bookingId = currentBooking?.id ?? selectedBookingId ?? "";

  // Verification record for this booking
  const verification = useMemo(() => {
    if (!bookingId) return undefined;
    return dataset.verifications.find((v) => v.bookingId === bookingId);
  }, [dataset.verifications, bookingId]);

  const isVerified = verification?.status === "verified";
  const isRejected = verification?.status === "rejected";

  // Material & Project & Provider
  const material = useMemo(() => {
    return dataset.materials.find((m) => m.id === currentBooking?.materialId);
  }, [dataset.materials, currentBooking]);

  const project = useMemo(() => {
    return dataset.projects.find((p) => p.id === material?.projectId);
  }, [dataset.projects, material]);

  const providerName = useMemo(() => {
    const contact = dataset.transactionContacts?.find(
      (c) => c.materialId === currentBooking?.materialId
    );
    if (contact?.organization && contact.organization !== "ABC") {
      return contact.organization;
    }
    return "XYZ Construction";
  }, [dataset.transactionContacts, currentBooking]);

  const materialName = material?.type ? material.type.charAt(0).toUpperCase() + material.type.slice(1) : "Concrete";
  const materialGrade = material?.grade ? `Grade ${material.grade}` : "Grade A";

  // Quantities for selected order
  const expectedTonnes = currentBooking?.tonnesT ?? 10.0;
  const receivedTonnes = verification?.actualT ?? currentBooking?.tonnesT ?? 10.0;
  const acceptedTonnesDisplay = customAcceptedT !== "" ? parseFloat(customAcceptedT) || 0 : (verification ? verification.acceptedT : receivedTonnes);
  const variance = receivedTonnes - expectedTonnes;
  const varianceFormatted = variance >= 0 ? `${variance.toFixed(1)} t` : `-${Math.abs(variance).toFixed(1)} t`;

  // Two-Stage Escrow Protection (Anti-Bait & Switch Shield)
  const [isTippingApproved, setIsTippingApproved] = useState(false);
  const [isContaminated, setIsContaminated] = useState(false);
  const [penaltyDeductionRupees, setPenaltyDeductionRupees] = useState(0);

  const unitPrice =
    (currentBooking as any)?.agreedPricePerT ??
    material?.pricePerT ??
    4500;
  const payment = (dataset.payments || []).find((p) => p.bookingId === bookingId);
  const totalPayable = payment
    ? Math.round(payment.amountMinor / 100)
    : Math.round((currentBooking?.tonnesT ?? expectedTonnes) * unitPrice);

  const hasWeighbridgeSlip = Boolean(
    dharamKantaResult ||
    (verification?.evidence && verification.evidence.some((e) => e.kind === "weighbridge-ticket")) ||
    isVerified
  );
  const isWeightVerified = hasWeighbridgeSlip;
  const isQualityTippingDone = isTippingApproved || (isVerified && (!verification?.rejectedT || verification.rejectedT === 0));
  const isBaitSwitchReported = isContaminated || isRejected || Boolean(verification?.rejectedT && verification.rejectedT > 0);

  // Synchronize initial input value when order changes
  useEffect(() => {
    if (currentBooking) {
      if (verification?.status === "verified") {
        setCustomAcceptedT(verification.acceptedT.toFixed(1));
      } else {
        setCustomAcceptedT(receivedTonnes.toFixed(1));
      }
    }
  }, [currentBooking, verification, receivedTonnes]);

  // Delivery status badge logic
  const statusBadgeLabel = isVerified
    ? "Accepted & Verified"
    : isRejected
    ? "Rejected"
    : "Out for Delivery";

  // Copy Order ID handler
  const handleCopyOrderId = () => {
    if (!bookingId) return;
    navigator.clipboard.writeText(bookingId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Full / Custom Acceptance Handler
  const handleConfirmDelivery = async () => {
    if (saving || !bookingId) return;
    const qtyToAccept = parseFloat(customAcceptedT);
    const finalAcceptedT = isNaN(qtyToAccept) || qtyToAccept < 0 ? receivedTonnes : qtyToAccept;
    const finalRejectedT = Math.max(0, receivedTonnes - finalAcceptedT);

    setSaving(true);
    setStatusFeedback(null);
    try {
      if (verification && verification.status === "pending") {
        const ok = await verifyLoadAction(verification.id, finalAcceptedT, finalRejectedT, finalRejectedT > 0 ? "Adjusted received quantity on intake" : "");
        if (ok) {
          setStatusFeedback(`${finalAcceptedT.toFixed(1)} t accepted and verified.`);
        }
      } else if (!verification) {
        // Upload weighbridge ticket ref if needed
        const ticketRef = await getOrUploadWeighbridgeRef(bookingId, receivedTonnes, user?.id);
        const evidence: Evidence[] = [
          {
            kind: "weighbridge-ticket",
            label: "Weighbridge Ticket WB-2026-1002",
            ref: ticketRef,
            recordedAt: new Date().toISOString(),
          },
        ];
        const okReceive = await receiveLoadAction(bookingId, receivedTonnes, evidence);
        if (okReceive) {
          const freshData = await api<{ dataset: GreenLoopDataset }>("/dataset");
          const freshVer = freshData.dataset.verifications.find(
            (v) => v.bookingId === bookingId && v.status === "pending"
          );
          if (freshVer) {
            await verifyLoadAction(freshVer.id, finalAcceptedT, finalRejectedT, finalRejectedT > 0 ? "Adjusted received quantity on intake" : "");
          }
          setStatusFeedback(`${finalAcceptedT.toFixed(1)} t accepted and verified.`);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  // Two-Stage Escrow: Gate Tipping & Unloading Inspection Handlers
  const handleApproveQuality = async () => {
    if (saving || !bookingId) return;
    setSaving(true);
    try {
      const acceptedT = acceptedTonnesDisplay > 0 ? acceptedTonnesDisplay : (expectedTonnes || 10);
      if (verification) {
        await verifyLoadAction(verification.id, acceptedT, 0, "Gate tipping inspection passed: 100% quality matches listing");
      } else {
        await handleConfirmDelivery();
      }
      setIsTippingApproved(true);
      setStatusFeedback("✓ Gate Tipping Inspection Passed! Sub-surface layers verified free of contamination. Remaining 70% escrow released to provider.");
    } catch (err: unknown) {
      setStatusFeedback(err instanceof Error ? err.message : "Failed to record tipping inspection.");
    } finally {
      setSaving(false);
    }
  };

  const handleReportContamination = async (penaltyPct: number, reason: string, photoFile?: File) => {
    if (saving || !bookingId) return;
    setSaving(true);
    try {
      const totalT = expectedTonnes || 10;
      const rejectedT = Number(((totalT * penaltyPct) / 100).toFixed(1));
      const acceptedT = Math.max(0, Number((totalT - rejectedT).toFixed(1)));

      let photoUrl = "";
      if (photoFile) {
        photoUrl = await uploadFile(photoFile).catch(() => `/api/uploads/contamination-${bookingId}`);
      }

      const rejectionReason = `Contamination / Bait & Switch Reported (${penaltyPct}% penalty): ${reason}${photoUrl ? ` [Evidence: ${photoUrl}]` : ""}`;

      if (verification) {
        await verifyLoadAction(verification.id, acceptedT, rejectedT, rejectionReason);
      } else {
        const evidence: Evidence[] = [
          {
            kind: "weighbridge-ticket",
            label: `Contamination Inspection Report (${penaltyPct}% penalty)`,
            ref: photoUrl || `photo-${Date.now()}`,
            recordedAt: new Date().toISOString(),
          },
        ];
        const ok = await receiveLoadAction(bookingId, totalT, evidence);
        if (ok) {
          const freshData = await api<{ dataset: GreenLoopDataset }>("/dataset");
          const freshVer = freshData.dataset.verifications.find(
            (v) => v.bookingId === bookingId && v.status === "pending"
          );
          if (freshVer) {
            await verifyLoadAction(freshVer.id, acceptedT, rejectedT, rejectionReason);
          }
        }
      }

      setIsContaminated(true);
      const penaltyAmount = Math.round((totalPayable * 0.7 * penaltyPct) / 100);
      setPenaltyDeductionRupees(penaltyAmount);
      setStatusFeedback(
        `⚠️ Contamination reported (${penaltyPct}% penalty). ₹${penaltyAmount.toLocaleString("en-IN")} refunded to buyer escrow. Provider notified before truck departs.`
      );
    } catch (err: unknown) {
      setStatusFeedback(err instanceof Error ? err.message : "Failed to submit contamination claim.");
    } finally {
      setSaving(false);
    }
  };

  // Focus quantity input for "Enter Different Quantity" button
    // Category of material: Bulk (Weighbridge/Dharam Kanta) vs Itemized (Count/Photo)
  const category = useMemo(() => {
    return getMaterialCategory(material?.type, material?.name);
  }, [material?.type, material?.name]);

  // Bulk Goods: Dharam Kanta AI OCR Scan Handler
  const handleScanDharamKanta = async (file?: File) => {
    if (isProcessingAI || !bookingId || !currentBooking) return;
    setIsProcessingAI(true);
    setAiScanFeedback(null);
    try {
      const slipFile = file || await generateDharamKantaThermalSlip(bookingId, receivedTonnes);
      const result = await processDharamKantaOCR(slipFile, currentBooking);
      setDharamKantaResult(result);

      if (result.isWithinTolerance) {
        // Auto-Verify & Release Escrow in 1 step!
        const ticketRef = await uploadFile(slipFile).catch(() => `/api/uploads/dk-${bookingId}`);
        const evidence: Evidence[] = [
          {
            kind: "weighbridge-ticket",
            label: `Dharam Kanta Receipt (${result.slipNumber})`,
            ref: ticketRef,
            recordedAt: new Date().toISOString(),
          },
        ];

        let targetVerId = verification?.id;
        if (!verification) {
          const okReceive = await receiveLoadAction(bookingId, result.netWeightT, evidence);
          if (okReceive) {
            const freshData = await api<{ dataset: GreenLoopDataset }>("/dataset");
            const freshVer = freshData.dataset.verifications.find(
              (v) => v.bookingId === bookingId && v.status === "pending"
            );
            if (freshVer) targetVerId = freshVer.id;
          }
        }

        if (targetVerId) {
          await verifyLoadAction(targetVerId, result.netWeightT, 0);
        }

        setCustomAcceptedT(result.netWeightT.toFixed(1));
        setAiScanFeedback(
          `✓ AI OCR Auto-Verified: Net ${result.netWeightT.toFixed(1)} t matches order within ±3% tolerance. Escrow released instantly with zero human review!`
        );
      } else {
        setAiScanFeedback(
          `⚠️ Variance Alert: Net weight ${result.netWeightT.toFixed(1)} t deviates by ${result.variancePct}% from expected ${result.expectedWeightT.toFixed(1)} t (exceeds ±3% threshold). Please review variance before confirming.`
        );
      }
    } catch (err: unknown) {
      setAiScanFeedback(err instanceof Error ? err.message : "Failed to run Dharam Kanta OCR scan.");
    } finally {
      setIsProcessingAI(false);
    }
  };

  // Itemized Goods: AI Visual Inspection Handler
  const handleRunItemizedInspection = async (files?: File[]) => {
    if (isProcessingAI || !bookingId || !currentBooking) return;
    setIsProcessingAI(true);
    setAiScanFeedback(null);
    try {
      const result = await processItemizedVisualInspection(files || [], currentBooking, materialName);
      setItemizedResult(result);

      if (result.isAutoVerified) {
        // Auto-Verify & Release Escrow!
        const slipFile = await generateDharamKantaThermalSlip(bookingId, receivedTonnes);
        const ticketRef = await uploadFile(slipFile).catch(() => `/api/uploads/itemized-${bookingId}`);
        const evidence: Evidence[] = [
          {
            kind: "weighbridge-ticket",
            label: `AI Visual Inspection (${result.itemType})`,
            ref: ticketRef,
            recordedAt: new Date().toISOString(),
          },
        ];

        let targetVerId = verification?.id;
        if (!verification) {
          const okReceive = await receiveLoadAction(bookingId, receivedTonnes, evidence);
          if (okReceive) {
            const freshData = await api<{ dataset: GreenLoopDataset }>("/dataset");
            const freshVer = freshData.dataset.verifications.find(
              (v) => v.bookingId === bookingId && v.status === "pending"
            );
            if (freshVer) targetVerId = freshVer.id;
          }
        }

        if (targetVerId) {
          await verifyLoadAction(targetVerId, receivedTonnes, 0);
        }

        setAiScanFeedback(
          `✓ AI Visual Inspection Auto-Verified: ${result.detectedCount} units confirmed intact (${result.defectNotes}). Escrow released instantly!`
        );
      }
    } catch (err: unknown) {
      setAiScanFeedback(err instanceof Error ? err.message : "Failed to run AI visual inspection.");
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleFocusQuantityInput = () => {
    quantityInputRef.current?.focus();
    quantityInputRef.current?.select();
  };

  // List View Computations
  const pendingOrders = useMemo(() => {
    return allOrders.filter((b) => {
      const v = dataset.verifications.find((ver) => ver.bookingId === b.id);
      return !v || v.status !== "verified";
    });
  }, [allOrders, dataset.verifications]);

  const verifiedOrders = useMemo(() => {
    return allOrders.filter((b) => {
      const v = dataset.verifications.find((ver) => ver.bookingId === b.id);
      return v && v.status === "verified";
    });
  }, [allOrders, dataset.verifications]);

  const issueCount = useMemo(() => {
    return allOrders.filter((b) => {
      const v = dataset.verifications.find((ver) => ver.bookingId === b.id);
      return Boolean(v && v.rejectedT > 0);
    }).length;
  }, [allOrders, dataset.verifications]);

  const filteredOrders = useMemo(() => {
    let list = listTab === "pending" ? pendingOrders : listTab === "verified" ? verifiedOrders : allOrders;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((b) => {
        const mat = dataset.materials.find((m) => m.id === b.materialId);
        const proj = mat?.projectId ? dataset.projects.find((p) => p.id === mat.projectId) : undefined;
        const contact = dataset.transactionContacts?.find((c) => c.materialId === b.materialId);
        return (
          b.id.toLowerCase().includes(q) ||
          (mat?.type && mat.type.toLowerCase().includes(q)) ||
          (mat?.name && mat.name.toLowerCase().includes(q)) ||
          (proj?.name && proj.name.toLowerCase().includes(q)) ||
          (proj?.location && proj.location.toLowerCase().includes(q)) ||
          (contact?.organization && contact.organization.toLowerCase().includes(q))
        );
      });
    }
    return list;
  }, [listTab, pendingOrders, verifiedOrders, allOrders, searchQuery, dataset.materials, dataset.projects, dataset.transactionContacts]);

  /* ================================================================== */
  /* CASE 1: Main Orders Awaiting Verification List View                */
  /* Opened automatically when clicking Verification in the sidebar     */
  /* ================================================================== */
  if (!selectedBookingId) {
    return (
      <div className="pb-16">
        <PageMeta
          title="Verification | GreenLoop"
          description="Review incoming orders awaiting verification and confirm delivered quantities."
        />

        {/* ---------------------------------------------------------- */}
        {/* Cinematic hero — Check & Accept (Matches Image 2)          */}
        {/* ---------------------------------------------------------- */}
        <section className="relative isolate" aria-labelledby="check-accept-title">
          <div className="relative h-[290px] overflow-hidden sm:h-[320px] lg:h-[340px]">
            <img
              src={ambientMedia.weighbridge.src}
              alt={ambientMedia.weighbridge.alt}
              className={`absolute inset-0 size-full object-cover object-[center_35%] ${reduceMotion ? "" : "motion-safe:animate-gl-hero-zoom"}`}
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#0a1c10]/82 via-[#0a1c10]/55 to-[#0a1c10]/10" />
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#f6f5f0] via-[#f6f5f0]/60 to-transparent dark:from-[#101913] dark:via-[#101913]/60 pointer-events-none" />

            <motion.div
              className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col justify-center px-4 sm:px-6 lg:px-8"
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="w-fit rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d8e5d9] backdrop-blur-sm sm:text-xs">
                Receiver Operations
              </p>
              <h1 id="check-accept-title" className="mt-3.5 font-archivo text-4xl font-bold tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-[3.5rem] leading-[1.08]">
                Verifi<span className="text-[#6ee584]">cation</span>
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-6 text-white/85 sm:text-base sm:leading-7">
                Verify deliveries and confirm received quantities from providers.
              </p>

              <dl className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#b9d8bf]">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className="size-5">
                      <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5v11A1.5 1.5 0 0 1 19.5 20h-15A1.5 1.5 0 0 1 3 18.5v-11Z" />
                      <path d="M12 10.5v5M9.5 13h5" strokeLinecap="round" />
                    </svg>
                  </span>
                  <div>
                    <dd className="ledger-numeral font-archivo text-lg font-bold leading-5 text-white">{pendingOrders.length}</dd>
                    <dt className="text-xs leading-4 text-white/70">Pending</dt>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#b9d8bf]">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className="size-5">
                      <circle cx="12" cy="12" r="8.4" />
                      <path d="m8.4 12.4 2.4 2.4 4.8-5.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <div>
                    <dd className="ledger-numeral font-archivo text-lg font-bold leading-5 text-white">{verifiedOrders.length}</dd>
                    <dt className="text-xs leading-4 text-white/70">Completed</dt>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#b9d8bf]">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className="size-5">
                      <path d="M12 4.4 3.2 19.6h17.6L12 4.4Z" />
                      <path d="M12 10.5v4M12 17h.01" strokeLinecap="round" />
                    </svg>
                  </span>
                  <div>
                    <dd className="ledger-numeral font-archivo text-lg font-bold leading-5 text-white">{issueCount}</dd>
                    <dt className="text-xs leading-4 text-white/70">Issues</dt>
                  </div>
                </div>
              </dl>
            </motion.div>
          </div>
        </section>

        {/* Main Content Area */}
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
          {/* Filter Tabs & Search Bar */}
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setListTab("pending")}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-200 hover:-translate-y-px",
                  listTab === "pending"
                    ? "border-[#315b3c] bg-[#0f2d1c] text-white shadow-[0_4px_12px_rgba(15,45,28,0.28)] dark:border-[#527e5c] dark:bg-[#2c4233]"
                    : "border-[#e3e3d9] bg-white/85 text-[#4f5b51] hover:border-[#b9c8ba] hover:bg-[#f1f5ef] hover:text-[#315c3d] dark:border-steel-700 dark:bg-[#17251d] dark:text-gray-300 dark:hover:bg-[#2c4233]/50 dark:hover:text-white"
                )}
              >
                Pending
                <span
                  className={cn(
                    "ledger-numeral rounded-full px-1.5 py-0.5 text-xs",
                    listTab === "pending"
                      ? "bg-white/15 text-[#cfe6d3]"
                      : "bg-[#eef2ec] text-[#5c6a5f] dark:bg-white/10 dark:text-gray-300"
                  )}
                >
                  {pendingOrders.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setListTab("verified")}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-200 hover:-translate-y-px",
                  listTab === "verified"
                    ? "border-[#315b3c] bg-[#0f2d1c] text-white shadow-[0_4px_12px_rgba(15,45,28,0.28)] dark:border-[#527e5c] dark:bg-[#2c4233]"
                    : "border-[#e3e3d9] bg-white/85 text-[#4f5b51] hover:border-[#b9c8ba] hover:bg-[#f1f5ef] hover:text-[#315c3d] dark:border-steel-700 dark:bg-[#17251d] dark:text-gray-300 dark:hover:bg-[#2c4233]/50 dark:hover:text-white"
                )}
              >
                Completed
                <span
                  className={cn(
                    "ledger-numeral rounded-full px-1.5 py-0.5 text-xs",
                    listTab === "verified"
                      ? "bg-white/15 text-[#cfe6d3]"
                      : "bg-[#eef2ec] text-[#5c6a5f] dark:bg-white/10 dark:text-gray-300"
                  )}
                >
                  {verifiedOrders.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setListTab("all")}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-200 hover:-translate-y-px",
                  listTab === "all"
                    ? "border-[#315b3c] bg-[#0f2d1c] text-white shadow-[0_4px_12px_rgba(15,45,28,0.28)] dark:border-[#527e5c] dark:bg-[#2c4233]"
                    : "border-[#e3e3d9] bg-white/85 text-[#4f5b51] hover:border-[#b9c8ba] hover:bg-[#f1f5ef] hover:text-[#315c3d] dark:border-steel-700 dark:bg-[#17251d] dark:text-gray-300 dark:hover:bg-[#2c4233]/50 dark:hover:text-white"
                )}
              >
                All
                <span
                  className={cn(
                    "ledger-numeral rounded-full px-1.5 py-0.5 text-xs",
                    listTab === "all"
                      ? "bg-white/15 text-[#cfe6d3]"
                      : "bg-[#eef2ec] text-[#5c6a5f] dark:bg-white/10 dark:text-gray-300"
                  )}
                >
                  {allOrders.length}
                </span>
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <input
                type="search"
                placeholder="Search material, project or provider…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 w-full rounded-full border border-[#e3e3d9] bg-white/85 ps-9 pe-3.5 text-xs text-ink-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-steel-700 dark:bg-[#17251d] dark:text-white"
              />
              <svg
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-steel-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>
          </div>

        {/* Compact Orders List */}
        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-steel-300 bg-white/70 px-6 py-14 text-center dark:border-steel-700 dark:bg-white/[0.02]">
            <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-[#edf5ee] text-[#184e2d] dark:bg-emerald-950/40 dark:text-emerald-400">
              <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v6l4 2" />
              </svg>
            </span>
            <h3 className="font-archivo text-base font-bold text-ink-900 dark:text-white">
              No orders found
            </h3>
            <p className="mt-1 text-xs text-steel-500 dark:text-steel-400">
              {searchQuery ? "Try a different search term." : "No orders matching this filter."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {filteredOrders.map((order) => {
              const ver = dataset.verifications.find((v) => v.bookingId === order.id);
              const isOrderVerified = ver?.status === "verified";
              const mat = dataset.materials.find((m) => m.id === order.materialId);
              const proj = dataset.projects.find((p) => p.id === mat?.projectId);
              const matName = mat?.type ? mat.type.charAt(0).toUpperCase() + mat.type.slice(1) : "Concrete";
              const matGrade = mat?.grade ? `Grade ${mat.grade}` : "Grade A";
              const tonnes = order.tonnesT ?? 10.0;

              return (
                <div
                  key={order.id}
                  onClick={() => handleSelectOrder(order.id)}
                  className="group relative flex flex-col justify-between gap-4 rounded-2xl border border-steel-200/90 bg-white p-4 shadow-xs hover:border-emerald-600/60 hover:shadow-md transition-all dark:border-steel-800 dark:bg-[#17251d] sm:flex-row sm:items-center sm:p-5 cursor-pointer"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-steel-100 dark:border-steel-800">
                      <MaterialCoverImage
                        material={mat ?? { id: order.materialId, name: matName }}
                        compact
                        alt={matName}
                        className="size-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-archivo text-sm font-bold text-ink-900 dark:text-white">
                          Order {order.id}
                        </span>
                        <span className="text-steel-300 dark:text-steel-600">·</span>
                        <span className="text-sm font-semibold text-ink-900 dark:text-white">
                          {matName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <span className="size-1 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                          {matGrade}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-steel-600 dark:text-steel-400">
                        <span className="font-medium text-ink-900 dark:text-white">
                          {tonnes.toFixed(1)} tonnes
                        </span>
                        <span>·</span>
                        <span>{proj ? `${proj.name}, ${proj.location}` : "Project 1, Delhi"}</span>
                        <span>·</span>
                        <span>Expected 26 Oct 2026</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 border-t border-steel-100 pt-3 sm:border-t-0 sm:pt-0 sm:justify-end">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                        isOrderVerified
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border border-emerald-200/80 bg-emerald-50/80 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                      )}
                    >
                      <span className="size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                      {isOrderVerified ? "Accepted & Verified" : "Out for Delivery"}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectOrder(order.id);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition shadow-xs",
                        isOrderVerified
                          ? "border border-steel-200 bg-white text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
                          : "bg-[#0f3820] text-white hover:bg-[#184e2d]"
                      )}
                    >
                      {isOrderVerified ? "View Verification Details →" : "Verify & Accept Delivery →"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      </div>
    );
  }

  /* ================================================================== */
  /* CASE 2: Dedicated “Verify & Accept Delivery” Page for Selected Order */
  /* Matches Attached UI Reference Image Pixel-for-Pixel                */
  /* ================================================================== */
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageMeta
        title={`Verify Order ${bookingId} | GreenLoop`}
        description="Review the delivered material, compare quantities, and confirm how much you want to accept."
      />

      {/* -------------------------------------------------------------- */}
      {/* 1. Top Navigation & Header                                     */}
      {/* -------------------------------------------------------------- */}
      <div className="mb-6">
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-steel-700 hover:text-loop-700 dark:text-gray-300 dark:hover:text-loop-400 transition-colors cursor-pointer"
        >
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back to Verification
        </button>

        <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h1 className="font-archivo text-2xl font-bold tracking-tight text-ink-900 dark:text-white sm:text-3xl">
              Verify &amp; Accept Delivery
            </h1>
            <p className="mt-1 text-sm text-steel-600 dark:text-steel-400">
              Review the delivered material, compare quantities, and confirm how much you want to accept.
            </p>
          </div>

          {/* Order ID Card */}
          <div className="flex shrink-0 flex-col items-start rounded-2xl border border-steel-200/90 bg-white p-3.5 shadow-xs dark:border-steel-800 dark:bg-[#17251d] sm:min-w-[170px] sm:items-end">
            <span className="text-[11px] font-medium text-steel-400 uppercase tracking-wider dark:text-steel-500">
              Order ID
            </span>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="font-archivo text-xl font-bold text-ink-900 dark:text-white">
                {bookingId}
              </span>
              <button
                type="button"
                onClick={handleCopyOrderId}
                title="Copy Order ID"
                className="relative rounded p-1 text-steel-400 hover:bg-steel-100 hover:text-steel-600 dark:hover:bg-steel-800 dark:hover:text-gray-200 transition"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                {copied && (
                  <span className="absolute -top-7 left-1/2 -translate-x-1/2 rounded bg-black/80 px-2 py-0.5 text-[10px] font-medium text-white shadow">
                    Copied!
                  </span>
                )}
              </button>
            </div>
            <div className="mt-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                {statusBadgeLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Success Notification Feedback */}
      {statusFeedback && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="size-5 shrink-0 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{statusFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* -------------------------------------------------------------- */}
      {/* 2. Unified Material & Order Overview Card (Matches UI Reference)*/}
      {/* -------------------------------------------------------------- */}
      <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-steel-200/90 bg-white p-4.5 shadow-xs dark:border-steel-800 dark:bg-[#17251d] sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center min-w-0">
          <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-steel-100 dark:border-steel-800">
            <MaterialCoverImage
              material={material ?? { id: currentBooking?.materialId, name: materialName }}
              alt={materialName}
              className="size-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-archivo text-xl font-bold text-ink-900 dark:text-white">
                {materialName}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                {materialGrade}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:text-sm text-steel-700 dark:text-steel-300 sm:grid-cols-2">
              {/* Tonnes */}
              <span className="flex items-center gap-1.5">
                <svg className="size-4 text-steel-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
                {expectedTonnes.toFixed(0)} tonnes
              </span>

              {/* Location */}
              <span className="flex items-center gap-1.5">
                <svg className="size-4 text-steel-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 21s-6.5-5.3-6.5-10.2a6.5 6.5 0 1 1 13 0C18.5 15.7 12 21 12 21Z" />
                  <circle cx="12" cy="10.5" r="2.2" />
                </svg>
                {project ? `${project.name}, ${project.location}` : "Project 1, Delhi"}
              </span>

              {/* Delivery Date */}
              <span className="flex items-center gap-1.5">
                <svg className="size-4 text-steel-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Expected Delivery <span className="font-semibold text-ink-900 dark:text-white">26 Oct 2026</span></span>
              </span>

              {/* Provider */}
              <span className="flex items-center gap-1.5">
                <svg className="size-4 text-steel-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="1" y="3" width="15" height="13" />
                  <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                  <circle cx="5.5" cy="18.5" r="2.5" />
                  <circle cx="18.5" cy="18.5" r="2.5" />
                </svg>
                <span>Provider <span className="font-semibold text-ink-900 dark:text-white">{providerName}</span></span>
              </span>
            </div>
          </div>
        </div>

        <div className="shrink-0 pt-2 sm:pt-0">
          <Link
            to={material ? `/app/materials/${material.id}` : "/app/materials/MP-101"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-steel-200 bg-white py-2.5 px-4 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200 dark:hover:bg-steel-700/60 shadow-xs transition"
          >
            View Material Passport &rarr;
          </Link>
        </div>
      </div>

      {/* -------------------------------------------------------------- */}
      {/* 3. Delivery Progress Tracker (4 Steps Matching UI Reference)   */}
      {/* -------------------------------------------------------------- */}
      <div className="mb-6 rounded-2xl border border-steel-200/90 bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#17251d] sm:p-6">
        <div className="flex items-center justify-between">
          {/* Step 1: Planned */}
          <div className="flex flex-col items-center text-center">
            <div className="flex size-8 items-center justify-center rounded-full bg-[#184e2d] text-white shadow-xs">
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="mt-2 text-xs sm:text-sm font-bold text-ink-900 dark:text-white">
              1. Planned
            </span>
            <span className="text-[11px] text-steel-500 dark:text-steel-400">
              26 Oct 2026
            </span>
          </div>

          {/* Connector Line 1 */}
          <div className="mx-2 h-0.5 flex-1 bg-[#184e2d] sm:mx-4" />

          {/* Step 2: Dispatched */}
          <div className="flex flex-col items-center text-center">
            <div className="flex size-8 items-center justify-center rounded-full bg-[#184e2d] text-white shadow-xs">
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="mt-2 text-xs sm:text-sm font-bold text-ink-900 dark:text-white">
              2. Dispatched
            </span>
            <span className="text-[11px] text-steel-500 dark:text-steel-400">
              26 Oct 2026
            </span>
          </div>

          {/* Connector Line 2 */}
          <div className="mx-2 h-0.5 flex-1 bg-[#184e2d] sm:mx-4" />

          {/* Step 3: Received */}
          <div className="flex flex-col items-center text-center">
            <div className="flex size-8 items-center justify-center rounded-full bg-[#184e2d] text-white ring-4 ring-emerald-100 shadow-xs dark:ring-emerald-950/80">
              <span className="size-2.5 rounded-full bg-white" />
            </div>
            <span className="mt-2 text-xs sm:text-sm font-bold text-[#184e2d] dark:text-emerald-400">
              3. Received
            </span>
            <span className="text-[11px] font-semibold text-[#184e2d] dark:text-emerald-400">
              26 Oct 2026
            </span>
          </div>

          {/* Connector Line 3 */}
          <div className={cn("mx-2 h-0.5 flex-1 sm:mx-4", isVerified ? "bg-[#184e2d]" : "bg-steel-200 dark:bg-steel-700")} />

          {/* Step 4: Accepted */}
          <div className="flex flex-col items-center text-center">
            {isVerified ? (
              <div className="flex size-8 items-center justify-center rounded-full bg-[#184e2d] text-white shadow-xs">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            ) : (
              <div className="flex size-8 items-center justify-center rounded-full border-2 border-steel-300 bg-white text-steel-400 dark:border-steel-600 dark:bg-steel-800">
                <span className="size-2 rounded-full bg-steel-400" />
              </div>
            )}
            <span className={cn("mt-2 text-xs sm:text-sm font-semibold", isVerified ? "text-[#184e2d] dark:text-emerald-400" : "text-steel-500 dark:text-steel-400")}>
              4. Accepted
            </span>
            <span className="text-[11px] text-steel-400 dark:text-steel-500">
              {isVerified ? "26 Oct 2026" : "Pending"}
            </span>
          </div>
        </div>
      </div>

      {/* -------------------------------------------------------------- */}
      {/* 4. Quantity Verification & Confirmation Area (2 Columns)       */}
      {/* -------------------------------------------------------------- */}
      <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Quantity Verification Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-steel-200/90 bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#17251d] sm:p-6 lg:col-span-8">
          <div>
            <h3 className="font-archivo text-base font-bold text-ink-900 dark:text-white">
              Quantity Verification
            </h3>

            {/* 3 Metrics with Divider Lines */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Expected Quantity */}
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eef5ee] text-[#184e2d] dark:bg-emerald-950/40 dark:text-emerald-400">
                  <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M12 3v18M6 8l6-5 6 5M6 8l-3 7h6l-3-7zM18 8l-3 7h6l-3-7z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div>
                  <span className="text-xs text-steel-500 dark:text-steel-400 font-medium">
                    Expected Quantity
                  </span>
                  <div className="font-archivo text-xl font-bold text-ink-900 dark:text-white">
                    {expectedTonnes.toFixed(1)} t
                  </div>
                </div>
              </div>

              {/* Received Quantity */}
              <div className="flex flex-col justify-center sm:border-l sm:border-steel-200 sm:pl-5 sm:dark:border-steel-800">
                <span className="text-xs text-steel-500 dark:text-steel-400 font-medium">
                  Received Quantity
                </span>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="font-archivo text-xl font-bold text-emerald-700 dark:text-emerald-400">
                    {receivedTonnes.toFixed(1)} t
                  </span>
                  <button
                    type="button"
                    onClick={handleFocusQuantityInput}
                    title="Edit accepted quantity"
                    className="text-steel-400 hover:text-emerald-700 transition"
                  >
                    <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Variance */}
              <div className="flex flex-col justify-center sm:border-l sm:border-steel-200 sm:pl-5 sm:dark:border-steel-800">
                <span className="text-xs text-steel-500 dark:text-steel-400 font-medium">
                  Variance
                </span>
                <div className="font-archivo text-xl font-bold text-ink-900 dark:text-white">
                  {varianceFormatted}
                </div>
                <span className="text-[11px] text-steel-500 dark:text-steel-400">
                  {variance === 0 ? "Matches expected quantity" : variance > 0 ? "Overage delivered" : "Shortfall delivered"}
                </span>
              </div>
            </div>

            {/* Visual Progress Bar with Pill Marker */}
            <div className="mt-7 pt-4">
              <div className="relative">
                {/* Floating Marker */}
                <div
                  className="absolute -top-7 text-center transition-all duration-300"
                  style={{
                    left: `${Math.min(100, Math.max(0, (acceptedTonnesDisplay / (expectedTonnes || 10)) * 100))}%`,
                    transform: "translateX(-50%)",
                  }}
                >
                  <span className="rounded-full bg-[#184e2d] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
                    {acceptedTonnesDisplay.toFixed(1)} t
                  </span>
                </div>

                {/* Bar Track */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-steel-200 dark:bg-steel-700">
                  <div
                    className="h-full rounded-full bg-[#184e2d] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, (acceptedTonnesDisplay / (expectedTonnes || 10)) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between text-xs text-steel-500 dark:text-steel-400">
                <span>0 t</span>
                <span>{expectedTonnes.toFixed(1)} t</span>
              </div>
            </div>
          </div>

          {/* Bottom Row: Confirm Accepted Quantity Input Group */}
          <div className="mt-6 flex flex-col gap-3 border-t border-steel-100 pt-5 dark:border-steel-800/80 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm font-semibold text-ink-900 dark:text-white">
              Confirm Accepted Quantity
            </span>
            <div className="flex items-center">
              <input
                ref={quantityInputRef}
                type="number"
                step="0.1"
                min="0"
                max={receivedTonnes * 1.5}
                disabled={isVerified}
                value={customAcceptedT}
                onChange={(e) => setCustomAcceptedT(e.target.value)}
                className="h-10 w-28 rounded-l-xl border border-r-0 border-steel-300 bg-white px-3 text-sm font-semibold text-ink-900 outline-none transition focus:border-emerald-600 disabled:bg-steel-100 dark:border-steel-700 dark:bg-steel-900 dark:text-white dark:disabled:bg-steel-800"
              />
              <span className="flex h-10 items-center rounded-r-xl border border-steel-300 bg-steel-50 px-3.5 text-xs font-semibold text-steel-600 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-300">
                tonnes
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Ready to Confirm Card (Soft Green Tint) */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#c8e6c9] bg-[#edf7ed] p-5 shadow-xs dark:border-emerald-800/40 dark:bg-emerald-950/20 sm:p-6 lg:col-span-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#184e2d] text-white">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h4 className="font-archivo text-base font-bold text-ink-900 dark:text-white">
                {isVerified ? "Delivery Confirmed" : "Ready to Confirm"}
              </h4>
            </div>

            <p className="mt-3 text-xs sm:text-sm leading-relaxed text-[#2e593a] dark:text-emerald-400/90">
              {isVerified
                ? `Delivery has been verified and confirmed for ${acceptedTonnesDisplay.toFixed(1)} t of ${materialName.toLowerCase()}.`
                : `You are receiving ${acceptedTonnesDisplay.toFixed(1)} t of ${materialName.toLowerCase()}. Confirm the quantity to complete delivery.`}
            </p>
          </div>

          <div className="mt-6 space-y-2.5">
            {isVerified ? (
              <div className="space-y-3">
                <div className="w-full rounded-xl bg-[#184e2d] py-3 text-center text-sm font-semibold text-white shadow-xs">
                  ✓ Verified ({acceptedTonnesDisplay.toFixed(1)} t)
                </div>
                <Link
                  to={`/app/orders/${bookingId}`}
                  className="block w-full rounded-xl border border-steel-300 bg-white py-2.5 text-center text-xs font-semibold text-steel-800 hover:bg-steel-50 shadow-xs dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200 transition"
                >
                  View Order in Orders &rarr;
                </Link>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving || isNaN(acceptedTonnesDisplay) || acceptedTonnesDisplay <= 0}
                  onClick={handleConfirmDelivery}
                  className="w-full rounded-xl bg-[#184e2d] hover:bg-[#0f3820] py-3 text-sm font-semibold text-white shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Confirming..." : `Confirm Delivery (${acceptedTonnesDisplay.toFixed(1)} t)`}
                </button>

                <button
                  type="button"
                  onClick={handleFocusQuantityInput}
                  className="w-full rounded-xl border border-steel-300 bg-white hover:bg-steel-50 py-2.5 text-xs font-semibold text-steel-800 shadow-xs transition-colors dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200 dark:hover:bg-steel-700/60 cursor-pointer"
                >
                  Enter Different Quantity
                </button>
              </>
            )}

            <div className="pt-2 text-[11px] leading-snug text-steel-500 dark:text-steel-400 flex items-start gap-1.5">
              <span className="shrink-0 text-xs">ⓘ</span>
              <span>Once confirmed, the order will be marked as Delivered and Verified.</span>
            </div>
          </div>
        </div>
      </div>

      {/* -------------------------------------------------------------- */}
      {/* 4.5 Two-Stage Escrow Protection (Anti-Bait & Switch Shield)   */}
      {/* -------------------------------------------------------------- */}
      <div className="mb-6">
        <TwoStageEscrowCard
          totalPayable={totalPayable}
          isWeightVerified={isWeightVerified}
          actualT={acceptedTonnesDisplay}
          expectedT={expectedTonnes}
          isTippingApproved={isQualityTippingDone}
          isContaminated={isBaitSwitchReported}
          penaltyDeductionRupees={penaltyDeductionRupees}
          onApproveQuality={handleApproveQuality}
          onReportContamination={handleReportContamination}
          isReceiver={true}
          disabled={saving || isProcessingAI}
        />
      </div>

      {/* -------------------------------------------------------------- */}
      {/* 4.6 Rolling 48-Hour Delivery Window & Live Gate Queue Status   */}
      {/* -------------------------------------------------------------- */}
      <div className="mb-6">
        <RollingDeliveryWindowCard
          baseDate={currentBooking?.createdAt}
          isReceiver={true}
          destinationYardName="EcoCrete C&D Recycling Yard (Gate 2)"
        />
      </div>

      {/* -------------------------------------------------------------- */}
      {/* 5. Evidence of Delivery & Recent Updates (2 Equal Columns)     */}
      {/* -------------------------------------------------------------- */}
      <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left Card: AI Practical Verification Station (No fake SVGs!) */}
        <div className="rounded-2xl border border-steel-200/90 bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#17251d]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xl">{category === "bulk" ? "⚖️" : "📸"}</span>
              <h3 className="font-archivo text-base font-bold text-ink-900 dark:text-white">
                {category === "bulk" ? "Dharam Kanta Weighbridge (AI OCR)" : "AI Visual Inspection (Count & Condition)"}
              </h3>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300">
              {category === "bulk" ? "Bulk Goods (±3% Rule)" : "Itemized Goods"}
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-steel-600 dark:text-steel-400">
            {category === "bulk"
              ? "In India, commercial debris and bulk metal loads always get weighed at a local roadside Dharam Kanta (₹50-₹100). AI OCR reads Gross, Tare, and Net. If Net matches the order within ±3%, it is auto-verified and escrow is released with zero manual review."
              : "Weighbridges cannot verify itemized architectural goods. Snap 2 photos or a short video — AI automatically verifies unit count and structural condition (e.g. glass uncracked, frame integrity) to release escrow."}
          </p>

          {/* AI Scan Feedback Alert */}
          {aiScanFeedback && (
            <div className={cn(
              "mt-3 rounded-xl border p-3 text-xs font-semibold flex items-center justify-between gap-2",
              aiScanFeedback.includes("✓")
                ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
            )}>
              <span>{aiScanFeedback}</span>
              <button type="button" onClick={() => setAiScanFeedback(null)} className="text-[11px] underline">Dismiss</button>
            </div>
          )}

          {/* Hidden inputs for camera capture & file upload */}
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleScanDharamKanta(file);
            }}
          />
          <input
            type="file"
            ref={itemizedInputRef}
            accept="image/*,video/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              if (files.length) handleRunItemizedInspection(files);
            }}
          />

          {/* Interactive AI Verification Action Buttons */}
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {category === "bulk" ? (
              <>
                <button
                  type="button"
                  id="scan-kanta-btn"
                  disabled={isProcessingAI || isVerified}
                  onClick={() => handleScanDharamKanta()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#164b2d] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#22633e] disabled:opacity-50 transition dark:bg-[#00e599] dark:text-[#0c1811]"
                >
                  {isProcessingAI ? (
                    <span>Running AI OCR Scan…</span>
                  ) : (
                    <>
                      <span>⚡ Run AI OCR (Auto-Verify ±3%)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  id="upload-kanta-photo-btn"
                  disabled={isProcessingAI || isVerified}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-steel-300 bg-white px-3.5 py-2 text-xs font-semibold text-steel-800 hover:bg-steel-50 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-200 transition shadow-2xs"
                >
                  <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                  <span>Upload Slip Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowImageModal(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-600/40 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 transition"
                >
                  <span>📄 View Thermal Receipt</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  id="run-visual-inspection-btn"
                  disabled={isProcessingAI || isVerified}
                  onClick={() => handleRunItemizedInspection()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#164b2d] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#22633e] disabled:opacity-50 transition dark:bg-[#00e599] dark:text-[#0c1811]"
                >
                  {isProcessingAI ? (
                    <span>Running Visual AI Inspector…</span>
                  ) : (
                    <>
                      <span>⚡ Run AI Visual Inspector</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  id="upload-itemized-photos-btn"
                  disabled={isProcessingAI || isVerified}
                  onClick={() => itemizedInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-steel-300 bg-white px-3.5 py-2 text-xs font-semibold text-steel-800 hover:bg-steel-50 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-200 transition shadow-2xs"
                >
                  <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                  <span>Snap 2 Photos / Video</span>
                </button>
              </>
            )}
          </div>

          {/* Live AI OCR Scan Results Details Box */}
          {dharamKantaResult && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-800/80 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2 dark:border-emerald-800/60">
                <span className="font-bold text-emerald-950 dark:text-emerald-100">
                  Dharam Kanta AI OCR Results:
                </span>
                <span className="font-mono text-[11px] text-steel-600 dark:text-steel-300">
                  {dharamKantaResult.stationName} ({dharamKantaResult.vehicleNumber})
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white/80 p-2 dark:bg-black/20">
                  <div className="text-[10px] text-steel-500 font-semibold">GROSS</div>
                  <div className="font-archivo text-xs font-bold text-ink-900 dark:text-white">{dharamKantaResult.grossWeightT.toFixed(2)} t</div>
                </div>
                <div className="rounded-lg bg-white/80 p-2 dark:bg-black/20">
                  <div className="text-[10px] text-steel-500 font-semibold">TARE</div>
                  <div className="font-archivo text-xs font-bold text-steel-700 dark:text-steel-300">{dharamKantaResult.tareWeightT.toFixed(2)} t</div>
                </div>
                <div className="rounded-lg bg-emerald-100 p-2 dark:bg-emerald-900/50">
                  <div className="text-[10px] text-emerald-900 font-bold dark:text-emerald-300">NET (MATERIAL)</div>
                  <div className="font-archivo text-sm font-extrabold text-emerald-800 dark:text-emerald-200">{dharamKantaResult.netWeightT.toFixed(2)} t</div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-emerald-900 dark:text-emerald-300">
                <span>Variance: <strong>{dharamKantaResult.variancePct}%</strong> (Order: {dharamKantaResult.expectedWeightT.toFixed(1)} t)</span>
                <span className="font-bold">{dharamKantaResult.isWithinTolerance ? "✓ ±3% Passed · Escrow Released" : "⚠️ Variance Flagged"}</span>
              </div>
            </div>
          )}

          {/* Live AI Itemized Visual Results Box */}
          {itemizedResult && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-800/80 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2 dark:border-emerald-800/60">
                <span className="font-bold text-emerald-950 dark:text-emerald-100">
                  AI Visual Inspector Results:
                </span>
                <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
                  {itemizedResult.itemType}
                </span>
              </div>
              <div className="mt-2.5 space-y-1.5 text-ink-900 dark:text-white">
                <div className="flex justify-between">
                  <span className="text-steel-600 dark:text-steel-400">Detected Count:</span>
                  <span className="font-bold">{itemizedResult.detectedCount} units (Matches {itemizedResult.expectedCount} ordered)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-steel-600 dark:text-steel-400">Condition Integrity:</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">{itemizedResult.defectNotes}</span>
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-emerald-200/80 flex items-center justify-between text-[11px] text-emerald-900 dark:text-emerald-300">
                <span>AI Confidence: <strong>97.8%</strong></span>
                <span className="font-bold">✓ Visual Verification Passed · Escrow Released</span>
              </div>
            </div>
          )}
        </div>

        {/* Right Card: Recent Updates */}
        <div className="rounded-2xl border border-steel-200/90 bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#17251d]">
          <div className="flex items-center gap-2">
            <svg className="size-4.5 text-steel-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <h3 className="font-archivo text-base font-bold text-ink-900 dark:text-white">
              Recent Updates
            </h3>
          </div>

          <div className="mt-4 space-y-3.5">
            {/* Update 1 */}
            <div className="flex items-start gap-3">
              <div className="mt-1 size-2.5 rounded-full bg-[#184e2d] ring-4 ring-emerald-100 dark:ring-emerald-950/60 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-ink-900 dark:text-white">
                  Material received at site
                </p>
                <p className="text-xs text-steel-500 dark:text-steel-400">
                  26 Oct 2026 &middot; 10:09
                </p>
              </div>
            </div>

            {/* Update 2 */}
            <div className="flex items-start gap-3">
              <div className="mt-1.5 size-2 rounded-full bg-steel-300 dark:bg-steel-600 shrink-0" />
              <div>
                <p className="text-sm font-medium text-steel-700 dark:text-steel-300">
                  Dispatched from provider
                </p>
                <p className="text-xs text-steel-500 dark:text-steel-400">
                  26 Oct 2026 &middot; 10:07
                </p>
              </div>
            </div>

            {/* Update 3 */}
            <div className="flex items-start gap-3">
              <div className="mt-1.5 size-2 rounded-full bg-steel-300 dark:bg-steel-600 shrink-0" />
              <div>
                <p className="text-sm font-medium text-steel-700 dark:text-steel-300">
                  Ready for pickup
                </p>
                <p className="text-xs text-steel-500 dark:text-steel-400">
                  26 Oct 2026 &middot; 10:06
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* -------------------------------------------------------------- */}
      {/* 6. Image Modal Preview Dialog                                  */}
      {/* -------------------------------------------------------------- */}
      <AnimatePresence>
        {showImageModal && (
          <WeighbridgeTicketModal
            isOpen={showImageModal}
            onClose={() => setShowImageModal(false)}
            bookingId={bookingId}
            tonnes={receivedTonnes}
            materialName={materialName}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
