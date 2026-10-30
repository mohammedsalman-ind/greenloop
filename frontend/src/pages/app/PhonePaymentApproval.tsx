import { useState, useEffect } from "react";
import { useParams, Link } from "react-router";
import QRCode from "qrcode";
import PageMeta from "@/components/common/PageMeta";

interface PaymentSession {
  reference: string;
  attemptId: string;
  bookingId: string;
  merchantName: string;
  materialName: string;
  amountMinor: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "adjustment" | "disputed";
  paidAt?: string;
  transactionReference?: string;
  createdAt: string;
  isDemo: boolean;
}

export default function PhonePaymentApproval() {
  const { reference = "" } = useParams();
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<"pending" | "approved" | "cancelled">("pending");
  const [txRef, setTxRef] = useState("");
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    const fetchSession = async () => {
      try {
        const res = await fetch(`/api/payments/session/${encodeURIComponent(reference)}`);
        if (!res.ok) {
          throw new Error("Payment session expired or not found.");
        }
        const data = await res.json();
        if (active && data.session) {
          setSession(data.session);
          if (data.session.status === "paid") {
            setOutcome("approved");
            setTxRef(data.session.transactionReference || "UPI-GL-CONFIRMED");
          } else if (data.session.status === "failed") {
            setOutcome("cancelled");
          }

          // Generate authentic dynamic UPI QR code
          const amountINR = Math.round(data.session.amountMinor / 100);
          const upiPayload = `upi://pay?pa=greenloop.escrow@icici&pn=${encodeURIComponent(
            data.session.merchantName || "GreenLoop Escrow"
          )}&am=${amountINR}&cu=INR&tn=${encodeURIComponent(`Order ${data.session.bookingId} Escrow Deposit`)}`;

          const qrData = await QRCode.toDataURL(upiPayload, {
            width: 240,
            margin: 1,
            color: {
              dark: "#164b2d",
              light: "#ffffff",
            },
            errorCorrectionLevel: "M",
          });
          if (active) setQrCodeDataUrl(qrData);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load payment session");
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchSession();
    return () => {
      active = false;
    };
  }, [reference]);

  const handleApprove = async () => {
    if (actionBusy || !reference) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/payments/session/${encodeURIComponent(reference)}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-GreenLoop-Client": "web" },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Approval failed.");
      }
      setOutcome("approved");
      setTxRef(data.session?.transactionReference || `UPI-GL-${Math.random().toString(36).slice(2, 9).toUpperCase()}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Approval failed.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancel = async () => {
    if (actionBusy || !reference) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/payments/session/${encodeURIComponent(reference)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-GreenLoop-Client": "web" },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Cancellation failed.");
      }
      setOutcome("cancelled");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Cancellation failed.");
    } finally {
      setActionBusy(false);
    }
  };

  const amountINR = session ? Math.round(session.amountMinor / 100) : 0;

  return (
    <main className="min-h-screen bg-[#f4f7f5] text-gray-900 font-outfit">
      <PageMeta
        title="B2B Escrow Gateway · GreenLoop Payments"
        description="Secure B2B Escrow Settlement Portal powered by GreenLoop Trust Services"
      />

      {/* Institutional Top Navbar */}
      <header className="border-b border-steel-200 bg-white shadow-2xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-[#164b2d] text-white shadow-xs">
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <polyline points="9 12 11 14 15 10" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-archivo text-base font-bold text-gray-900 tracking-tight">
                  GreenLoop Escrow Gateway
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                  Nodal Trustee Account
                </span>
              </div>
              <p className="text-[11px] text-steel-500 font-medium">
                Regulated B2B Circular Material Settlement · Escrow ID #{reference.slice(0, 12)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/80 px-2.5 py-1 text-xs font-bold text-amber-900 border border-amber-300/60">
              <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
              Test Gateway Mode
            </span>
            <Link
              to="/app"
              className="hidden sm:inline-flex rounded-lg border border-steel-200 px-2.5 py-1 text-xs font-semibold text-steel-700 hover:bg-steel-50 transition"
            >
              Exit
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {/* Loading State */}
        {loading && (
          <div className="rounded-3xl border border-steel-200 bg-white p-12 text-center shadow-xs">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-50 text-[#164b2d] animate-pulse">
              <svg className="size-6 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="12" />
              </svg>
            </div>
            <p className="mt-4 font-semibold text-sm text-gray-700">Connecting to GreenLoop Escrow Gateway…</p>
            <p className="text-xs text-steel-400 mt-1">Verifying encrypted payment token and merchant credentials</p>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="rounded-3xl border border-rose-200 bg-white p-10 text-center shadow-xs">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <h2 className="mt-4 font-archivo text-lg font-bold text-gray-900">Session Invalid or Expired</h2>
            <p className="mt-1 text-xs text-steel-500">{error}</p>
            <Link
              to="/app"
              className="mt-6 inline-flex rounded-xl bg-gray-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-black transition shadow-xs"
            >
              Return to Platform Dashboard
            </Link>
          </div>
        )}

        {/* Pending State — Clean, Professional B2B Escrow Modal */}
        {!loading && !error && session && outcome === "pending" && (
          <div className="overflow-hidden rounded-3xl border border-steel-200 bg-white shadow-sm">
            {/* Escrow Banner Bar */}
            <div className="flex items-center justify-between border-b border-steel-100 bg-[#f8faf8] px-6 py-4">
              <div className="flex items-center gap-2">
                <span className="flex size-2 rounded-full bg-emerald-600" />
                <span className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                  B2B Escrow Protection Active
                </span>
              </div>
              <span className="text-xs text-steel-500 font-mono">
                Session Ref: {session.reference}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-steel-100">
              {/* Left Column: Commercial Order Details (7 cols) */}
              <div className="p-6 sm:p-8 md:col-span-7 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-steel-400">
                    Order Commercial Terms
                  </span>

                  <h2 className="mt-1 font-archivo text-xl sm:text-2xl font-bold text-gray-900">
                    {session.materialName}
                  </h2>
                  <p className="text-xs text-emerald-800 font-semibold flex items-center gap-1.5 mt-1">
                    <span className="size-1.5 rounded-full bg-emerald-600" />
                    Beneficiary: {session.merchantName}
                  </p>

                  {/* Fact Grid */}
                  <div className="mt-6 rounded-2xl bg-steel-50/70 p-4 border border-steel-200/70 space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-steel-500">Order ID:</span>
                      <span className="font-mono font-bold text-gray-900">#{session.bookingId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-steel-500">Settlement Route:</span>
                      <span className="font-semibold text-gray-900">Direct Nodal Escrow (UPI / IMPS)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-steel-500">Logistics Responsibility:</span>
                      <span className="font-semibold text-emerald-800">Verified at Site Intake Dharam Kanta</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-steel-500">Payment Status:</span>
                      <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Awaiting Escrow Deposit
                      </span>
                    </div>
                  </div>

                  {/* Escrow Guarantee Safeguards */}
                  <div className="mt-6 rounded-2xl bg-[#f0f9f3] p-4 border border-emerald-100 text-xs text-[#1e4428]">
                    <div className="flex items-center gap-2 font-bold text-[#145025] mb-1">
                      <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        <polyline points="9 12 11 14 15 10" />
                      </svg>
                      <span>How GreenLoop Escrow Protects Buyers &amp; Sellers</span>
                    </div>
                    <ul className="mt-2 space-y-1.5 list-disc list-inside text-[11px] leading-relaxed text-emerald-900/90">
                      <li><strong>Locked Security:</strong> Funds are locked in independent escrow; provider cannot withdraw until delivery.</li>
                      <li><strong>Weighbridge Assurance:</strong> Release is triggered automatically when the Dharam Kanta slip or visual inspection is verified.</li>
                      <li><strong>Discrepancy Refund:</strong> Any short-weight or rejected fraction is refunded immediately back to you.</li>
                    </ul>
                  </div>
                </div>

                {/* Total Display */}
                <div className="mt-8 pt-4 border-t border-steel-100 flex items-baseline justify-between">
                  <div>
                    <span className="text-xs text-steel-500 uppercase tracking-wider block font-medium">
                      Escrow Deposit Amount
                    </span>
                    <span className="font-archivo text-2xl sm:text-3xl font-bold text-[#164b2d]">
                      ₹{amountINR.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    100% Refundable Guarantee
                  </span>
                </div>
              </div>

              {/* Right Column: Dynamic UPI QR Code & Test Controls (5 cols) */}
              <div className="p-6 sm:p-8 md:col-span-5 bg-gradient-to-b from-white to-steel-50/50 flex flex-col items-center justify-between text-center">
                <div className="w-full flex flex-col items-center">
                  <span className="text-xs font-bold text-gray-900 tracking-tight">
                    Dynamic UPI Escrow QR Code
                  </span>

                  {/* QR Image Box */}
                  <div className="my-4 rounded-2xl bg-white p-3.5 shadow-sm border border-steel-200 inline-block">
                    {qrCodeDataUrl ? (
                      <img
                        src={qrCodeDataUrl}
                        alt="Dynamic UPI Escrow QR Code"
                        className="size-48 sm:size-52 rounded-xl object-contain"
                      />
                    ) : (
                      <div className="size-48 sm:size-52 flex items-center justify-center bg-gray-50 rounded-xl">
                        <span className="text-xs text-gray-400">Generating UPI QR…</span>
                      </div>
                    )}
                  </div>

                  {/* User-Requested Text & Test Mode Trigger */}
                  <p className="font-bold text-xs sm:text-sm text-gray-900">
                    Scan with any UPI app to simulate escrow lock
                  </p>

                  <button
                    type="button"
                    id="auto-simulate-success-btn"
                    onClick={handleApprove}
                    disabled={actionBusy}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-3.5 py-1.5 text-xs font-semibold text-amber-900 transition shadow-2xs group"
                  >
                    <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
                    <span>(Test Mode: Click here to auto-simulate success)</span>
                  </button>

                  <p className="mt-2 text-[11px] text-steel-500">
                    Works with Google Pay, PhonePe, Paytm, BHIM, or Banking Apps
                  </p>

                  {/* Supported UPI Badges */}
                  <div className="mt-3 flex items-center justify-center gap-1.5 flex-wrap">
                    {["GPay", "PhonePe", "Paytm", "BHIM UPI"].map((brand) => (
                      <span
                        key={brand}
                        className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-steel-600 border border-steel-200 shadow-2xs"
                      >
                        {brand}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Primary Actions */}
                <div className="mt-6 w-full space-y-2 pt-4 border-t border-steel-100">
                  <button
                    type="button"
                    id="approve-payment-btn"
                    disabled={actionBusy}
                    onClick={handleApprove}
                    className="w-full rounded-xl bg-[#164b2d] hover:bg-[#123e25] text-white py-3 px-4 font-bold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>
                      {actionBusy ? "Authorizing Escrow Deposit…" : `Authorize & Lock Escrow (₹${amountINR.toLocaleString("en-IN")})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    id="cancel-payment-btn"
                    disabled={actionBusy}
                    onClick={handleCancel}
                    className="w-full rounded-xl border border-steel-200 hover:bg-white text-steel-600 py-2.5 px-4 font-semibold text-xs transition"
                  >
                    Cancel Transaction
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Approved Success State */}
        {!loading && outcome === "approved" && (
          <div className="rounded-3xl border border-emerald-200 bg-white p-8 sm:p-10 text-center shadow-sm max-w-xl mx-auto">
            <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-100 text-[#164b2d]">
              <svg className="size-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>

            <span className="mt-4 inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#164b2d] uppercase tracking-wider border border-emerald-200">
              Escrow Deposit Confirmed
            </span>

            <h2 className="mt-2 font-archivo text-2xl sm:text-3xl font-bold text-gray-900">
              ₹{amountINR.toLocaleString("en-IN")} Locked in Escrow
            </h2>

            <p className="mt-2 text-xs text-steel-500 leading-relaxed max-w-md mx-auto">
              Your simulated payment was authorized and deposited into GreenLoop Independent Escrow. Order fulfillment and carrier dispatch are now unlocked.
            </p>

            <div className="mt-6 rounded-2xl bg-[#f0f9f3] p-4 text-start text-xs border border-emerald-100 space-y-2.5 font-mono">
              <div className="flex justify-between">
                <span className="text-steel-500 font-sans">Transaction Ref:</span>
                <span className="font-bold text-gray-900">{txRef}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-steel-500 font-sans">Order Booking ID:</span>
                <span className="font-bold text-gray-900">#{session?.bookingId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-steel-500 font-sans">Trustee Custody:</span>
                <span className="font-bold text-emerald-800 font-sans">ICICI Nodal Escrow Account</span>
              </div>
              <div className="flex justify-between">
                <span className="text-steel-500 font-sans">Payout Trigger:</span>
                <span className="font-semibold text-steel-700 font-sans">Weighbridge Delivery Ticket Verification</span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={`/app/orders/${session?.bookingId}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#164b2d] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#22633e] transition"
              >
                <span>📦 Open Dedicated Order Workspace</span>
                <span>→</span>
              </Link>
              <Link
                to="/app"
                className="rounded-xl border border-steel-200 bg-white px-4 py-2.5 text-xs font-semibold text-steel-700 hover:bg-steel-50 transition"
              >
                Return to Dashboard
              </Link>
            </div>
          </div>
        )}

        {/* Cancelled State */}
        {!loading && outcome === "cancelled" && (
          <div className="rounded-3xl border border-steel-200 bg-white p-8 sm:p-10 text-center shadow-sm max-w-md mx-auto">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-gray-100 text-gray-500">
              <svg className="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </div>

            <h2 className="mt-4 font-archivo text-xl font-bold text-gray-900">
              Payment Request Cancelled
            </h2>

            <p className="mt-1 text-xs text-steel-500 leading-relaxed">
              The escrow deposit session was cancelled. No funds were debited or locked.
            </p>

            <Link
              to="/app"
              className="mt-6 inline-flex rounded-xl bg-gray-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-black transition"
            >
              Return to Platform Dashboard
            </Link>
          </div>
        )}

        {/* Security Footer Note */}
        <div className="mt-8 text-center text-xs text-steel-400 space-y-1">
          <p>GreenLoop Escrow Guarantee · Independent Nodal Trustee Protocol</p>
          <p className="text-[11px] text-steel-400/80">Protected under Information Technology Act, 2000 &amp; RBI Master Directions on Payment Aggregators</p>
        </div>
      </div>
    </main>
  );
}
