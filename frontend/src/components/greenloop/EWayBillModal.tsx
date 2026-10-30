import React, { useState } from "react";
import { type EWayBillRecord, downloadEWayBillPdf } from "@/utils/ewayBill";

interface EWayBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  record: EWayBillRecord;
}

export const EWayBillModal: React.FC<EWayBillModalProps> = ({ isOpen, onClose, record }) => {
  const [downloading, setDownloading] = useState(false);

  if (!isOpen) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadEWayBillPdf(record);
    } catch (err) {
      console.error("Failed to generate PDF", err);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ewb-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl my-auto overflow-hidden rounded-2xl bg-white shadow-2xl border border-steel-200 dark:border-steel-700 dark:bg-[#121f17] text-gray-900 dark:text-gray-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* National Portal Top Brand Header */}
        <div className="bg-[#0f3c28] px-5 py-3.5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold text-xs uppercase tracking-tight">
              EWB
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="ewb-modal-title" className="font-archivo text-base font-bold text-white tracking-wide">
                  e-Way Bill System
                </h3>
                <span className="rounded-md bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200 border border-emerald-400/30">
                  GST EWB-01
                </span>
              </div>
              <p className="text-[11px] text-emerald-100 font-normal">
                Government of India · Goods and Services Tax Network (GSTN)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-emerald-200 hover:bg-emerald-800 hover:text-white transition cursor-pointer"
          >
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 max-h-[80vh] overflow-y-auto space-y-4">
          {/* Statutory Shield Alert */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-3.5 dark:bg-emerald-950/30 dark:border-emerald-800">
            <div className="flex items-start gap-2.5">
              <span className="text-lg">🛡️</span>
              <div className="text-xs">
                <div className="flex items-center gap-2">
                  <strong className="text-[#0f3c28] dark:text-emerald-300 font-bold">
                    Official GST Compliance Shield
                  </strong>
                  <span className="rounded-full bg-emerald-200/80 px-2 py-0.5 text-[9px] font-bold text-[#0f3c28]">
                    {record.isEwbMandatory ? "Rule 138 Active (> ₹50k)" : "Rule 55 Challan (< ₹50k)"}
                  </span>
                </div>
                <p className="text-gray-700 dark:text-gray-300 mt-1 leading-relaxed">
                  {record.complianceShieldNotice}
                </p>
              </div>
            </div>
          </div>

          {/* Section 1: E-Way Bill Number & Key Timestamps */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-steel-800 dark:bg-[#16271e]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200/80 pb-3 dark:border-steel-700">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  e-Way Bill Number
                </span>
                <p className="font-mono text-lg sm:text-xl font-bold text-[#0f3c28] dark:text-emerald-400">
                  {record.ewbFormattedNumber}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Valid For Transit Until
                </span>
                <p className="text-xs font-bold text-gray-900 dark:text-white">
                  {record.validUntil} ({record.validityDays} Day)
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <span className="text-[10px] text-gray-500">Document Type</span>
                <p className="font-semibold text-gray-900 dark:text-white">{record.documentType}</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Document No.</span>
                <p className="font-semibold text-gray-900 dark:text-white font-mono">{record.documentNumber}</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Supply Type</span>
                <p className="font-semibold text-gray-900 dark:text-white">{record.subSupplyType}</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Generated Date</span>
                <p className="font-semibold text-gray-900 dark:text-white">{record.ewbDate.split(",")[0]}</p>
              </div>
            </div>
          </div>

          {/* Section 2: Consignor & Consignee GST Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* Consignor (From) */}
            <div className="rounded-xl border border-gray-200 bg-white p-3.5 dark:border-steel-800 dark:bg-[#16271e]">
              <span className="text-[10px] font-bold uppercase text-[#0f3c28] dark:text-emerald-400">
                From: Dispatch Demolition Site
              </span>
              <p className="font-bold text-gray-900 dark:text-white mt-1 text-sm">{record.partA.fromTradeName}</p>
              <p className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                GSTIN: {record.partA.fromGstin}
              </p>
              <p className="text-gray-600 dark:text-gray-300 mt-1 leading-snug">
                {record.partA.fromAddress}
              </p>
            </div>

            {/* Consignee (To) */}
            <div className="rounded-xl border border-gray-200 bg-white p-3.5 dark:border-steel-800 dark:bg-[#16271e]">
              <span className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                To: Receiving Recycling Facility
              </span>
              <p className="font-bold text-gray-900 dark:text-white mt-1 text-sm">{record.partA.toTradeName}</p>
              <p className="font-mono text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                GSTIN: {record.partA.toGstin}
              </p>
              <p className="text-gray-600 dark:text-gray-300 mt-1 leading-snug">
                {record.partA.toAddress}
              </p>
            </div>
          </div>

          {/* Section 3: HSN Code & GST Calculation */}
          <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-steel-800 dark:bg-[#16271e] text-xs space-y-2">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2 dark:border-steel-700">
              <span className="font-bold text-gray-900 dark:text-white">
                Goods Specification &amp; Statutory GST Breakdown
              </span>
              <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-900 dark:bg-blue-950 dark:text-blue-200">
                HSN {record.partA.hsnCode}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div>
                <span className="text-[10px] text-gray-500">Material</span>
                <p className="font-bold text-gray-900 dark:text-white">{record.partA.materialName}</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Weight</span>
                <p className="font-bold text-gray-900 dark:text-white">{record.partA.quantityTonnes.toFixed(1)} MT</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Taxable Value</span>
                <p className="font-bold text-gray-900 dark:text-white">₹{record.partA.taxableValueRupees.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">GST Rate</span>
                <p className="font-bold text-emerald-700 dark:text-emerald-400">
                  {record.partA.taxBreakdown.gstRatePct}% ({record.partA.taxBreakdown.isInterState ? "IGST" : "CGST+SGST"})
                </p>
              </div>
            </div>

            <div className="mt-2 rounded-lg bg-gray-50 p-2.5 dark:bg-[#132219] flex flex-wrap items-center justify-between gap-2 border border-gray-100 dark:border-steel-700">
              <span className="text-gray-600 dark:text-gray-300">
                {record.partA.taxBreakdown.isInterState ? (
                  <>Inter-State Supply (IGST {record.partA.taxBreakdown.igstPct}%): <strong>₹{record.partA.taxBreakdown.igstAmount.toLocaleString("en-IN")}</strong></>
                ) : (
                  <>Intra-State Supply (CGST {record.partA.taxBreakdown.cgstPct}%: ₹{record.partA.taxBreakdown.cgstAmount.toLocaleString("en-IN")} + SGST {record.partA.taxBreakdown.sgstPct}%: ₹{record.partA.taxBreakdown.sgstAmount.toLocaleString("en-IN")})</>
                )}
              </span>
              <div className="text-right">
                <span className="text-[10px] text-gray-500 block">Total Consignment Value:</span>
                <span className="font-archivo text-sm font-extrabold text-[#0f3c28] dark:text-emerald-400">
                  ₹{record.partA.taxBreakdown.totalInvoiceAmount.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>

          {/* Section 4: Part-B Transporter & Vehicle */}
          <div className="rounded-xl border border-gray-200 bg-white p-3.5 dark:border-steel-800 dark:bg-[#16271e] text-xs">
            <span className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">
              Part B: Vehicle &amp; Transporter Authorization
            </span>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <span className="text-[10px] text-gray-500">Vehicle Registration</span>
                <p className="font-bold text-gray-900 dark:text-white font-mono">{record.partB.vehicleNumber}</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Transporter Fleet</span>
                <p className="font-bold text-gray-900 dark:text-white">{record.partB.transporterName}</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Approx. Distance</span>
                <p className="font-bold text-gray-900 dark:text-white">{record.partB.approxDistanceKm} KM</p>
              </div>
              <div>
                <span className="text-[10px] text-gray-500">Driver Mobile</span>
                <p className="font-bold text-gray-900 dark:text-white">{record.partB.driverContact}</p>
              </div>
            </div>
          </div>

          {/* Scannable Verification QR Stamp */}
          <div className="rounded-xl border-2 border-dashed border-emerald-600/40 bg-emerald-50/50 p-3.5 dark:bg-emerald-950/20 text-xs flex flex-col sm:flex-row items-center gap-3">
            <div className="size-20 shrink-0 bg-white p-1 rounded-lg border border-emerald-300 dark:border-emerald-700 flex items-center justify-center">
              {/* Authentic QR Stamp Visual Representation */}
              <div className="text-center font-mono text-[9px] text-[#0f3c28]">
                <div className="font-bold">EWB QR</div>
                <div className="text-[7px] leading-tight text-gray-500 mt-1">NIC-GOV-VERIFIED</div>
                <div className="text-[8px] font-bold mt-1">✓ PASSED</div>
              </div>
            </div>
            <div className="flex-1 text-center sm:text-left">
              <strong className="text-emerald-950 dark:text-emerald-200 block text-xs">
                Official GST Flying Squad Handheld QR Verification Stamp
              </strong>
              <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5 font-mono break-all">
                {record.qrPayload}
              </p>
              <p className="text-[10px] text-emerald-800 dark:text-emerald-300 mt-1">
                Officers may scan this barcode directly from the driver's phone screen or verify at ewaybillgst.gov.in.
              </p>
            </div>
          </div>
        </div>

        {/* Modal Action Footer */}
        <div className="border-t border-gray-200 bg-gray-50 px-5 py-3.5 dark:border-steel-700 dark:bg-[#16271e] flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Form GST EWB-01 · Generated via GreenLoop GST Compliance Engine
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 transition shadow-2xs dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
            >
              🖨️ Print Slip
            </button>

            <button
              type="button"
              id="download-ewb-pdf-btn"
              disabled={downloading}
              onClick={handleDownload}
              className="rounded-xl bg-[#0f3c28] hover:bg-[#165037] text-white px-4 py-2 text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer dark:bg-[#1a5f40]"
            >
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>{downloading ? "Generating PDF…" : "📥 Download Official PDF"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

