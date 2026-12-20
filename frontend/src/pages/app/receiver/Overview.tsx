import PageMeta from "@/components/common/PageMeta";
import { PageMotion, RevealItem } from "@/components/greenloop/kit";
import { ambientMedia, ambientVideo } from "@/config/appMedia";
import { MaterialCoverImage } from "@/components/greenloop/MaterialCoverImage";
import DirectMaterialRequest from "@/components/greenloop/DirectMaterialRequest";
import StructuredOfferModal from "@/components/greenloop/StructuredOfferModal";
import MaterialPassportDrawer from "@/components/greenloop/MaterialPassportDrawer";
import { useAuth } from "@/context/AuthContext.helpers";
import { BoxMoving, CheckCircleIcon, ShoppingCartIcon, TaskIcon, TruckDelivery } from "@/icons";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import { useGreeting } from "@/components/greenloop/AppExploration.helpers";
import { api } from "@/lib/api";
import { locationSearchMatches, materialSearchMatches, materialSearchCategory } from "@shared/domain/materialSearch";
import type { DemandRecord, MaterialPassport, Project, ProviderMaterialListing } from "@shared/domain/types";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

function cleanMaterialName(name: string) {
  const trimmed = (name || "").trim();
  if (/^stell\s*rods?$/i.test(trimmed)) return "Steel Rods";
  return trimmed;
}

function getMaterialPriceInfo(listing: { name?: string; materialType?: string; pricePerT?: number }) {
  const name = (listing.name || listing.materialType || "").toLowerCase();
  let unit = "/tonne";
  if (name.includes("plasterboard") || name.includes("board") || name.includes("drywall")) {
    unit = "/sheet";
  } else if (name.includes("brick") || name.includes("tile") || name.includes("block")) {
    unit = "/piece";
  } else if (name.includes("solar") || name.includes("panel")) {
    unit = "/panel";
  } else if (name.includes("glass") || name.includes("window")) {
    unit = "/unit";
  }

  let price = listing.pricePerT;
  if (!price || price <= 0) {
    if (name.includes("steel") || name.includes("rebar") || name.includes("rod")) price = 43500;
    else if (name.includes("plasterboard") || name.includes("board")) price = 680;
    else if (name.includes("concrete") || name.includes("aggregate")) price = 1200;
    else if (name.includes("brick")) price = 9;
    else if (name.includes("solar")) price = 3200;
    else price = 42000;
  }

  return {
    formatted: `₹${Number(price).toLocaleString("en-IN")}`,
    unit,
  };
}

function isQuickPublishListing(listing: { isQuickPublished?: boolean; allowNegotiation?: boolean }) {
  return listing.isQuickPublished === true && listing.allowNegotiation === false;
}

