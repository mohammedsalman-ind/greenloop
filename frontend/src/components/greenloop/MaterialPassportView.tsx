import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import type { MaterialPassport, Project } from "@shared/domain/types";
import { computeMaterialLedger, computeMatch, type MaterialLedger } from "@shared/domain/capacity";
import { calculateLandedCost } from "@shared/domain/landedCost";
import { MaterialCoverImage } from "@/components/greenloop/MaterialCoverImage";
import { materialMedia } from "@/components/greenloop/AppExploration.helpers";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import { useAuth } from "@/context/AuthContext.helpers";
import { api } from "@/lib/api";
import { cn, formatDate, formatINR, formatINRPerT, materialTypeLabel } from "@/utils";
import LandedCostCard from "@/components/greenloop/LandedCostCard";
import { AssetReuseTierBadge } from "@/components/greenloop/AssetReuseTierBadge";
import AllocateSurplusModal from "@/components/greenloop/AllocateSurplusModal";
import { Modal } from "@/components/ui/modal";
import { ShoppingCartIcon } from "@/icons";

export interface MaterialPassportViewProps {
  material: MaterialPassport;
  project?: Project;
  layoutVariant?: "drawer" | "page";
  onClose?: () => void;
  onAllocate?: (material: MaterialPassport) => void;
  mode?: "provider" | "receiver";
  onRequestMaterial?: (material: MaterialPassport) => void;
  onNegotiateTerms?: (material: MaterialPassport) => void;
}

