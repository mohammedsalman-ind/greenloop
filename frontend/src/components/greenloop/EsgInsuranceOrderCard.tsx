import React, { useState } from "react";
import {
  generatePlatformMoat,
  downloadEsgCertificatePdf,
  downloadTransitInsurancePdf,
  type PlatformMoatRecord,
} from "@/utils/platformMoat";
import { PlatformValueShieldModal } from "./PlatformValueShieldModal";
import { CircularityCertificateModal } from "./CircularityCertificateModal";
import { CorporateComplianceHubModal } from "./CorporateComplianceHubModal";

interface EsgInsuranceOrderCardProps {
  bookingId: string;
  totalOrderValue: number;
  materialType?: string;
  materialName?: string;
  tonnes: number;
  vehicleNumber?: string;
  supplierName?: string;
  recipientName?: string;
}

export const EsgInsuranceOrderCard: React.FC<EsgInsuranceOrderCardProps> = ({
  bookingId,
  totalOrderValue,
  materialType,
  materialName,
  tonnes,
  vehicleNumber = "DL 01 GL 4482",
  supplierName,
  recipientName,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [showCertModal, setShowCertModal] = useState(false);
  const [showCorporateModal, setShowCorporateModal] = useState(false);
  const [downloadingEsg, setDownloadingEsg] = useState(false);
  const [downloadingIns, setDownloadingIns] = useState(false);

  const moatRecord: PlatformMoatRecord = generatePlatformMoat({
    bookingId,
    totalOrderValue,
    materialType,
    materialName,
    quantityTonnes: tonnes,
    vehicleNumber,
    origin: supplierName,
    destination: recipientName,
  });

  const handleDownloadEsg = async () => {
    setDownloadingEsg(true);
    try {
      await downloadEsgCertificatePdf(moatRecord);
    } catch (err) {
      console.error("ESG download failed", err);
    } finally {
      setDownloadingEsg(false);
    }
  };

  const handleDownloadIns = async () => {
    setDownloadingIns(true);
    try {
      await downloadTransitInsurancePdf(moatRecord);
    } catch (err) {
      console.error("Insurance download failed", err);
    } finally {
      setDownloadingIns(false);
    }
  };

  return (
    <div className="rounded-2xl border border-blue-500/20 bg-gradient-to-br from-blue-50/40 via-white to-emerald-50/40 p-5 shadow-xs dark:border-blue-500/20 dark:from-blue-950/20 dark:via-[#16271e] dark:to-steel-900/60 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3 dark:border-steel-800">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-blue-700 text-white shadow-2xs font-bold text-xs">
            ESG
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                Municipal ESG Certificate &amp; Transit Cargo Insurance
              </h4>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Included in 2% Fee
              </span>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              The non-negotiable legal protections that cash / WhatsApp deals cannot provide
            </p>
          </div>
        </div>

        <span className="rounded-md bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          MCD Building Permit Clearance Active
        </span>
      </div>

      {/* Two Columns: ESG Metrics & Transit Cargo Insurance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left Column: Official Municipal ESG & Carbon Offset */}
        <div className="rounded-xl border border-emerald-200 bg-white p-4 dark:border-steel-800 dark:bg-[#132219] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-gray-100 pb-2 dark:border-steel-700">
              <div className="flex items-center gap-1.5">
                <span className="text-base">📜</span>
                <span className="font-bold text-xs text-emerald-950 dark:text-emerald-200">
                  Municipal ESG &amp; Carbon Offset
                </span>
              </div>
              <span className="text-[10px] font-mono text-gray-500">
                {moatRecord.certificateNumber}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950/40">
                <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-semibold block">CO₂ AVOIDED</span>
                <span className="font-archivo text-sm sm:text-base font-extrabold text-emerald-950 dark:text-white">
                  {moatRecord.esgMetrics.carbonSavedTco2e} t
                </span>
              </div>

              <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950/40">
                <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-semibold block">LANDFILL SAVED</span>
                <span className="font-archivo text-sm sm:text-base font-extrabold text-emerald-950 dark:text-white">
                  {moatRecord.esgMetrics.landfillDivertedM3} m³
                </span>
              </div>

              <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950/40">
                <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-semibold block">IGBC CREDITS</span>
                <span className="font-archivo text-sm sm:text-base font-extrabold text-emerald-950 dark:text-white">
                  {moatRecord.esgMetrics.igbcCreditPoints} Pts
                </span>
              </div>
            </div>

            <p className="mt-2.5 text-[11px] text-gray-600 dark:text-gray-300 leading-snug">
              Required for municipal <strong>Occupancy Certificate (OC)</strong> and C&amp;D Waste Rules 2016 clearance. Cash deals leave zero audit trail, blocking building permits.
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-steel-700 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[10px] text-gray-500">DPCC &amp; MCD 2016 Compliant</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                id="order-view-cert-modal-btn"
                onClick={() => setShowCertModal(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-850 px-2 py-1 text-xs font-bold transition shadow-2xs dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <span>🏛️ Certificate</span>
              </button>
              <button
                type="button"
                id="order-download-esg-btn"
                disabled={downloadingEsg}
                onClick={handleDownloadEsg}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1 text-xs font-bold transition dark:bg-emerald-600"
              >
                <span>{downloadingEsg ? "Generating…" : "📥 PDF"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Transit Micro-Insurance Protection */}
        <div className="rounded-xl border border-blue-200 bg-white p-4 dark:border-steel-800 dark:bg-[#132219] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-gray-100 pb-2 dark:border-steel-700">
              <div className="flex items-center gap-1.5">
                <span className="text-base">🛡️</span>
                <span className="font-bold text-xs text-blue-950 dark:text-blue-200">
                  Transit Cargo Insurance
                </span>
              </div>
              <span className="text-[10px] font-mono text-gray-500">
                Go Digit (IRDAI #158)
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between bg-blue-50 p-2.5 rounded-lg dark:bg-blue-950/40">
              <div>
                <span className="text-[10px] text-blue-800 dark:text-blue-300 block font-semibold">ALL-RISK SUM INSURED</span>
                <span className="font-archivo text-base sm:text-lg font-bold text-blue-950 dark:text-white">
                  ₹{moatRecord.insurance.sumInsuredRupees.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-gray-500 block">Vehicle Covered:</span>
                <span className="font-mono text-xs font-bold text-gray-900 dark:text-white">
                  {moatRecord.insurance.vehicleNumber}
                </span>
              </div>
            </div>

            <p className="mt-2.5 text-[11px] text-gray-600 dark:text-gray-300 leading-snug">
              Covers highway overturning, truck collision, fire, and load spill on NH-48. If the truck flips, GreenLoop reimburses the contractor 100%. Cash deals result in total loss.
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-steel-700 flex items-center justify-between">
            <span className="text-[10px] text-gray-500">24x7 Claims: 1800-258-4242</span>
            <button
              type="button"
              id="order-download-insurance-btn"
              disabled={downloadingIns}
              onClick={handleDownloadIns}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white px-2.5 py-1 text-xs font-bold transition dark:bg-blue-600"
            >
              <span>{downloadingIns ? "Generating…" : "📥 Policy Certificate"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Explainer Bar with Comparison Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100 dark:border-steel-800 text-xs">
        <span className="text-gray-600 dark:text-gray-300 flex items-center gap-1">
          <span>💡</span>
          <span>Why GreenLoop's 2% Platform Fee (₹{moatRecord.platformFeeRupees.toLocaleString("en-IN")}) is cheaper than a direct cash deal</span>
        </span>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            id="order-open-corporate-hub-btn"
            onClick={() => setShowCorporateModal(true)}
            className="font-bold text-slate-800 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-400 cursor-pointer"
          >
            🏢 Corporate WMP (₹9,999/mo)
          </button>
          <span>·</span>
          <button
            type="button"
            id="order-view-moat-comparison-btn"
            onClick={() => setShowModal(true)}
            className="font-bold text-emerald-800 hover:underline dark:text-emerald-400 cursor-pointer"
          >
            View Cash Comparison Matrix →
          </button>
        </div>
      </div>

      {/* Deep Dive Cash Comparison Modal */}
      <PlatformValueShieldModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        moatRecord={moatRecord}
      />

      {/* Single Transaction Circularity Certificate Modal (Free) */}
      <CircularityCertificateModal
        isOpen={showCertModal}
        onClose={() => setShowCertModal(false)}
        bookingId={bookingId}
        projectName={recipientName || "Delhi-NCR Infrastructure Project"}
        developerOrContractor={supplierName || "Registered Concessionaire"}
        materialType={materialType}
        materialName={materialName}
        quantityTonnes={tonnes}
        orderValueRupees={totalOrderValue}
      />

      {/* Corporate Compliance & WMP Enterprise Hub Modal (₹9,999/mo) */}
      <CorporateComplianceHubModal
        isOpen={showCorporateModal}
        onClose={() => setShowCorporateModal(false)}
      />
    </div>
  );
};

