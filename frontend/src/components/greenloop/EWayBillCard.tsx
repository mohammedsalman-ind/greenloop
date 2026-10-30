import React, { useState } from "react";
import { generateEWayBill, downloadEWayBillPdf, type EWayBillRecord } from "@/utils/ewayBill";
import { EWayBillModal } from "./EWayBillModal";

interface EWayBillCardProps {
  bookingId: string;
  materialType?: string;
  materialName?: string;
  tonnes: number;
  totalAmountRupees: number;
  vehicleNumber?: string;
  supplierName?: string;
  supplierAddress?: string;
  recipientName?: string;
  recipientAddress?: string;
}

export const EWayBillCard: React.FC<EWayBillCardProps> = ({
  bookingId,
  materialType,
  materialName,
  tonnes,
  totalAmountRupees,
  vehicleNumber = "DL 01 GL 4482",
  supplierName,
  supplierAddress,
  recipientName,
  recipientAddress,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const ewbRecord: EWayBillRecord = generateEWayBill({
    bookingId,
    materialType,
    materialName,
    quantityTonnes: tonnes,
    taxableValue: totalAmountRupees,
    vehicleNumber,
    supplierName,
    supplierAddress,
    recipientName,
    recipientAddress,
  });

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadEWayBillPdf(ewbRecord);
    } catch (err) {
      console.error("PDF download failed", err);
    } finally {
      setDownloading(false);
    }
  };

  const whatsappText = encodeURIComponent(
    `Official GST E-Way Bill & Delivery Challan for Vehicle ${ewbRecord.partB.vehicleNumber}:\nE-Way Bill No: ${ewbRecord.ewbFormattedNumber}\nHSN: ${ewbRecord.partA.hsnCode} (${ewbRecord.partA.taxBreakdown.gstRatePct}% GST)\nConsignment Value: ₹${ewbRecord.partA.taxBreakdown.totalInvoiceAmount.toLocaleString("en-IN")}\nDriver Mobile View: ${window.location.origin}/t/${bookingId}`
  );

  return (
    <div className="rounded-2xl border border-emerald-600/20 bg-gradient-to-br from-emerald-50/60 via-white to-steel-50/30 p-5 shadow-xs dark:border-emerald-500/20 dark:from-emerald-950/20 dark:via-[#16271e] dark:to-steel-900/60">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3 dark:border-steel-800">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[#0f3c28] text-white shadow-2xs dark:bg-emerald-600 font-bold text-xs">
            GST
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                GST E-Way Bill &amp; Delivery Challan
              </h4>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Rule 138 Compliant
              </span>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Guaranteed legal transit protection against GST Flying Squad seizure and 200% penalty
            </p>
          </div>
        </div>

        <span className="rounded-md bg-blue-100 px-2.5 py-0.5 text-[11px] font-mono font-bold text-blue-900 dark:bg-blue-950 dark:text-blue-200">
          HSN {ewbRecord.partA.hsnCode} ({ewbRecord.partA.taxBreakdown.gstRatePct}% GST)
        </span>
      </div>

      {/* Metrics Row */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-gray-200 bg-white p-2.5 dark:border-steel-800 dark:bg-[#132219]">
          <span className="text-[10px] text-gray-500 block font-medium">e-Way Bill No.</span>
          <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm">
            {ewbRecord.ewbFormattedNumber}
          </span>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-2.5 dark:border-steel-800 dark:bg-[#132219]">
          <span className="text-[10px] text-gray-500 block font-medium">Consignment Value</span>
          <span className="font-archivo font-bold text-gray-900 dark:text-white text-xs sm:text-sm">
            ₹{ewbRecord.partA.taxBreakdown.totalInvoiceAmount.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-2.5 dark:border-steel-800 dark:bg-[#132219]">
          <span className="text-[10px] text-gray-500 block font-medium">Transit Vehicle</span>
          <span className="font-mono font-bold text-gray-900 dark:text-white text-xs sm:text-sm">
            {ewbRecord.partB.vehicleNumber}
          </span>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-2.5 dark:border-steel-800 dark:bg-[#132219]">
          <span className="text-[10px] text-gray-500 block font-medium">GST Classification</span>
          <span className="font-bold text-gray-800 dark:text-gray-200 text-xs">
            {ewbRecord.partA.taxBreakdown.isInterState ? "Inter-State (IGST)" : "Intra-State (CGST+SGST)"}
          </span>
        </div>
      </div>

      {/* Explainer Note */}
      <div className="mt-3 flex items-start gap-2 rounded-xl bg-gray-50/80 p-3 text-[11px] text-gray-600 border border-gray-200/60 dark:bg-steel-900/40 dark:border-steel-800 dark:text-gray-300">
        <span className="text-sm shrink-0">⚖️</span>
        <div>
          <strong className="text-gray-900 dark:text-white">Why is this essential?</strong> In India, transporting commercial cargo worth over ₹50,000 without an official government E-Way Bill risks instant vehicle seizure and a <strong>200% tax penalty</strong> by the Commercial Tax Department Flying Squad. GreenLoop auto-generates this compliant Form GST EWB-01 so the driver can proceed with zero police hassle.
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-4 pt-3 border-t border-gray-100 dark:border-steel-800 flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
          Statutory Transit Documents:
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`https://wa.me/?text=${whatsappText}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 transition dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
          >
            <span>📲 Send to Driver</span>
          </a>

          <button
            type="button"
            id="download-ewb-card-btn"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 transition dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            <span>📥 {downloading ? "Generating…" : "Download PDF"}</span>
          </button>

          <button
            type="button"
            id="view-ewb-modal-btn"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f3c28] hover:bg-[#165037] text-white px-3.5 py-1.5 text-xs font-bold shadow-xs transition dark:bg-emerald-700 dark:hover:bg-emerald-800 cursor-pointer"
          >
            <span>📄 View Official E-Way Bill</span>
          </button>
        </div>
      </div>

      {/* Full Screen / Pop-up Official E-Way Bill Modal */}
      <EWayBillModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        record={ewbRecord}
      />
    </div>
  );
};