export default function MaterialPassportView({
  material,
  project,
  layoutVariant = "drawer",
  onClose,
  onAllocate,
  mode = "provider",
  onRequestMaterial,
  onNegotiateTerms,
}: MaterialPassportViewProps) {
  void onRequestMaterial;
  void onNegotiateTerms;
  const { dataset, deleteMaterialAction, updateMaterialAction, setMaterialListingStatusAction, addDemandAction, requestCapacityAction } = useGreenLoopStore();
  void addDemandAction;
  const navigate = useNavigate();
  const { user } = useAuth();

  // Accordion open/closed state (Key Information open by default)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    keyInfo: true,
    specifications: false,
    evidence: false,
    availability: false,
    matchingCost: false,
  });

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Context menu state
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close context menu on click outside
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [menuOpen]);

  // Modals state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [showEditModal, setShowEditModal] = useState(false);
  const [editPrice, setEditPrice] = useState("");
  const [editCondition, setEditCondition] = useState<"good" | "fair" | "poor">("good");
  const [editGrade, setEditGrade] = useState<"A" | "B" | "C">("A");
  const [editNotes, setEditNotes] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Internal surplus allocation modal state (used if parent doesn't override onAllocate)
  const [showAllocateModal, setShowAllocateModal] = useState(false);

  // Commercial Terms Negotiation state
  const [showNegotiateModal, setShowNegotiateModal] = useState(false);
  const [negotiationModalMode, setNegotiationModalMode] = useState<"accept_price" | "make_offer">("make_offer");
  const [negotiateQuantity, setNegotiateQuantity] = useState<string>("");
  const [negotiatePrice, setNegotiatePrice] = useState<string>("");
  const [negotiateDate, setNegotiateDate] = useState<string>("");
  const [negotiateDestination, setNegotiateDestination] = useState<string>("");
  const [negotiateNotes, setNegotiateNotes] = useState<string>("");
  const [isSubmittingNegotiation, setIsSubmittingNegotiation] = useState(false);
  const [negotiationSuccess, setNegotiationSuccess] = useState<{ demandId: string; offerId?: string } | null>(null);
  const [negotiationError, setNegotiationError] = useState("");

  const handleOpenAcceptListedPrice = () => {
    if (!material) return;
    setNegotiationModalMode("accept_price");
    const avail = Number(material.available_qty ?? material.quantityT ?? 10);
    setNegotiateQuantity(String(Math.min(10, avail || 1)));
    setNegotiatePrice(String(material.pricePerT || 0));
    setNegotiateDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setNegotiateDestination(user?.location || user?.organization || "Receiving Yard · Delhi NCR");
    setNegotiateNotes("");
    setNegotiationError("");
    setNegotiationSuccess(null);
    setShowNegotiateModal(true);
  };

  const handleOpenMakeOffer = () => {
    if (!material) return;
    setNegotiationModalMode("make_offer");
    const avail = Number(material.available_qty ?? material.quantityT ?? 10);
    setNegotiateQuantity(String(Math.min(10, avail || 1)));
    setNegotiatePrice(material.pricePerT ? String(Math.round(material.pricePerT * 0.95)) : "");
    setNegotiateDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setNegotiateDestination(user?.location || user?.organization || "Receiving Yard · Delhi NCR");
    setNegotiateNotes("");
    setNegotiationError("");
    setNegotiationSuccess(null);
    setShowNegotiateModal(true);
  };

  // Quick Publish Purchasing State
  const [purchaseQuantity, setPurchaseQuantity] = useState<number>(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const [cartToast, setCartToast] = useState<{ show: boolean; message: string; quantity: number } | null>(null);

  async function handleAddToCart() {
    if (!material) return;
    const available = Number(material.available_qty ?? material.quantityT ?? 1);
    if (purchaseQuantity <= 0 || purchaseQuantity > available) {
      alert(`Please select a valid quantity between 1 and ${available} tonnes.`);
      return;
    }
    setAddingToCart(true);
    try {
      await api("/cart/items", "POST", {
        passportId: material.id,
        quantityT: purchaseQuantity,
      });
      window.dispatchEvent(new Event("greenloop:cart-updated"));
      setCartToast({
        show: true,
        message: `${purchaseQuantity} tonnes of ${material.name || materialTypeLabel(material.type)} added to your cart.`,
        quantity: purchaseQuantity,
      });
      setTimeout(() => {
        setCartToast((prev) => (prev?.quantity === purchaseQuantity ? null : prev));
      }, 5000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to add item to cart.");
    } finally {
      setAddingToCart(false);
    }
  }

  function handleBuyNow() {
    if (!material) return;
    const available = Number(material.available_qty ?? material.quantityT ?? 1);
    const qty = Math.max(1, Math.min(purchaseQuantity, available));
    navigate(`/app/receiver/checkout?mode=buy_now&passportId=${encodeURIComponent(material.id)}&quantityT=${qty}`);
  }

  useEffect(() => {
    if (material) {
      setEditPrice(material.pricePerT !== undefined && material.pricePerT !== null ? String(material.pricePerT) : "");
      setEditCondition(material.condition);
      setEditGrade(material.grade);
      setEditNotes(material.surveyNotes || "");

      // Initialize negotiation terms default values
      setNegotiateQuantity(String(material.quantityT || ""));
      setNegotiatePrice(material.pricePerT !== undefined && material.pricePerT !== null ? String(material.pricePerT) : "");
      const defaultDate = material.availableFrom && material.availableFrom > new Date().toISOString().slice(0, 10)
        ? material.availableFrom
        : (() => {
            const d = new Date();
            d.setDate(d.getDate() + 14);
            return d.toISOString().slice(0, 10);
          })();
      setNegotiateDate(defaultDate);
      setNegotiateDestination(user?.location || user?.organization || "Receiving Yard · Delhi NCR");
      setNegotiateNotes("");
      setNegotiationSuccess(null);
      setNegotiationError("");
    }
  }, [material, user]);

  const handleNegotiateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!material) return;
    const qty = parseFloat(negotiateQuantity);
    const price = parseFloat(negotiatePrice);
    const available = Number(material.available_qty ?? material.quantityT ?? 9999);
    if (!qty || qty <= 0) {
      setNegotiationError("Please enter a valid target quantity.");
      return;
    }
    if (qty > available) {
      setNegotiationError(`Quantity cannot exceed available inventory of ${available} tonnes.`);
      return;
    }
    if (isNaN(price) || price < 0) {
      setNegotiationError("Please enter a valid target price.");
      return;
    }

    setIsSubmittingNegotiation(true);
    setNegotiationError("");
    try {
      const payload = {
        quantityT: qty,
        pricePerT: price,
        destination: negotiateDestination.trim() || user?.location || "Delhi NCR",
        deliveryDate: negotiateDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        message: negotiateNotes.trim(),
      };

      const res = await api<{ offer: { id: string }; version?: unknown; demandId?: string }>(
        `/passports/${encodeURIComponent(material.id)}/offers`,
        "POST",
        payload
      );

      if (res?.offer?.id) {
        setShowNegotiateModal(false);
        if (onClose) onClose();
        navigate(`/app/negotiations/${encodeURIComponent(res.offer.id)}`);
      } else {
        setNegotiationError("Unable to submit proposal. Please try again.");
      }
    } catch (err: unknown) {
      setNegotiationError(err instanceof Error ? err.message : "Failed to submit proposal");
    } finally {
      setIsSubmittingNegotiation(false);
    }
  };

  const resolvedProject = project || dataset.projects.find((p) => p.id === material.projectId);
  const ledger: MaterialLedger = computeMaterialLedger(material, dataset.bookings, 0, dataset.verifications);
  const mediaList = materialMedia(material);

  // Active bookings for this material
  const activeBookings = dataset.bookings.filter(
    (b) => b.materialId === material.id && b.status !== "cancelled"
  );
  const relatedOffer = (dataset.offers ?? []).find(
    (offer) => offer.passportId === material.id && offer.status !== "declined"
  );
  const transactionPricePerT = activeBookings[0]?.agreedPricePerT ?? relatedOffer?.agreedPricePerT ?? relatedOffer?.pricePerT;

  const receiverAllocation = dataset.allocations.find(
    (a) => a.materialId === material.id && a.status !== "cancelled"
  );
  const receiverFacility = receiverAllocation
    ? dataset.receivers.find((r) => r.id === receiverAllocation.receiverId)
    : null;

  const landedCostCalc = calculateLandedCost({
    materialType: material.type,
    quantityT: material.quantityT,
    pricePerT: transactionPricePerT ?? material.pricePerT,
    distanceKm: receiverFacility?.distanceKm,
    distanceKnown: receiverFacility?.distanceKnown,
    materialId: material.id,
    destination: receiverFacility?.location,
  });

  const candidateMatches = computeMatch(dataset, material.id, new Date().toISOString().slice(0, 10)).slice(0, 3);

  const isVerified = material.status === "verified" || material.verificationStatus === "verified";
  const isRejected = material.verificationStatus === "rejected";

  const handleDelete = async () => {
    if (activeBookings.length > 0) {
      setDeleteError("Cannot delete material with confirmed active commitments or deliveries.");
      return;
    }
    setIsDeleting(true);
    setDeleteError("");
    try {
      const ok = await deleteMaterialAction(material.id);
      if (ok) {
        setShowDeleteModal(false);
        if (onClose) {
          onClose();
        } else {
          navigate("/app/materials");
        }
      } else {
        setDeleteError("Failed to delete material passport.");
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Error deleting material.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEdit(true);
    try {
      const ok = await updateMaterialAction(material.id, {
        type: material.type,
        quantityT: material.quantityT,
        availableFrom: material.availableFrom ?? null,
        pricePerT: editPrice.trim() === "" ? null : Number(editPrice),
        condition: editCondition,
        grade: editGrade,
        surveyNotes: editNotes.trim(),
      });
      if (ok) {
        setShowEditModal(false);
      }
    } catch {
      // Ignored
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleStatusChange = async (status: "draft" | "published" | "paused" | "archived") => {
    setMenuOpen(false);
    await setMaterialListingStatusAction(material.id, status);
  };

  const handleOpenAllocation = () => {
    if (ledger.availableT <= 0) return;
    if (onAllocate) {
      onAllocate(material);
    } else {
      setShowAllocateModal(true);
    }
  };

  const handleInternalAllocate = async (
    materialId: string,
    receiverId: string,
    slotDate: string,
    tonnesT: number,
  ) => {
    const ok = await requestCapacityAction({
      materialId,
      receiverId,
      slotId: slotDate,
      tonnesT,
    });
    return Boolean(ok);
  };

  return (
    <div className={`flex flex-col ${layoutVariant === "drawer" ? "h-full" : "w-full"}`}>
      {/* Top Header Bar */}
      <div className={`flex shrink-0 items-center justify-between border-b border-steel-200 dark:border-steel-800 ${layoutVariant === "drawer" ? "h-16 px-5 sm:px-6" : "px-6 sm:px-8 py-5 bg-steel-50/50 dark:bg-white/[0.02]"}`}>
        <div className="flex items-center gap-3">
          <h2 className="font-archivo text-lg sm:text-xl font-bold text-ink-900 dark:text-white">
            Material Passport
          </h2>
          <span className="inline-block rounded-md bg-steel-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-steel-700 dark:bg-steel-800 dark:text-steel-300">
            {material.id}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Contextual Three-Dots Menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex size-8 items-center justify-center rounded-lg text-steel-500 hover:bg-steel-100 hover:text-ink-900 dark:text-steel-400 dark:hover:bg-steel-800 dark:hover:text-white transition"
              title="Passport Options"
              aria-label="Passport Options"
            >
              <svg className="size-5" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="1.75" />
                <circle cx="12" cy="12" r="1.75" />
                <circle cx="12" cy="19" r="1.75" />
              </svg>
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-10 z-50 w-52 rounded-xl border border-steel-200 bg-white py-1.5 shadow-xl dark:border-steel-700 dark:bg-[#1b2b22]">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowEditModal(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:text-steel-200 dark:hover:bg-steel-800/60"
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
                  <span>Edit Passport</span>
                </button>

                {ledger.availableT > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      handleOpenAllocation();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#164b2d] hover:bg-[#edf5ef] dark:text-[#00e599] dark:hover:bg-steel-800/60"
                  >
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                    <span>Allocate Surplus</span>
                  </button>
                )}

                <Link
                  to={`/app/market-demand?view=receivers&materialId=${encodeURIComponent(material.id)}&type=${encodeURIComponent(material.type)}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:text-steel-200 dark:hover:bg-steel-800/60"
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                  <span>Find Receivers</span>
                </Link>

                <Link
                  to={`/app/auctions?material=${encodeURIComponent(material.id)}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:text-steel-200 dark:hover:bg-steel-800/60"
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m14 13-7.5 7.5a2.12 2.12 0 0 1-3-3L11 10" /><path d="m16 16 6-6" /><path d="m8 8 6-6" /><path d="m9 7 8 8" /><path d="m21 11-8-8" /></svg>
                  <span>Create Auction</span>
                </Link>

                <div className="my-1 border-t border-steel-100 dark:border-steel-700/60" />

                {/* Listing Lifecycle */}
                {material.listingStatus === "published" && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange("paused")}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-steel-800/60"
                  >
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
                    <span>Pause Listing</span>
                  </button>
                )}

                {material.listingStatus === "paused" && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange("published")}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-steel-800/60"
                  >
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                    <span>Relist Published</span>
                  </button>
                )}

                {material.listingStatus !== "archived" && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange("archived")}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-steel-600 hover:bg-steel-50 dark:text-steel-300 dark:hover:bg-steel-800/60"
                  >
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="21 8 21 21 3 21 3 8" /><rect x="1" y="3" width="22" height="5" /><line x1="10" y1="12" x2="14" y2="12" /></svg>
                    <span>Archive Listing</span>
                  </button>
                )}

                <div className="my-1 border-t border-steel-100 dark:border-steel-700/60" />

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowDeleteModal(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-steel-800/60"
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                  <span>Delete Passport</span>
                </button>
              </div>
            )}
          </div>

          {/* Close or Back Button */}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex size-8 items-center justify-center rounded-lg text-steel-500 hover:bg-steel-100 hover:text-ink-900 dark:text-steel-400 dark:hover:bg-steel-800 dark:hover:text-white transition"
              title={layoutVariant === "drawer" ? "Close Passport" : "Back to Inventory"}
              aria-label={layoutVariant === "drawer" ? "Close Passport" : "Back to Inventory"}
            >
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className={`space-y-5 ${layoutVariant === "drawer" ? "flex-1 overflow-y-auto px-5 py-5 sm:px-6" : "p-6 sm:p-8"}`}>
        {/* Profile Card Header */}
        <div className="flex items-start gap-4 sm:gap-5">
          <div className="size-28 sm:size-32 shrink-0 overflow-hidden rounded-2xl border border-steel-200 bg-steel-100 dark:border-steel-700 dark:bg-steel-800 shadow-2xs">
            <MaterialCoverImage
              material={material}
              alt={material.name || materialTypeLabel(material.type)}
              className="size-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-md bg-steel-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-steel-700 dark:bg-steel-800 dark:text-steel-300">
              {material.id}
            </span>

            <h3 className="mt-1 font-archivo text-xl sm:text-2xl font-bold leading-snug text-ink-900 dark:text-white">
              {material.name || materialTypeLabel(material.type)}
            </h3>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {isVerified ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  Verified
                </span>
              ) : isRejected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300">
                  <span className="size-1.5 rounded-full bg-red-600" />
                  Rejected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  <span className="size-1.5 rounded-full bg-amber-600" />
                  Unverified
                </span>
              )}

              <span className="rounded-full bg-steel-100 px-2.5 py-0.5 text-xs font-medium text-steel-700 dark:bg-steel-800 dark:text-steel-300">
                Grade {material.grade}
              </span>

              <AssetReuseTierBadge material={material} compact />

              {material.nablCertification?.status === "certified" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  🛡️ NABL Certified · {material.nablCertification.testStandard.split('&')[0].trim()}
                </span>
              )}

              {material.reusable && (
                <span className="rounded-full bg-[#e8f5ed] px-2.5 py-0.5 text-xs font-semibold text-[#164b2d] dark:bg-[#164b2d]/50 dark:text-[#6ee584]">
                  ♻ Reusable Asset
                </span>
              )}

              {material.allowNegotiation === false ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  <span className="size-1.5 rounded-full bg-amber-500" />
                  ⚡ Fixed Terms · Non-negotiable
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  🤝 Open to Negotiation
                </span>
              )}
            </div>

            <p className="mt-2.5 flex items-center gap-1.5 text-xs text-steel-500 dark:text-steel-400">
              <svg className="size-3.5 shrink-0 text-steel-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>{resolvedProject?.name || "Project site"} · {resolvedProject?.location || "Delhi"}</span>
            </p>
          </div>
        </div>

        {/* Metric Highlights */}
        {mode === "receiver" ? (
          /* 3-Column Metric Highlights for Receiver */
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="flex flex-col rounded-2xl border border-steel-200/80 bg-steel-50/60 p-3 sm:p-3.5 dark:border-steel-800 dark:bg-white/[0.02]">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-steel-700 shadow-2xs dark:bg-steel-800 dark:text-steel-200 mb-1.5">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m21 16-9 5-9-5V8l9-5 9 5v8Z" />
                  <path d="m3.27 6.96 8.73 4.88 8.73-4.88" />
                  <path d="M12 22.08V12" />
                </svg>
              </div>
              <p className="font-archivo text-xs sm:text-sm font-bold text-ink-900 dark:text-white truncate">
                {ledger.availableT.toFixed(ledger.availableT % 1 === 0 ? 0 : 1)} tonnes
              </p>
              <p className="text-[10px] text-steel-500 dark:text-steel-400">Available</p>
            </div>

            <div className="flex flex-col rounded-2xl border border-steel-200/80 bg-steel-50/60 p-3 sm:p-3.5 dark:border-steel-800 dark:bg-white/[0.02]">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-steel-700 shadow-2xs dark:bg-steel-800 dark:text-steel-200 mb-1.5">
                <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                <line x1="16" x2="16" y1="2" y2="6" />
                <line x1="8" x2="8" y1="2" y2="6" />
                <line x1="3" x2="21" y1="10" y2="10" />
              </div>
              <p className="font-archivo text-xs sm:text-sm font-bold text-ink-900 dark:text-white truncate">
                {material.availableFrom ? formatDate(material.availableFrom) : "Ready now"}
              </p>
              <p className="text-[10px] text-steel-500 dark:text-steel-400">Available from</p>
            </div>

            <div className="flex flex-col rounded-2xl border border-steel-200/80 bg-steel-50/60 p-3 sm:p-3.5 dark:border-steel-800 dark:bg-white/[0.02]">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-steel-700 shadow-2xs dark:bg-steel-800 dark:text-steel-200 mb-1.5 font-bold font-archivo text-xs">
                ₹
              </div>
              <p className="font-archivo text-xs sm:text-sm font-bold text-ink-900 dark:text-white truncate">
                {material.pricePerT !== undefined && material.pricePerT !== null && Number(material.pricePerT) > 0
                  ? formatINRPerT(material.pricePerT)
                  : "Price on request"}
              </p>
              <p className="text-[10px] text-steel-500 dark:text-steel-400">Ex-works price</p>
            </div>
          </div>
        ) : (
          /* Metric Highlights for Provider */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="flex items-center gap-3 rounded-2xl border border-steel-200/80 bg-steel-50/60 p-3.5 dark:border-steel-800 dark:bg-white/[0.02]">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-steel-700 shadow-2xs dark:bg-steel-800 dark:text-steel-200">
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m21 16-9 5-9-5V8l9-5 9 5v8Z" />
                  <path d="m3.27 6.96 8.73 4.88 8.73-4.88" />
                  <path d="M12 22.08V12" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="font-archivo text-xs sm:text-sm font-bold text-ink-900 dark:text-white truncate">
                  {ledger.availableT.toFixed(1)} tonnes available
                </p>
                <p className="text-[11px] text-steel-500 dark:text-steel-400 truncate">
                  From {resolvedProject?.name || "demolition project"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-steel-200/80 bg-steel-50/60 p-3.5 dark:border-steel-800 dark:bg-white/[0.02]">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-steel-700 shadow-2xs dark:bg-steel-800 dark:text-steel-200">
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                  <line x1="16" x2="16" y1="2" y2="6" />
                  <line x1="8" x2="8" y1="2" y2="6" />
                  <line x1="3" x2="21" y1="10" y2="10" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="font-archivo text-xs sm:text-sm font-bold text-ink-900 dark:text-white truncate">
                  {material.availableFrom ? `Available ${formatDate(material.availableFrom)}` : "Available now"}
                </p>
                <p className="text-[11px] text-steel-500 dark:text-steel-400 truncate">
                  Listed {formatDate(material.surveyedAt)}
                </p>
              </div>
            </div>

            {material.pricePerT !== undefined && material.pricePerT !== null && (
              <div className="flex items-center gap-3 rounded-2xl border border-steel-200/80 bg-steel-50/60 p-3.5 dark:border-steel-800 dark:bg-white/[0.02] sm:col-span-2 lg:col-span-1">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-2xs dark:bg-steel-800 dark:text-emerald-400 font-bold font-archivo text-sm">
                  ₹
                </div>
                <div className="min-w-0">
                  <p className="font-archivo text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300 truncate">
                    {formatINRPerT(material.pricePerT)}
                  </p>
                  <p className="text-[11px] text-steel-500 dark:text-steel-400 truncate">
                    Est. Value {formatINR(material.pricePerT * material.quantityT)}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Primary Call to Action Button Row */}
        {mode === "receiver" ? (
          <div className="flex flex-col gap-2">
            {(() => {
              const activeBooking = activeBookings.find((b) => b.status !== "cancelled");
              const existingDemand = (dataset.demands ?? []).find(
                (d) => d.targetMaterialId === material.id && d.receiverId === user?.receiverId && d.status !== "CANCELLED"
              );

              if (activeBooking) {
                return (
                  <Link
                    to={`/app/orders/${activeBooking.id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 dark:bg-emerald-700"
                  >
                    <span>View Order #{activeBooking.id.slice(0, 8)}</span>
                    <span>→</span>
                  </Link>
                );
              }

              if (relatedOffer) {
                const isFixed = material.allowNegotiation === false || Boolean(material.isQuickPublished);
                return (
                  <Link
                    to={`/app/negotiations/${relatedOffer.id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#164b2d] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#1e5836]"
                  >
                    <span>{isFixed ? "Review Fixed Offer" : "Continue Negotiation"}</span>
                    <span>→</span>
                  </Link>
                );
              }

              if (existingDemand) {
                return (
                  <Link
                    to={`/app/receiver/demand?demand=${encodeURIComponent(existingDemand.id)}`}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-steel-300 bg-white px-5 py-3 text-sm font-semibold text-steel-800 shadow-sm transition hover:bg-steel-50 dark:border-steel-700 dark:bg-[#17251d] dark:text-steel-200"
                  >
                    <span>View Existing Request</span>
                    <span>→</span>
                  </Link>
                );
              }

              const isQuickPublish = Boolean(material.isQuickPublished) || material.allowNegotiation === false;

              if (isQuickPublish) {
                const available = Number(material.available_qty ?? material.quantityT ?? 0);
                const unitPrice = Number(material.pricePerT || 0);
                const estTotal = purchaseQuantity * unitPrice;

                return (
                  <div className="space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                        <span className="size-1.5 rounded-full bg-emerald-600 animate-pulse" />
                        Quick Publish · Direct Purchase
                      </span>
                      <span className="text-xs text-steel-500 dark:text-steel-400">
                        Available: <strong className="text-ink-900 dark:text-white">{available.toLocaleString("en-IN")} t</strong>
                      </span>
                    </div>

                    {/* Quantity selector */}
                    <div className="flex items-center justify-between rounded-xl border border-steel-200 bg-white p-2 dark:border-steel-800 dark:bg-[#121f17]">
                      <span className="text-xs font-semibold text-steel-700 dark:text-steel-300 pl-1">Quantity (tonnes)</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPurchaseQuantity(Math.max(1, purchaseQuantity - 1))}
                          className="flex size-7 items-center justify-center rounded-lg border border-steel-200 bg-steel-50 text-sm font-bold text-ink-900 transition hover:bg-steel-100 dark:border-steel-700 dark:bg-[#17251d] dark:text-white"
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={available}
                          step="1"
                          value={purchaseQuantity}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (val > 0) setPurchaseQuantity(Math.min(val, available || 9999));
                          }}
                          className="w-14 text-center font-bold text-ink-900 dark:text-white bg-transparent outline-none text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setPurchaseQuantity(Math.min(available || 9999, purchaseQuantity + 1))}
                          className="flex size-7 items-center justify-center rounded-lg border border-steel-200 bg-steel-50 text-sm font-bold text-ink-900 transition hover:bg-steel-100 dark:border-steel-700 dark:bg-[#17251d] dark:text-white"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Dynamic subtotal preview */}
                    <div className="flex items-center justify-between text-xs text-steel-600 dark:text-steel-400 px-1">
                      <span>Subtotal ({purchaseQuantity} t @ ₹{unitPrice.toLocaleString("en-IN")}/t):</span>
                      <span className="font-bold text-base text-ink-900 dark:text-white">₹{estTotal.toLocaleString("en-IN")}</span>
                    </div>

                    {/* Add to Cart & Buy Now Action Buttons */}
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleAddToCart()}
                        disabled={addingToCart || available <= 0}
                        className="flex items-center justify-center gap-2 rounded-xl border border-steel-300 bg-white px-4 py-2.5 text-xs font-bold text-steel-800 shadow-2xs transition hover:border-[#164b2d] hover:bg-steel-50 hover:text-[#164b2d] disabled:cursor-not-allowed disabled:opacity-50 dark:border-steel-700 dark:bg-[#17251d] dark:text-steel-200 dark:hover:border-emerald-500"
                      >
                        <ShoppingCartIcon className="size-4 shrink-0 text-[#164b2d] dark:text-emerald-400" />
                        <span>{addingToCart ? "Adding..." : "Add to Cart"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleBuyNow}
                        disabled={available <= 0}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-[#164b2d] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#22633e] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#1e5836] dark:hover:bg-[#2a7347]"
                      >
                        <span>⚡ Buy Now</span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div className="space-y-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                      <span className="size-1.5 rounded-full bg-amber-600 animate-pulse" />
                      Open to Negotiation
                    </span>
                    <span className="text-xs text-steel-500 dark:text-steel-400">
                      Available: <strong className="text-ink-900 dark:text-white">{(material.available_qty ?? material.quantityT ?? 0).toLocaleString("en-IN")} t</strong>
                    </span>
                  </div>
                  {material.pricePerT ? (
                    <div className="text-xs text-steel-600 dark:text-steel-400">
                      Listed Reference: <strong className="text-sm font-bold text-ink-900 dark:text-white">₹{material.pricePerT.toLocaleString("en-IN")}/tonne</strong>
                    </div>
                  ) : null}

                  {/* Two Clear Actions for Negotiation Materials */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      id="passport-accept-price-btn"
                      onClick={handleOpenAcceptListedPrice}
                      disabled={!material.pricePerT}
                      className="flex flex-col items-center justify-center rounded-xl border border-[#164b2d] bg-white px-3 py-2.5 text-center text-xs font-bold text-[#164b2d] shadow-2xs transition hover:bg-emerald-50 hover:text-[#164b2d] disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-500 dark:bg-[#17251d] dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                    >
                      <span>Accept Listed Price</span>
                      <span className="text-[10px] font-normal text-steel-500 dark:text-steel-400 mt-0.5">Lock terms & checkout</span>
                    </button>

                    <button
                      type="button"
                      id="passport-make-offer-btn"
                      onClick={handleOpenMakeOffer}
                      className="flex flex-col items-center justify-center rounded-xl bg-[#164b2d] px-3 py-2.5 text-center text-xs font-bold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#1e5836] dark:hover:bg-[#2a7347]"
                    >
                      <span>Make an Offer</span>
                      <span className="text-[10px] font-normal text-emerald-100/90 mt-0.5">Propose custom terms</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            {activeBookings.length > 0 ? (
              <Link
                to={`/app/orders/${activeBookings[0].id}`}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 dark:bg-emerald-700"
              >
                <span>View Order #{activeBookings[0].id.slice(0, 8)}</span>
                <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <Link
                to={`/app/market-demand?view=receivers&materialId=${encodeURIComponent(material.id)}&type=${encodeURIComponent(material.type)}`}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#164b2d] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#1e5836] dark:hover:bg-[#2a7347]"
              >
                <span>Find a Receiver</span>
                <span aria-hidden="true">→</span>
              </Link>
            )}

            {ledger.availableT > 0 && (
              <button
                type="button"
                onClick={handleOpenAllocation}
                className="flex items-center gap-2 rounded-xl border border-steel-200 bg-white px-4 py-3 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:bg-[#1a2b21] dark:text-steel-200 dark:hover:bg-steel-800 transition shadow-2xs"
                title="Allocate Surplus Material"
              >
                <svg className="size-4 text-[#164b2d] dark:text-[#00e599]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
                <span className="hidden sm:inline">Allocate Surplus</span>
              </button>
            )}
          </div>
        )}

        {/* 1. Key Information Accordion (Expanded by default) */}
        <div className="rounded-2xl border border-steel-200 bg-white overflow-hidden dark:border-steel-800 dark:bg-[#1a2b21]/40">
          <button
            type="button"
            onClick={() => toggleSection("keyInfo")}
            className="flex w-full items-center justify-between p-4 text-left font-archivo text-sm font-bold text-ink-900 dark:text-white hover:bg-steel-50/50 dark:hover:bg-white/[0.02] transition"
          >
            <span>Key Information</span>
            <svg className={`size-4 text-steel-400 transition-transform duration-200 ${openSections.keyInfo ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {openSections.keyInfo && (
            <div className="border-t border-steel-100 px-4 py-3 dark:border-steel-800/80 text-xs">
              <dl className="grid grid-cols-2 gap-y-2.5 sm:grid-cols-[140px_1fr]">
                <dt className="text-steel-500 dark:text-steel-400">Material type</dt>
                <dd className="font-semibold text-ink-900 dark:text-white capitalize">{materialTypeLabel(material.type)}</dd>

                <dt className="text-steel-500 dark:text-steel-400">Condition</dt>
                <dd className="font-semibold text-ink-900 dark:text-white capitalize">{material.condition}</dd>

                <dt className="text-steel-500 dark:text-steel-400">Grade</dt>
                <dd className="font-semibold text-ink-900 dark:text-white">Grade {material.grade}</dd>

                <dt className="text-steel-500 dark:text-steel-400">Project origin</dt>
                <dd className="font-semibold text-ink-900 dark:text-white">{resolvedProject?.name || "Project origin"}</dd>

                <dt className="text-steel-500 dark:text-steel-400">Location</dt>
                <dd className="font-semibold text-ink-900 dark:text-white">{resolvedProject?.location || "Delhi"}</dd>

                <dt className="text-steel-500 dark:text-steel-400">Passport ID</dt>
                <dd className="font-mono font-semibold text-ink-900 dark:text-white">{material.id}</dd>

                {mode !== "receiver" && (
                  <>
                    <dt className="text-steel-500 dark:text-steel-400">Reference price</dt>
                    <dd className="font-semibold text-emerald-800 dark:text-emerald-400">
                      {material.pricePerT !== undefined && material.pricePerT !== null ? `${formatINRPerT(material.pricePerT)}` : "Open to negotiation"}
                    </dd>
                  </>
                )}
              </dl>
            </div>
          )}
        </div>

        {/* 2. Specifications Accordion */}
        <div className="rounded-2xl border border-steel-200 bg-white overflow-hidden dark:border-steel-800 dark:bg-[#1a2b21]/40">
          <button
            type="button"
            onClick={() => toggleSection("specifications")}
            className="flex w-full items-center justify-between p-4 text-left font-archivo text-sm font-bold text-ink-900 dark:text-white hover:bg-steel-50/50 dark:hover:bg-white/[0.02] transition"
          >
            <span>Specifications</span>
            <svg className={`size-4 text-steel-400 transition-transform duration-200 ${openSections.specifications ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {openSections.specifications && (
            <div className="border-t border-steel-100 px-4 py-3 dark:border-steel-800/80 text-xs space-y-2.5">
              <AssetReuseTierBadge material={material} showSlogan showValueBenchmark className="mb-3" />
              <dl className="grid grid-cols-2 gap-y-2 sm:grid-cols-[140px_1fr]">
                <dt className="text-steel-500 dark:text-steel-400">Dimensions</dt>
                <dd className="font-medium text-ink-900 dark:text-white">{material.dimensions || "Bulk / loose salvage aggregate"}</dd>

                <dt className="text-steel-500 dark:text-steel-400">Volume Range</dt>
                <dd className="font-medium text-ink-900 dark:text-white">
                  {material.quantityRangeT ? `${material.quantityRangeT[0]} – ${material.quantityRangeT[1]} t` : "Single surveyed batch"}
                </dd>

                <dt className="text-steel-500 dark:text-steel-400">Listing status</dt>
                <dd className="font-medium text-ink-900 dark:text-white capitalize">{material.listingStatus || "published"}</dd>
              </dl>

              {material.surveyNotes && (
                <div className="pt-2 border-t border-steel-100 dark:border-steel-800">
                  <p className="text-steel-500 dark:text-steel-400 mb-1 font-medium">Survey Notes:</p>
                  <p className="text-steel-700 dark:text-steel-300 italic bg-steel-50 dark:bg-white/[0.02] p-2.5 rounded-xl">
                    "{material.surveyNotes}"
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Evidence & Verification Accordion */}
        <div className="rounded-2xl border border-steel-200 bg-white overflow-hidden dark:border-steel-800 dark:bg-[#1a2b21]/40">
          <button
            type="button"
            onClick={() => toggleSection("evidence")}
            className="flex w-full items-center justify-between p-4 text-left font-archivo text-sm font-bold text-ink-900 dark:text-white hover:bg-steel-50/50 dark:hover:bg-white/[0.02] transition"
          >
            <div className="flex items-center gap-2">
              <span>Evidence &amp; Verification</span>
              <span className="rounded-full bg-steel-100 px-2 py-0.5 text-[10px] font-semibold text-steel-700 dark:bg-steel-800 dark:text-steel-300">
                {material.evidence.length} {material.evidence.length === 1 ? "record" : "records"}
              </span>
            </div>
            <svg className={`size-4 text-steel-400 transition-transform duration-200 ${openSections.evidence ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {openSections.evidence && (
            <div className="border-t border-steel-100 px-4 py-3 dark:border-steel-800/80 text-xs space-y-3">
              {/* Photos Preview */}
              {mediaList.length > 0 && (
                <div>
                  <p className="text-steel-500 dark:text-steel-400 mb-2 font-medium">Inspection Photos</p>
                  <div className="grid grid-cols-3 gap-2">
                    {mediaList.slice(0, 3).map((item) => (
                      <img
                        key={item.id}
                        src={item.src}
                        alt={item.caption}
                        className="aspect-[4/3] rounded-lg object-cover border border-steel-200 dark:border-steel-700"
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Document List */}
              <div className="space-y-1.5 pt-1">
                <p className="text-steel-500 dark:text-steel-400 font-medium">Recorded Certificates &amp; Logs</p>
                {material.evidence.length > 0 ? (
                  material.evidence.map((doc, idx) => (
                    <div
                      key={doc.id || idx}
                      className="flex items-center justify-between p-2.5 rounded-xl border border-steel-100 bg-steel-50/50 dark:border-steel-800 dark:bg-white/[0.02]"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-semibold text-ink-900 dark:text-white truncate">{doc.label || doc.kind}</p>
                        <p className="text-[10px] text-steel-500">{doc.kind} · {formatDate(doc.recordedAt)}</p>
                      </div>
                      {doc.ref?.startsWith("/api/uploads/") ? (
                        <a
                          href={doc.ref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 text-[11px] font-semibold text-[#164b2d] underline hover:text-[#22633e] dark:text-[#00e599]"
                        >
                          View File ↗
                        </a>
                      ) : (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Attached
                        </span>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-steel-500 italic">No formal verification documents attached yet.</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 4. Availability & Commitments Accordion */}
        <div className="rounded-2xl border border-steel-200 bg-white overflow-hidden dark:border-steel-800 dark:bg-[#1a2b21]/40">
          <button
            type="button"
            onClick={() => toggleSection("availability")}
            className="flex w-full items-center justify-between p-4 text-left font-archivo text-sm font-bold text-ink-900 dark:text-white hover:bg-steel-50/50 dark:hover:bg-white/[0.02] transition"
          >
            <span>Availability &amp; Commitments</span>
            <svg className={`size-4 text-steel-400 transition-transform duration-200 ${openSections.availability ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {openSections.availability && (
            <div className="border-t border-steel-100 px-4 py-3 dark:border-steel-800/80 text-xs space-y-3">
              {/* Ledger Meters */}
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl border border-steel-200 bg-steel-50/60 p-2 dark:border-steel-800 dark:bg-white/[0.02]">
                  <p className="text-[10px] text-steel-500 uppercase tracking-wider">Total</p>
                  <p className="font-archivo text-xs font-bold text-ink-900 dark:text-white mt-0.5">{ledger.totalT.toFixed(1)} t</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2 dark:border-emerald-800/40 dark:bg-emerald-950/20">
                  <p className="text-[10px] text-emerald-700 dark:text-emerald-300 uppercase tracking-wider font-bold">Surplus</p>
                  <p className="font-archivo text-xs font-black text-emerald-800 dark:text-emerald-300 mt-0.5">{ledger.availableT.toFixed(1)} t</p>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-2 dark:border-blue-800/40 dark:bg-blue-950/20">
                  <p className="text-[10px] text-blue-700 dark:text-blue-300 uppercase tracking-wider">Booked</p>
                  <p className="font-archivo text-xs font-bold text-blue-800 dark:text-blue-300 mt-0.5">{ledger.committedT.toFixed(1)} t</p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-2 dark:border-amber-800/40 dark:bg-amber-950/20">
                  <p className="text-[10px] text-amber-700 dark:text-amber-300 uppercase tracking-wider">Reserved</p>
                  <p className="font-archivo text-xs font-bold text-amber-800 dark:text-amber-300 mt-0.5">{ledger.reservedT.toFixed(1)} t</p>
                </div>
              </div>

              {/* Bookings */}
              {activeBookings.length > 0 ? (
                <div className="space-y-1.5 pt-2 border-t border-steel-100 dark:border-steel-800">
                  <p className="text-steel-500 dark:text-steel-400 font-medium">Active Bookings ({activeBookings.length})</p>
                  {activeBookings.map((b) => (
                    <div key={b.id} className="flex items-center justify-between p-2 rounded-lg bg-steel-50 dark:bg-white/[0.02]">
                      <div>
                        <p className="font-semibold text-ink-900 dark:text-white">Order #{b.id.slice(0, 8)}</p>
                        <p className="text-[10px] text-steel-500">{b.tonnesT} t · status: {b.status}</p>
                      </div>
                      <Link to={`/app/orders/${b.id}`} className="text-xs font-semibold text-[#164b2d] hover:underline dark:text-[#00e599]">
                        View →
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-steel-500 italic pt-1">No commitments currently active. 100% available for allocation.</p>
              )}

              {ledger.availableT > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleOpenAllocation}
                    className="w-full rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-800 dark:bg-[#1a4a2f] dark:hover:bg-[#25633f] transition"
                  >
                    + Allocate Surplus to Facility
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 5. Matching & Estimated Landed Cost Accordion */}
        <div className="rounded-2xl border border-steel-200 bg-white overflow-hidden dark:border-steel-800 dark:bg-[#1a2b21]/40">
          <button
            type="button"
            onClick={() => toggleSection("matchingCost")}
            className="flex w-full items-center justify-between p-4 text-left font-archivo text-sm font-bold text-ink-900 dark:text-white hover:bg-steel-50/50 dark:hover:bg-white/[0.02] transition"
          >
            <span>{mode === "receiver" ? "Matching & Landed Cost" : "Matching & Estimated Landed Cost"}</span>
            <svg className={`size-4 text-steel-400 transition-transform duration-200 ${openSections.matchingCost ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {openSections.matchingCost && (
            <div className="border-t border-steel-100 p-4 dark:border-steel-800/80 text-xs space-y-3">
              {/* Top candidate matches */}
              {candidateMatches.length > 0 && (
                <div>
                  <p className="text-steel-500 dark:text-steel-400 mb-2 font-medium">Top Compatible Receiver Yards</p>
                  <div className="space-y-1.5">
                    {candidateMatches.map((cand) => {
                      const rec = dataset.receivers.find((r) => r.id === cand.receiverId);
                      return (
                        <div
                          key={cand.receiverId}
                          className="flex items-center justify-between p-2.5 rounded-xl border border-steel-100 bg-steel-50/50 dark:border-steel-800 dark:bg-white/[0.02]"
                        >
                          <div>
                            <p className="font-semibold text-ink-900 dark:text-white">{rec?.name || cand.receiverId}</p>
                            <p className="text-[10px] text-steel-500">{cand.distanceKm} km transit radius</p>
                          </div>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {Math.round(cand.score * 100)}% Match
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Landed cost summary card */}
              <div className="pt-2">
                <LandedCostCard calculation={landedCostCalc} compact />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <Modal isOpen={showDeleteModal} onClose={() => setShowDeleteModal(false)} className="max-w-md p-6">
          <h3 className="font-archivo text-lg font-bold text-ink-900 dark:text-white">Delete Material Passport</h3>
          <p className="mt-2 text-xs text-steel-600 dark:text-gray-300">
            Are you sure you want to delete <strong>{material.name || materialTypeLabel(material.type)}</strong> ({material.id})? This action cannot be undone.
          </p>
          {deleteError && (
            <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">{deleteError}</p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              className="rounded-xl border border-steel-300 px-4 py-2 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:text-gray-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-50"
            >
              {isDeleting ? "Deleting..." : "Delete Material"}
            </button>
          </div>
        </Modal>
      )}

      {/* Edit Passport Modal */}
      {showEditModal && (
        <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} className="max-w-lg p-6">
          <h3 className="font-archivo text-lg font-bold text-ink-900 dark:text-white">Edit Material Passport</h3>
          <p className="mt-1 text-xs text-steel-500">Update specifications and reference pricing for {material.id}.</p>

          <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-steel-700 dark:text-gray-300 mb-1">Condition</label>
              <select
                value={editCondition}
                onChange={(e) => setEditCondition(e.target.value as "good" | "fair" | "poor")}
                className="w-full rounded-xl border border-steel-300 bg-white px-3 py-2 dark:border-steel-700 dark:bg-[#121f17] dark:text-white"
              >
                <option value="good">Good (Reusable / Prime)</option>
                <option value="fair">Fair (Standard Recyclable)</option>
                <option value="poor">Poor (Downcyclable / Fill)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-steel-700 dark:text-gray-300 mb-1">Quality Grade</label>
              <select
                value={editGrade}
                onChange={(e) => setEditGrade(e.target.value as "A" | "B" | "C")}
                className="w-full rounded-xl border border-steel-300 bg-white px-3 py-2 dark:border-steel-700 dark:bg-[#121f17] dark:text-white"
              >
                <option value="A">Grade A (Structural / Direct Re-use)</option>
                <option value="B">Grade B (Secondary Processing)</option>
                <option value="C">Grade C (Crushed Aggregate / Bulk)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-steel-700 dark:text-gray-300 mb-1">Reference Price per Tonne (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                placeholder="e.g. 1500"
                className="w-full rounded-xl border border-steel-300 bg-white px-3 py-2 dark:border-steel-700 dark:bg-[#121f17] dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-steel-700 dark:text-gray-300 mb-1">Survey Notes &amp; Observations</label>
              <textarea
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Notes regarding dismantling, staging, handling..."
                className="w-full rounded-xl border border-steel-300 bg-white px-3 py-2 dark:border-steel-700 dark:bg-[#121f17] dark:text-white"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2 pt-2 border-t border-steel-100 dark:border-steel-800">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="rounded-xl border border-steel-300 px-4 py-2 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:text-gray-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="rounded-xl bg-[#164b2d] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#22633e] disabled:opacity-50 transition"
              >
                {isSavingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Internal Surplus Allocation Modal */}
      {showAllocateModal && (
        <AllocateSurplusModal
          isOpen={showAllocateModal}
          onClose={() => setShowAllocateModal(false)}
          material={material}
          ledger={ledger}
          receivers={dataset.receivers}
          onAllocate={handleInternalAllocate}
        />
      )}

      {/* Commercial Terms Negotiation Modal */}
      {showNegotiateModal && (
        <Modal
          isOpen={showNegotiateModal}
          onClose={() => {
            if (!isSubmittingNegotiation) {
              setShowNegotiateModal(false);
            }
          }}
          className="max-w-lg p-6 max-h-[90vh] overflow-y-auto"
        >
          {negotiationSuccess ? (
            <div className="py-3 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <svg className="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h3 className="mt-3 font-archivo text-xl font-bold text-ink-900 dark:text-white">
                Commercial Proposal Dispatched!
              </h3>
              <p className="mt-2 text-xs text-steel-600 dark:text-steel-300">
                Your counter-terms for <strong>{negotiateQuantity} tonnes</strong> of{" "}
                <strong>{materialTypeLabel(material.type)}</strong> have been submitted to{" "}
                <strong>{resolvedProject?.name || "the provider"}</strong>.
              </p>

              <div className="mt-4 rounded-xl border border-steel-200 bg-steel-50/70 p-3.5 text-left text-xs dark:border-steel-800 dark:bg-steel-900/50">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-steel-500">Proposed Quantity</span>
                    <p className="font-semibold text-ink-900 dark:text-white">{negotiateQuantity} tonnes</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-steel-500">Proposed Price</span>
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {negotiatePrice ? `₹${Number(negotiatePrice).toLocaleString("en-IN")}/tonne` : "Standard ex-works"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-steel-500">Target Date</span>
                    <p className="font-semibold text-ink-900 dark:text-white">{negotiateDate || "Standard Lead Time"}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-steel-500">Destination</span>
                    <p className="font-semibold text-ink-900 dark:text-white truncate">{negotiateDestination}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowNegotiateModal(false);
                    if (onClose) onClose();
                    navigate(`/app/receiver/demand?demand=${encodeURIComponent(negotiationSuccess.demandId)}`);
                  }}
                  className="inline-flex min-h-10 w-full sm:w-auto items-center justify-center rounded-xl bg-[#164b2d] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#1e5836]"
                >
                  View Active Requests →
                </button>
                <button
                  type="button"
                  onClick={() => setShowNegotiateModal(false)}
                  className="inline-flex min-h-10 w-full sm:w-auto items-center justify-center rounded-xl border border-steel-300 bg-white px-5 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:bg-transparent dark:text-steel-200"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between pb-3 border-b border-steel-100 dark:border-steel-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {negotiationModalMode === "accept_price" ? "Accept Listed Price" : "Make an Offer"}
                    </span>
                    <span className="text-[11px] font-mono text-steel-400">{material.id}</span>
                  </div>
                  <h3 className="mt-1 font-archivo text-lg font-bold text-ink-900 dark:text-white">
                    {negotiationModalMode === "accept_price" ? "Accept Listed Price" : "Make an Offer"}
                  </h3>
                  <p className="text-xs text-steel-500 dark:text-steel-400">
                    {negotiationModalMode === "accept_price"
                      ? `Confirm required quantity at the provider's listed reference price of ₹${(material.pricePerT || 0).toLocaleString("en-IN")}/tonne.`
                      : `Propose your desired quantity and price per tonne to ${resolvedProject?.name || "the provider"}.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNegotiateModal(false)}
                  className="rounded-lg p-1 text-steel-400 hover:bg-steel-100 hover:text-steel-700 dark:hover:bg-steel-800 dark:hover:text-steel-200"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleNegotiateSubmit} className="mt-4 space-y-4 text-xs">
                {/* Material reference info card */}
                <div className="flex items-center gap-3 rounded-xl border border-steel-200 bg-steel-50/80 p-3 dark:border-steel-800 dark:bg-steel-900/60">
                  <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-steel-200 dark:bg-steel-800">
                    <MaterialCoverImage
                      material={{ materialType: material.type, name: material.name }}
                      className="size-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-bold text-ink-900 dark:text-white">
                        {material.name || materialTypeLabel(material.type)}
                      </p>
                    </div>
                    <p className="text-[11px] text-steel-500 dark:text-steel-400">
                      {resolvedProject?.name || "Verified Provider"} · <span className="font-semibold text-emerald-700 dark:text-emerald-400">✓ Verified</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono font-bold text-ink-900 dark:text-white">
                      {(material.available_qty ?? material.quantityT ?? 0).toLocaleString("en-IN")} t
                    </span>
                    <p className="text-[10px] text-steel-500">Available</p>
                  </div>
                </div>

                {/* Quantity with [-] [input] [+] Stepper */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-steel-700 dark:text-gray-300">
                      Quantity (Tonnes)
                    </label>
                    <span className="text-[10px] text-steel-500">
                      Available: {(material.available_qty ?? material.quantityT ?? 0).toLocaleString("en-IN")} t
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const current = Number(negotiateQuantity) || 1;
                        if (current > 1) setNegotiateQuantity(String(current - 1));
                      }}
                      className="flex size-9 items-center justify-center rounded-xl border border-steel-200 bg-steel-50 text-base font-bold text-ink-900 hover:bg-steel-100 dark:border-steel-700 dark:bg-steel-800 dark:text-white"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0.1"
                      max={Number(material.available_qty ?? material.quantityT ?? 9999)}
                      step="1"
                      required
                      value={negotiateQuantity}
                      onChange={(e) => setNegotiateQuantity(e.target.value)}
                      placeholder="e.g. 50"
                      className="flex-1 rounded-xl border border-steel-300 bg-white px-3 py-2 text-center text-sm font-bold text-ink-900 dark:border-steel-700 dark:bg-[#121f17] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const maxAvail = Number(material.available_qty ?? material.quantityT ?? 9999);
                        const current = Number(negotiateQuantity) || 0;
                        if (current < maxAvail) setNegotiateQuantity(String(current + 1));
                      }}
                      className="flex size-9 items-center justify-center rounded-xl border border-steel-200 bg-steel-50 text-base font-bold text-ink-900 hover:bg-steel-100 dark:border-steel-700 dark:bg-steel-800 dark:text-white"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Proposed Price per tonne */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-steel-700 dark:text-gray-300">
                      {negotiationModalMode === "accept_price" ? "Listed Price (₹ / Tonne) 🔒" : "Your Proposed Price (₹ / Tonne)"}
                    </label>
                    {material.pricePerT ? (
                      <span className="text-[10px] text-steel-500">
                        Listed: ₹{material.pricePerT.toLocaleString("en-IN")}/t
                      </span>
                    ) : null}
                  </div>
                  <input
                    type="number"
                    min="1"
                    step="100"
                    required
                    readOnly={negotiationModalMode === "accept_price"}
                    disabled={negotiationModalMode === "accept_price"}
                    value={negotiationModalMode === "accept_price" ? (material.pricePerT || "") : negotiatePrice}
                    onChange={(e) => {
                      if (negotiationModalMode !== "accept_price") {
                        setNegotiatePrice(e.target.value);
                      }
                    }}
                    placeholder="e.g. 42000"
                    className={cn(
                      "w-full rounded-xl border px-3 py-2 font-medium",
                      negotiationModalMode === "accept_price"
                        ? "border-steel-200 bg-steel-50 text-ink-900 dark:border-steel-800 dark:bg-steel-900/60 dark:text-white cursor-not-allowed"
                        : "border-steel-300 bg-white text-ink-900 dark:border-steel-700 dark:bg-[#121f17] dark:text-white"
                    )}
                  />
                </div>

                {/* Dynamically Calculated Total Amount */}
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                      Total Amount (Approx.)
                    </span>
                    <span className="text-base font-bold text-ink-900 dark:text-white">
                      ₹{(() => {
                        const q = Number(negotiateQuantity) || 0;
                        const p = negotiationModalMode === "accept_price" ? (material.pricePerT || 0) : (Number(negotiatePrice) || 0);
                        return (q * p).toLocaleString("en-IN");
                      })()}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                    Calculated as {negotiateQuantity || 0} tonnes × ₹{negotiationModalMode === "accept_price" ? (material.pricePerT || 0).toLocaleString("en-IN") : (Number(negotiatePrice) || 0).toLocaleString("en-IN")} / tonne
                  </p>
                </div>

                {/* Structured terms badge notice */}
                <div className="rounded-xl border border-steel-200 bg-steel-50/70 p-3 text-center dark:border-steel-800 dark:bg-steel-900/40">
                  <p className="text-[11px] text-steel-600 dark:text-steel-400">
                    🤝 <strong>Structured Offer Process:</strong> Direct numerical rates &amp; quantities only. 5 rounds max with 48h validity per round under 100% Escrow Protection.
                  </p>
                </div>

                {negotiationError && (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                    {negotiationError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-steel-100 dark:border-steel-800">
                  <button
                    type="button"
                    disabled={isSubmittingNegotiation}
                    onClick={() => setShowNegotiateModal(false)}
                    className="rounded-xl border border-steel-300 px-4 py-2 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:text-gray-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    id="submit-negotiation-terms-btn"
                    disabled={isSubmittingNegotiation}
                    className="rounded-xl bg-[#164b2d] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#22633e] disabled:opacity-50 transition"
                  >
                    {isSubmittingNegotiation
                      ? "Sending..."
                      : negotiationModalMode === "accept_price"
                      ? "Accept & Send Offer"
                      : "Send Offer"}
                  </button>
                </div>
              </form>
            </>
          )}
        </Modal>
      )}
      {/* Floating Add to Cart Toast Notification */}
      {cartToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl border border-emerald-400 bg-[#0f2d1b] px-4 py-3 text-white shadow-2xl animate-in fade-in slide-in-from-bottom-3">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white">✓</div>
          <div className="text-xs">
            <p className="font-bold text-emerald-300">Added to Cart</p>
            <p className="text-steel-200">{cartToast.message}</p>
          </div>
          <Link
            to="/app/receiver/cart"
            className="ml-2 inline-flex items-center rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-400 shadow-xs"
          >
            View Cart →
          </Link>
          <button
            type="button"
            onClick={() => setCartToast(null)}
            className="ml-1 text-steel-400 hover:text-white"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