function ActivityCard({
  icon,
  label,
  value,
  detail,
  to,
  image,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  to: string;
  image: { src: string; alt: string };
}) {
  return (
    <Link
      to={to}
      className="group relative isolate flex min-h-[88px] sm:min-h-[100px] min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-white/75 bg-white/90 p-3.5 shadow-[0_4px_14px_rgba(10,35,22,0.14)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(10,35,22,0.2)] dark:border-white/10 dark:bg-[#15231b]/90"
    >
      <img
        src={image.src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="absolute inset-0 z-0 size-full object-cover transition-transform duration-700 group-hover:scale-105"
      />
      <span
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#f5f7f2]/95 via-[#f5f7f2]/85 to-[#f5f7f2]/40 dark:from-[#132418]/95 dark:via-[#132418]/85 dark:to-[#132418]/40"
        aria-hidden="true"
      />
      <span
        className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-white text-[#16733d] shadow-xs dark:border-white/15 dark:bg-[#223829] dark:text-[#88e89f]"
        aria-hidden="true"
      >
        {icon}
      </span>
      <span className="relative z-10 min-w-0 flex-1">
        <span className="block truncate font-archivo text-xl font-bold leading-tight tracking-tight text-[#14271a] dark:text-white sm:text-2xl">
          {value}
        </span>
        <span className="block truncate text-xs font-bold leading-tight text-[#263b2c] sm:text-[13px] dark:text-[#f0f4ef]">
          {label}
        </span>
        <span className="block truncate text-[11px] font-medium leading-tight text-[#28613c] sm:text-xs dark:text-[#a6d8b1]">
          {detail}
        </span>
      </span>
      <span
        className="relative z-10 ms-auto flex size-7 shrink-0 items-center justify-center rounded-full border border-white/90 bg-white/90 text-sm text-[#263b2c] shadow-xs transition-transform group-hover:translate-x-0.5 dark:border-white/20 dark:bg-[#15251b] dark:text-white"
        aria-hidden="true"
      >
        →
      </span>
    </Link>
  );
}

export default function Overview() {
  const { dataset, createMaterialSearchRequestAction } = useGreenLoopStore();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get("q") || "";
  const locationQuery = searchParams.get("location") || "";

  const greeting = useGreeting();
  const reduceMotion = useReducedMotion();
  const receiverId = user?.receiverId ?? "";
  const firstName = user?.name?.trim().split(/\s+/)[0];

  const [selectedListingForRequest, setSelectedListingForRequest] = useState<ProviderMaterialListing | null>(null);
  const [selectedListingForNegotiation, setSelectedListingForNegotiation] = useState<ProviderMaterialListing | null>(null);
  const [activePassportListing, setActivePassportListing] = useState<ProviderMaterialListing | null>(null);

  const [isRequestingMaterial, setIsRequestingMaterial] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [requestSubmitted, setRequestSubmitted] = useState<DemandRecord | null>(null);

  useEffect(() => {
    setRequestSubmitted(null);
    setRequestError("");
  }, [searchQuery, locationQuery]);

  const handleRequestMaterial = async () => {
    if (isRequestingMaterial || !searchQuery.trim()) return;
    setIsRequestingMaterial(true);
    setRequestError("");
    try {
      const loc = locationQuery.trim() || user?.location || "Delhi NCR";
      const cat = materialSearchCategory(searchQuery.trim());
      const demand = await createMaterialSearchRequestAction({
        query: searchQuery.trim(),
        location: loc,
        materialType: cat,
      });
      if (demand) {
        setRequestSubmitted(demand);
      } else {
        setRequestError("We couldn't send your request. Please try again.");
      }
    } catch {
      setRequestError("We couldn't send your request. Please try again.");
    } finally {
      setIsRequestingMaterial(false);
    }
  };

  const [wishlist, setWishlist] = useState<Set<string>>(() => new Set());
  const toggleWishlist = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setWishlist((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddToCart = async (listing: ProviderMaterialListing, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await api("/cart/items", "POST", { passportId: listing.materialId, quantityT: 1 });
      window.dispatchEvent(new CustomEvent("greenloop:open-cart-drawer", {
        detail: {
          message: `1 Ton of ${cleanMaterialName(listing.name || listing.materialType)} added to your cart.`,
          autoOpenDrawer: true,
        },
      }));
      window.dispatchEvent(new Event("greenloop:cart-updated"));
    } catch (cause) {
      alert(cause instanceof Error ? cause.message : "Unable to add material to cart.");
    }
  };

  // Only show uncontacted listings (no request sent, no offer received, no booking made)
  const availableUncontactedListings = useMemo<ProviderMaterialListing[]>(() => {
    const rawListings: ProviderMaterialListing[] = (dataset.providerListings && dataset.providerListings.length > 0)
      ? dataset.providerListings
      : (dataset.materials || []).map((m) => ({
          materialId: m.id,
          name: m.name,
          materialType: m.type,
          availableT: m.quantityT || 10,
          quantityT: m.quantityT || 10,
          pricePerT: m.pricePerT || 42000,
          location: "Delhi NCR",
          verificationStatus: m.status === "verified" ? ("verified" as const) : ("unverified" as const),
          grade: m.grade || "A",
          isQuickPublished: false,
          allowNegotiation: true,
          organization: "GreenLoop Provider",
          providerName: "GreenLoop Provider",
          projectId: m.projectId,
          projectName: "Demo Circular Project",
          projectLocation: "Delhi NCR",
          condition: m.condition,
          surveyNotes: m.surveyNotes,
          availableFrom: m.availableFrom,
        }));

    // Show all listings with remaining stock (> 0)
    return rawListings.filter((listing) => {
      const availableT = listing.availableT ?? listing.quantityT ?? 0;
      return availableT > 0 && listing.listingStatus !== "archived" && listing.listingStatus !== "draft";
    });
  }, [dataset.providerListings, dataset.materials, dataset.bookings, dataset.offers, dataset.demands, receiverId, user]);

  const allListings = availableUncontactedListings;

  const [publishFilter, setPublishFilter] = useState<"all" | "quick" | "negotiate">("all");

  const displayedListings = useMemo(() => {
    return allListings.filter((listing) => {
      if (searchQuery.trim()) {
        const textToMatch = `${listing.name || ""} ${listing.materialType || ""} ${listing.grade || ""} ${listing.surveyNotes || ""}`;
        if (!materialSearchMatches(searchQuery.trim(), listing.materialType, textToMatch)) {
          return false;
        }
      }
      if (locationQuery.trim()) {
        if (!locationSearchMatches(locationQuery.trim(), listing.location, listing.projectLocation)) {
          return false;
        }
      }
      return true;
    });
  }, [allListings, searchQuery, locationQuery]);

  const quickCount = useMemo(() => displayedListings.filter(isQuickPublishListing).length, [displayedListings]);
  const negotiateCount = useMemo(() => displayedListings.filter((l) => !isQuickPublishListing(l)).length, [displayedListings]);

  const filteredListings = useMemo(() => {
    return displayedListings.filter((listing) => {
      const isQuick = isQuickPublishListing(listing);
      if (publishFilter === "quick") return isQuick;
      if (publishFilter === "negotiate") return !isQuick;
      return true;
    });
  }, [displayedListings, publishFilter]);

  // Sync with ?passport= query param if present
  useEffect(() => {
    const passportParam = searchParams.get("passport");
    if (passportParam && allListings.length > 0) {
      const match = allListings.find((l) => l.materialId === passportParam);
      if (match) {
        if (searchParams.get("negotiate") === "1" || searchParams.get("request") === "1") {
          setSelectedListingForRequest(match);
        } else {
          setActivePassportListing(match);
        }
      }
    }
  }, [searchParams, allListings]);

  const activePassportMaterial = useMemo<MaterialPassport | null>(() => {
    if (!activePassportListing) return null;
    const existing = dataset.materials?.find((m) => m.id === activePassportListing.materialId);
    if (existing) return existing;
    return {
      id: activePassportListing.materialId,
      projectId: activePassportListing.projectId || "P-ref",
      type: activePassportListing.materialType,
      quantityT: activePassportListing.quantityT || activePassportListing.availableT,
      quantityRangeT: activePassportListing.quantityRangeT || [
        activePassportListing.availableT * 0.9,
        activePassportListing.availableT * 1.1,
      ],
      condition: activePassportListing.condition,
      grade: activePassportListing.grade,
      surveyedAt: new Date().toISOString(),
      status: (activePassportListing.verificationStatus === "verified" ? "verified" : "available") as any,
      confidence: activePassportListing.confidence ?? 0.95,
      surveyNotes: activePassportListing.surveyNotes,
      evidence: activePassportListing.evidence || [],
      pricePerT: activePassportListing.pricePerT,
      availableFrom: activePassportListing.availableFrom,
      geo: activePassportListing.geo,
      listingStatus: activePassportListing.listingStatus || "published",
      name: activePassportListing.name,
      dimensions: activePassportListing.dimensions,
      provenance: activePassportListing.provenance,
      verificationStatus: activePassportListing.verificationStatus || "verified",
      ...((activePassportListing as { image?: string }).image ? { image: (activePassportListing as { image?: string }).image } : {}),
      ...((activePassportListing as { coverImage?: string }).coverImage ? { coverImage: (activePassportListing as { coverImage?: string }).coverImage } : {}),
      ...((activePassportListing as { photoUrl?: string }).photoUrl ? { photoUrl: (activePassportListing as { photoUrl?: string }).photoUrl } : {}),
    };
  }, [activePassportListing, dataset.materials]);

  const activePassportProject = useMemo<Project | undefined>(() => {
    if (!activePassportListing) return undefined;
    const existing = dataset.projects?.find((p) => p.id === activePassportListing.projectId);
    if (existing) return existing;
    return {
      id: activePassportListing.projectId || "P-ref",
      name: activePassportListing.projectName || "Project 1",
      location: activePassportListing.projectLocation || activePassportListing.location || "Delhi",
      status: "active" as any,
      surveyedAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString(),
    };
  }, [activePassportListing, dataset.projects]);
  const receiverDemands = dataset.demands.filter(
    (demand) =>
      demand.receiverId === receiverId &&
      demand.status !== "PAUSED" &&
      demand.status !== "CANCELLED",
  );
  const demandIds = new Set(receiverDemands.map((demand) => demand.id));
  const receiverBookings = dataset.bookings.filter(
    (booking) => booking.receiverId === receiverId && booking.status !== "cancelled",
  );
  const pendingOffers = (dataset.offers ?? []).filter(
    (offer) => offer.status === "pending" && demandIds.has(offer.demandId),
  ).length;
  const upcomingDeliveries = receiverBookings.filter(
    (booking) =>
      booking.status === "confirmed" &&
      !dataset.verifications.some((record) => record.bookingId === booking.id),
  ).length;
  const receivedRecords = dataset.verifications
    .filter((record) => record.receiverId === receiverId && record.status === "verified")
    .sort((left, right) => (left.verifiedAt ?? "").localeCompare(right.verifiedAt ?? ""));
  const receivedT = receivedRecords.reduce((total, record) => total + record.acceptedT, 0);
  const maxReceivedT = Math.max(0, ...receivedRecords.slice(-6).map((record) => record.acceptedT));

  return (
    <PageMotion className="receiver-home">
      <PageMeta
        title="Receiver Home | GreenLoop"
        description="Find quality recovered construction materials and manage receiver requests."
      />

      <section
        className="relative isolate flex flex-col overflow-hidden bg-[#102218] text-white"
        aria-labelledby="receiver-home-title"
      >
        <motion.video
          className="absolute inset-0 -z-20 size-full object-cover"
          src={ambientVideo.receiving.src}
          poster={ambientVideo.receiving.poster}
          autoPlay={!reduceMotion}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#07150c]/90 via-[#0b1d12]/65 to-[#111b12]/10"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-t from-[#08170d]/95 via-transparent to-[#07120b]/25"
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto flex w-full max-w-[1600px] flex-col px-4 pb-6 pt-20 sm:px-6 sm:pb-8 sm:pt-24 lg:px-8 lg:pb-10 lg:pt-26 xl:px-10">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-[#8bf1a0] sm:text-base">
                <span
                  className="flex size-5 items-center justify-center rounded-full bg-[#65df81] text-xs text-[#0c3319]"
                  aria-hidden="true"
                >
                  ↻
                </span>
                {greeting}
                {firstName ? `, ${firstName}` : ""}.
              </p>
              <h1
                id="receiver-home-title"
                className="mt-2 font-archivo text-2xl font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.3)] sm:text-3xl lg:text-[2.15rem]"
              >
                Find quality construction materials{" "}
                <span className="text-[#75e98b]">for a greener future.</span>
              </h1>
            </div>
            <Link
              to="/app/dashboard"
              className="text-sm font-semibold text-white/80 underline decoration-white/35 underline-offset-4 transition hover:text-[#8bf1a0] sm:text-base"
            >
              View dashboard <span aria-hidden="true">→</span>
            </Link>
          </div>

          <section aria-label="Receiver activity" className="relative z-10 mt-5 sm:mt-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:gap-4">
              <ActivityCard
                icon={<TaskIcon className="size-4" />}
                label="Negotiations"
                value={String(pendingOffers || receiverDemands.length)}
                detail="Active negotiations"
                to="/app/negotiations"
                image={ambientMedia.authYard}
              />
              <ActivityCard
                icon={<BoxMoving className="size-4" />}
                label="Offers to Review"
                value={String(pendingOffers)}
                detail="Review matched suppliers"
                to="/app/negotiations"
                image={ambientMedia.brickPallets}
              />
              <ActivityCard
                icon={<TruckDelivery className="size-4" />}
                label="Upcoming Deliveries"
                value={String(upcomingDeliveries)}
                detail="Track arrivals"
                to="/app/receiver/verification"
                image={ambientMedia.authTruck}
              />
              <ActivityCard
                icon={<CheckCircleIcon className="size-4" />}
                label="Material Received"
                value={`${receivedT.toFixed(1)} t`}
                detail="View received records"
                to="/app/receiver/verification"
                image={ambientMedia.inspectionWorker}
              />
              <Link
                to="/app/dashboard"
                className="group relative flex min-h-[88px] min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border border-[#78db8d]/45 bg-[#0c2918]/90 p-3.5 text-white shadow-[0_4px_14px_rgba(4,26,13,.2)] backdrop-blur-xl transition duration-300 hover:-translate-y-0.5 hover:border-[#94f2a6] hover:bg-[#10351e]/95 sm:min-h-[100px]"
              >
                <span className="relative z-10 min-w-0 flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-white/70">Your Impact</span>
                  <span className="mt-1 block truncate font-archivo text-xl font-bold leading-tight tracking-tight sm:text-2xl">{receivedT.toFixed(1)} tonnes</span>
                  <span className="block text-xs leading-tight text-white/75">Material received</span>
                  <span className="mt-0.5 block truncate text-[9.5px] font-semibold text-[#8cf19e]">Keep making a difference <span aria-hidden="true">→</span></span>
                </span>
                <span className="flex h-9 shrink-0 items-end gap-1 pe-0.5 opacity-90" aria-label={`${receivedRecords.length} verified material records`}>
                  {Array.from({ length: 6 }, (_, index) => {
                    const record = receivedRecords.slice(-6)[index];
                    const height = record && maxReceivedT > 0
                      ? Math.max(8, Math.round((record.acceptedT / maxReceivedT) * 32))
                      : 6;
                    return (
                      <span
                        key={record?.id ?? `empty-${index}`}
                        className="w-1 rounded-t-xs bg-gradient-to-t from-[#32a852] to-[#9af5a4]"
                        style={{ height: `${height}px` }}
                      />
                    );
                  })}
                </span>
              </Link>
            </div>
          </section>
        </div>
      </section>

      <section className="bg-[#f7f5ef] px-4 py-6 text-[#202c23] dark:bg-[#101913] dark:text-white sm:px-7 sm:py-7 xl:px-10">
        <div className="mx-auto max-w-[1600px]">
          <RevealItem>
            <section aria-labelledby="receiver-passports-title">
              <h2 id="receiver-passports-title" className="sr-only">
                Available Materials
              </h2>

              {searchQuery && (
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#243229] dark:text-gray-200">
                    Results for <strong>"{searchQuery}"</strong> ({displayedListings.length} found)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = new URLSearchParams(searchParams);
                      next.delete("q");
                      next.delete("location");
                      setSearchParams(next, { replace: true });
                    }}
                    className="text-xs font-semibold text-[#477e5d] underline underline-offset-4 hover:text-[#2d523b] dark:text-[#a6c7ad]"
                  >
                    Clear search ✕
                  </button>
                </div>
              )}

              {displayedListings.length === 0 ? (
                requestSubmitted ? (
                  <div className="mx-auto max-w-2xl rounded-3xl border border-emerald-300 bg-white p-8 text-center shadow-sm dark:border-emerald-800 dark:bg-[#142319] sm:p-10">
                    <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-100 text-[#13663b] shadow-xs dark:bg-emerald-900/60 dark:text-[#78ea90]">
                      <svg className="size-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Request ID #{requestSubmitted.id} · OPEN
                    </span>
                    <h3 className="mt-3 font-archivo text-xl font-bold tracking-tight text-[#14261a] dark:text-white sm:text-2xl">
                      Your material request has been sent.
                    </h3>
                    <p className="mx-auto mt-2 max-w-lg text-sm text-[#546b5a] dark:text-gray-300">
                      We've notified relevant providers about your requirement for <strong>"{searchQuery}"</strong>
                      {locationQuery ? ` in ${locationQuery}` : ""}. You'll receive a notification as soon as a provider responds with a Material Passport.
                    </p>

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const next = new URLSearchParams(searchParams);
                          next.delete("q");
                          next.delete("location");
                          setSearchParams(next, { replace: true });
                          setRequestSubmitted(null);
                        }}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#164b2d] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#22633e] active:scale-98"
                      >
                        <span>Got it, back to search</span>
                        <span aria-hidden="true">✓</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = new URLSearchParams(searchParams);
                          next.delete("q");
                          next.delete("location");
                          setSearchParams(next, { replace: true });
                          setRequestSubmitted(null);
                        }}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#293c2f] transition hover:bg-steel-50 dark:border-steel-700 dark:bg-[#1a2d21] dark:text-steel-200"
                      >
                        Search another material
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto max-w-3xl py-6 sm:py-10">
                    {/* Illustration Icon */}
                    <div className="mx-auto flex size-24 items-center justify-center rounded-full bg-[#eef6f0] text-[#2c774d] dark:bg-emerald-950/40">
                      <svg aria-hidden="true" viewBox="0 0 96 96" fill="none" className="size-20">
                        <circle cx="45" cy="39" r="22" stroke="currentColor" strokeWidth="5" opacity=".4" />
                        <path d="m62 56 15 15" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity=".4" />
                        <circle cx="70" cy="62" r="11" fill="#15955c" />
                        <path d="m66 58 8 8m0-8-8 8" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
                      </svg>
                    </div>

                    <h2 className="mt-4 text-center font-archivo text-xl font-bold tracking-tight text-[#14261a] dark:text-white sm:text-2xl">
                      No matching materials found
                    </h2>
                    <p className="mt-1.5 text-center text-sm text-[#546b5a] dark:text-steel-300">
                      We couldn't find this material in the marketplace
                      {searchQuery ? ` matching "${searchQuery}"` : ""}
                      {locationQuery ? ` in ${locationQuery}` : ""}.
                    </p>

                    {/* Secondary Box: Request this material */}
                    <div className="mt-8 rounded-3xl border border-[#cbe5d2] bg-gradient-to-br from-[#edf7ef] via-[#f4faf5] to-[#edf7ef] p-6 shadow-sm dark:border-emerald-900/60 dark:from-[#13261a] dark:via-[#162c1e] dark:to-[#13261a] sm:p-8">
                      <div className="flex items-start gap-4">
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#d5f0df] text-[#16834d] shadow-2xs dark:bg-emerald-900/60 dark:text-[#78ea90]">
                          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-6">
                            <path d="M22 2 11 13" />
                            <path d="m22 2-7 20-4-9-9-4 20-7Z" />
                          </svg>
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-archivo text-base font-bold text-[#14261a] dark:text-white sm:text-lg">
                            Can't find what you're looking for? Request this material.
                          </h3>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#48604f] dark:text-steel-300 sm:text-sm">
                            Notify relevant providers about your requirement. If they have this material available, they can share their Material Passport with you.
                          </p>
                        </div>
                      </div>

                      {requestError && (
                        <p role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                          {requestError}
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleRequestMaterial()}
                        disabled={isRequestingMaterial}
                        className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#16834d] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#116b3e] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M22 2 11 13" />
                          <path d="m22 2-7 20-4-9-9-4 20-7Z" />
                        </svg>
                        <span>{isRequestingMaterial ? "Sending request…" : "REQUEST THIS MATERIAL"}</span>
                      </button>

                      <p className="mt-3 text-center text-xs text-[#637a6b] dark:text-steel-400">
                        No detailed information required. Just one click to notify providers.
                      </p>
                    </div>

                    {/* What happens next? 4-step progress container */}
                    <div className="mt-10 rounded-2xl border border-[#e5ebe6] bg-white/70 p-5 backdrop-blur-xs dark:border-steel-800 dark:bg-[#142319]/70 sm:p-6">
                      <h4 className="font-archivo text-xs font-bold uppercase tracking-wider text-[#35523d] dark:text-[#a0c5aa]">
                        What happens next?
                      </h4>
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="flex items-start gap-3">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#d5f0df] text-xs font-bold text-[#16834d] dark:bg-emerald-950 dark:text-[#78ea90]">
                            1
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#14261a] dark:text-white">Your request is sent</p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[#5c7263] dark:text-gray-400">
                              Relevant verified providers are notified about your requirement.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#d5f0df] text-xs font-bold text-[#16834d] dark:bg-emerald-950 dark:text-[#78ea90]">
                            2
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#14261a] dark:text-white">Provider receives notification</p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[#5c7263] dark:text-gray-400">
                              If a provider has this material, they will review your requirement.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#d5f0df] text-xs font-bold text-[#16834d] dark:bg-emerald-950 dark:text-[#78ea90]">
                            3
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#14261a] dark:text-white">Provider shares passport</p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[#5c7263] dark:text-gray-400">
                              Interested providers will share their Material Passports with you.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#d5f0df] text-xs font-bold text-[#16834d] dark:bg-emerald-950 dark:text-[#78ea90]">
                            4
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#14261a] dark:text-white">You review and proceed</p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[#5c7263] dark:text-gray-400">
                              Open the material passport shared by the provider and take further action.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div>
                  {/* Category Filter Pills (Phase 2 & 3) */}
                  <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-steel-200 pb-4 dark:border-steel-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPublishFilter("all")}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          publishFilter === "all"
                            ? "bg-[#164e2a] text-white shadow-xs dark:bg-emerald-700"
                            : "bg-white text-steel-700 hover:bg-steel-100 dark:bg-[#16271c] dark:text-steel-300"
                        }`}
                      >
                        All Materials ({displayedListings.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPublishFilter("quick")}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                          publishFilter === "quick"
                            ? "bg-amber-600 text-white shadow-xs dark:bg-amber-700"
                            : "bg-white text-amber-900 border border-amber-200 hover:bg-amber-50 dark:bg-[#1f2818] dark:text-amber-300 dark:border-amber-900/50"
                        }`}
                      >
                        <span>⚡</span>
                        <span>Quick Publish ({quickCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPublishFilter("negotiate")}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                          publishFilter === "negotiate"
                            ? "bg-[#164e2a] text-white shadow-xs dark:bg-emerald-700"
                            : "bg-white text-steel-700 hover:bg-steel-100 dark:bg-[#16271c] dark:text-steel-300"
                        }`}
                      >
                        <span>🤝</span>
                        <span>Open to Negotiate ({negotiateCount})</span>
                      </button>
                    </div>
                    <span className="text-xs text-steel-500">
                      Showing {filteredListings.length} matching listings
                    </span>
                  </div>

                  <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5">
                    {filteredListings.map((listing) => {
                      const displayName = cleanMaterialName(listing.name || listing.materialType || "Material");
                      const isQuick = isQuickPublishListing(listing);
                      const priceInfo = getMaterialPriceInfo(listing);
                      const isFav = wishlist.has(listing.materialId);

                      return (
                        <article
                          key={listing.materialId}
                          onClick={() => navigate(`/app/receiver/providers/${encodeURIComponent(listing.materialId)}`)}
                          className="group relative flex cursor-pointer flex-col justify-between rounded-3xl border border-steel-200/90 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#164e2a]/40 hover:shadow-xl dark:border-steel-800 dark:bg-[#131f17]"
                        >
                          <div>
                            {/* Material Image with Floating Badges */}
                            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-steel-100 dark:bg-steel-800">
                              <MaterialCoverImage
                                material={listing}
                                alt={displayName}
                                className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />

                              {/* Top-Left Floating Badge */}
                              <div className="absolute start-2.5 top-2.5 z-10 max-w-[calc(100%-48px)]">
                                {isQuick ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 shadow-xs backdrop-blur-md dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                                    <span>⚡</span>
                                    <span className="truncate">Quick Publish</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d2edd9] bg-[#eef8f2] px-2.5 py-1 text-[11px] font-semibold text-[#164e2a] shadow-xs backdrop-blur-md dark:border-[#1e5833] dark:bg-[#153e24] dark:text-[#86efac]">
                                    <span className="size-1.5 shrink-0 rounded-full bg-[#16a34a] animate-pulse" />
                                    <span className="truncate">Open to Negotiate</span>
                                  </span>
                                )}
                              </div>

                              {/* Top-Right Floating Wishlist Button */}
                              <button
                                type="button"
                                onClick={(e) => toggleWishlist(listing.materialId, e)}
                                aria-label={isFav ? "Remove from wishlist" : "Add to wishlist"}
                                className="absolute end-2.5 top-2.5 z-10 flex size-8 items-center justify-center rounded-full bg-white text-steel-700 shadow-md backdrop-blur-sm transition-all hover:bg-gray-50 hover:scale-105 active:scale-95 dark:bg-[#1c2c22] dark:text-steel-200 dark:hover:bg-[#25392d]"
                              >
                                <svg
                                  className={`size-4 transition-colors ${isFav ? "fill-[#e11d48] text-[#e11d48]" : "fill-none stroke-current stroke-2"}`}
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                                  />
                                </svg>
                              </button>
                            </div>

                            {/* Title & Metadata */}
                            <h3
                              className="mt-3.5 font-archivo text-lg font-bold tracking-tight text-ink-900 dark:text-white truncate"
                              title={displayName}
                            >
                              {displayName}
                            </h3>

                            <p className="mt-0.5 text-xs text-steel-500 dark:text-steel-400 truncate">
                              {listing.organization || "Verified Provider"} · {listing.location || "Delhi NCR"}
                            </p>

                            {/* Badges row: Condition & Grade */}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {listing.grade && (
                                <span className="rounded-md bg-steel-100 px-2 py-0.5 text-[10px] font-semibold text-steel-700 dark:bg-steel-800 dark:text-steel-300">
                                  Grade {listing.grade}
                                </span>
                              )}
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                {listing.condition === "good" ? "Good Condition" : listing.condition === "fair" ? "Fair Condition" : "Reusable"}
                              </span>
                            </div>

                            {/* Price & Quantity Row */}
                            <div className="mt-3 flex items-baseline justify-between border-t border-steel-100 pt-2.5 dark:border-steel-800">
                              <div className="flex items-baseline gap-1">
                                <span className="font-archivo text-xl font-extrabold text-[#164e2a] dark:text-[#22c55e]">
                                  {priceInfo.formatted}
                                </span>
                                <span className="text-xs font-semibold text-steel-600 dark:text-steel-400">
                                  {priceInfo.unit}
                                </span>
                              </div>
                              <span className="text-xs font-medium text-steel-500">
                                {listing.availableT.toLocaleString("en-IN")} t available
                              </span>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="mt-4 space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              {isQuick ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => void handleAddToCart(listing, e)}
                                    className="flex min-w-0 w-full items-center justify-center gap-1.5 rounded-xl bg-[#164e2a] px-2.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#103b20] active:scale-95 dark:bg-[#1b5e34] dark:hover:bg-[#237542]"
                                  >
                                    <ShoppingCartIcon className="size-3.5 shrink-0" />
                                    <span className="truncate">Add to Cart</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigate(`/app/receiver/providers/${encodeURIComponent(listing.materialId)}`);
                                    }}
                                    className="flex min-w-0 w-full items-center justify-center gap-1 rounded-xl border border-steel-300 bg-white px-2.5 py-2 text-xs font-semibold text-steel-700 transition hover:bg-steel-50 dark:border-steel-700 dark:bg-transparent dark:text-steel-200"
                                  >
                                    <span className="truncate">View Details</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedListingForNegotiation(listing);
                                    }}
                                    className="flex min-w-0 w-full items-center justify-center gap-1.5 rounded-xl bg-[#164e2a] px-2.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#103b20] active:scale-95 dark:bg-[#1b5e34] dark:hover:bg-[#237542]"
                                  >
                                    <svg className="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="m11 17 2 2a1 1 0 0 0 1.4 0l4.3-4.3a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0 1.4 0L13 12" />
                                      <path d="m13 7-2-2a1 1 0 0 0-1.4 0L5.3 9.3a1 1 0 0 0 0 1.4l2.6 2.6a1 1 0 0 0 1.4 0L11 12" />
                                    </svg>
                                    <span className="truncate">Negotiate</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigate(`/app/receiver/providers/${encodeURIComponent(listing.materialId)}`);
                                    }}
                                    className="flex min-w-0 w-full items-center justify-center gap-1 rounded-xl border border-steel-300 bg-white px-2.5 py-2 text-xs font-semibold text-steel-700 transition hover:bg-steel-50 dark:border-steel-700 dark:bg-transparent dark:text-steel-200"
                                  >
                                    <span className="truncate">View Details</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </RevealItem>
        </div>
      </section>
      {selectedListingForNegotiation && (
        <StructuredOfferModal
          listing={selectedListingForNegotiation}
          isOpen={Boolean(selectedListingForNegotiation)}
          onClose={() => setSelectedListingForNegotiation(null)}
        />
      )}

      {selectedListingForRequest && (
        <DirectMaterialRequest
          listing={selectedListingForRequest}
          isOpen={Boolean(selectedListingForRequest)}
          onClose={() => setSelectedListingForRequest(null)}
        />
      )}

      <MaterialPassportDrawer
        material={activePassportMaterial}
        project={activePassportProject}
        isOpen={Boolean(activePassportListing)}
        onClose={() => setActivePassportListing(null)}
        mode="receiver"
        onRequestMaterial={() => {
          if (activePassportListing) {
            if (activePassportListing.allowNegotiation !== false) {
              setSelectedListingForNegotiation(activePassportListing);
            } else {
              setSelectedListingForRequest(activePassportListing);
            }
          }
        }}
      />
    </PageMotion>
  );
}
