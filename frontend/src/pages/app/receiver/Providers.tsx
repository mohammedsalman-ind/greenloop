import PageMeta from "@/components/common/PageMeta";
import AuctionsBoard from "@/components/auctions/AuctionsBoard";
import SearchFilterBar from "@/components/greenloop/SearchFilterBar";
import { ambientMedia } from "@/config/appMedia";
import { MaterialCoverImage } from "@/components/greenloop/MaterialCoverImage";
import { useAuth } from "@/context/AuthContext.helpers";
import DirectMaterialRequest from "@/components/greenloop/DirectMaterialRequest";
import MaterialPassportDrawer from "@/components/greenloop/MaterialPassportDrawer";
import { EconomicViabilityBadge } from "@/components/greenloop/EconomicViabilityBadge";
import { EconomicRadiusBanner, EconomicUnviableCardWarning } from "@/components/greenloop/EconomicRadiusBanner";
import { AssetReuseTierBadge } from "@/components/greenloop/AssetReuseTierBadge";
import { classifyAssetReuseCategory } from "@/utils/reuseTiers";
import {
  evaluateEconomicViability,
} from "@/utils/economicRadius";
import { contextualMatch, geoDistanceKm } from "@shared/domain/capacity";
import type { AllocationCandidate, MaterialCondition, MaterialPassport, MaterialTypeKey, Project, ProviderMaterialListing } from "@shared/domain/types";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import { materialTypeLabel, parseDemandQuery } from "@/utils";
import type { DemandRecord } from "@shared/domain/types";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";

const types: MaterialTypeKey[] = ["concrete", "brick", "steel", "timber", "plasterboard", "glass"];
const conditions: MaterialCondition[] = ["good", "fair", "poor"];

type SortKey = "best-match" | "newest" | "quantity" | "price-asc" | "price-desc";
type ViewMode = "grid" | "list";

const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: "best-match", label: "Best match (recommended)" },
  { id: "newest", label: "Newest" },
  { id: "quantity", label: "Largest quantity" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
];

const EASE = [0.22, 1, 0.36, 1] as const;

/** "Ready now" while stock is ample, "Limited quantity" once it runs low. */
function stockStatus(listing: { availableT: number; availableFrom?: string }): { label: string; tone: "green" | "amber" } {
  if (listing.availableFrom) return { label: "Coming soon", tone: "amber" };
  return listing.availableT > 0 && listing.availableT <= 5
    ? { label: "Limited quantity", tone: "amber" }
    : { label: "Ready now", tone: "green" };
}


function StatIcon({ kind }: { kind: "providers" | "records" | "tonnes" }) {
  const paths = {
    providers: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M15.5 5.6a3.2 3.2 0 0 1 0 4.8M17.6 14.3c1.6.8 2.6 2.4 2.9 4.7" /></>,
    records: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></>,
    tonnes: <><path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z" /><path d="M4 12v5l8 4.5 8-4.5v-5" /><path d="M12 16.5V21" /></>,
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-5">
      {paths[kind]}
    </svg>
  );
}

export default function Providers() {
  const { t } = useTranslation();
  const { dataset, addDemandAction } = useGreenLoopStore();
  const { user } = useAuth();
  const receiverId = user?.receiverId ?? "";
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get("tab");
  const initialTab: "providers" | "auctions" = rawTab === "auctions" ? "auctions" : "providers";
  const [activeTab, setActiveTab] = useState<"providers" | "auctions">(initialTab);

  const [type, setType] = useState<string>((searchParams.get("materialType") as string) || "");
  const [location, setLocation] = useState("");
  const [materialSearch, setMaterialSearch] = useState("");
  const [minimumQuantity, setMinimumQuantity] = useState(searchParams.get("quantityT") || "");
  const [maximumQuantity, setMaximumQuantity] = useState("");
  const [minimumPrice, setMinimumPrice] = useState("");
  const [maximumPrice, setMaximumPrice] = useState(searchParams.get("budgetPerT") || "");
  const [availableBy, setAvailableBy] = useState(searchParams.get("neededBy") || "");
  const [condition, setCondition] = useState(searchParams.get("condition") || "");
  const [verificationFilter, setVerificationFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("best-match");
  const [view, setView] = useState<ViewMode>("grid");
  const [distanceTier, setDistanceTier] = useState<string>(searchParams.get("maxDistance") || "");
  const [enforceEconomicRadius, setEnforceEconomicRadius] = useState<boolean>(true);
  const [reuseTierFilter, setReuseTierFilter] = useState<"all" | "category_a" | "category_b">("all");

  // Synchronize filter state when query parameters change (e.g. from Demand, Details, Dashboard)
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "sent" || tabParam === "received") {
      navigate(`/app/receiver/demand?tab=${tabParam}`, { replace: true });
      return;
    }
    if (tabParam === "providers" || tabParam === "auctions") {
      setActiveTab(tabParam);
    }
    const matTypeParam = searchParams.get("materialType");
    if (matTypeParam !== null) setType(matTypeParam);
    const qtyParam = searchParams.get("quantityT");
    if (qtyParam !== null) setMinimumQuantity(qtyParam);
    const budgetParam = searchParams.get("budgetPerT");
    if (budgetParam !== null) setMaximumPrice(budgetParam);
    const conditionParam = searchParams.get("condition");
    if (conditionParam !== null) setCondition(conditionParam);
    const dateParam = searchParams.get("neededBy");
    if (dateParam !== null) setAvailableBy(dateParam);
    const maxDistParam = searchParams.get("maxDistance");
    if (maxDistParam !== null) setDistanceTier(maxDistParam);
  }, [searchParams, navigate]);
  const [selectedListingForRequest, setSelectedListingForRequest] = useState<ProviderMaterialListing | null>(null);
  const [activePassportListing, setActivePassportListing] = useState<ProviderMaterialListing | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastSuccess, setBroadcastSuccess] = useState<DemandRecord | null>(null);
  const listings = useMemo(() => dataset.providerListings ?? [], [dataset.providerListings]);

  // Only show uncontacted listings (no request sent, no offer received, no booking made)
  const availableUncontactedListings = useMemo(() => {
    return listings.filter((listing) => {
      const hasBooking = dataset.bookings?.some(
        (b) => b.materialId === listing.materialId && (b.receiverId === receiverId || (user?.id && b.receiverId === user.id)) && b.status !== "cancelled"
      );
      const hasOffer = (dataset.offers ?? []).some((o) => {
        if (o.status === "declined" || o.status === "withdrawn") return false;
        if (o.passportId === listing.materialId) return true;
        const demand = dataset.demands?.find((d) => d.id === o.demandId);
        return demand?.targetMaterialId === listing.materialId && (demand.receiverId === receiverId || demand.isOwner || (user?.id && demand.ownerId === user.id));
      });
      const hasDemand = (dataset.demands ?? []).some(
        (d) => d.targetMaterialId === listing.materialId && (d.receiverId === receiverId || d.isOwner || (user?.id && d.ownerId === user.id)) && d.status !== "CANCELLED"
      );
      return !hasBooking && !hasOffer && !hasDemand;
    });
  }, [listings, dataset.bookings, dataset.offers, dataset.demands, receiverId, user]);

  // Sync with ?passport= query param if present
  useEffect(() => {
    const passportParam = searchParams.get("passport");
    if (passportParam && listings.length > 0) {
      const match = listings.find((l) => l.materialId === passportParam);
      if (match && (!activePassportListing || activePassportListing.materialId !== match.materialId)) {
        setActivePassportListing(match);
      }
    }
  }, [searchParams, listings, activePassportListing]);

  const activePassportMaterial = useMemo<MaterialPassport | null>(() => {
    if (!activePassportListing) return null;
    const existing = dataset.materials?.find((m) => m.id === activePassportListing.materialId);
    if (existing) {
      return {
        ...existing,
        pricePerT: activePassportListing.pricePerT ?? existing.pricePerT,
        quantityT: activePassportListing.quantityT || existing.quantityT,
        availableFrom: activePassportListing.availableFrom ?? existing.availableFrom,
        verificationStatus: activePassportListing.verificationStatus ?? existing.verificationStatus,
      };
    }
    return {
      id: activePassportListing.materialId,
      projectId: activePassportListing.projectId,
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

  const providers = useMemo(() => [...new Set(availableUncontactedListings.map((listing) => listing.organization))], [availableUncontactedListings]);
  const invalidQuantityValue = [minimumQuantity, maximumQuantity].some((value) => value !== "" && Number(value) < 0);
  const invalidPriceValue = [minimumPrice, maximumPrice].some((value) => value !== "" && Number(value) < 0);
  const invalidQuantityRange = !invalidQuantityValue && minimumQuantity !== "" && maximumQuantity !== "" && Number(minimumQuantity) > Number(maximumQuantity);
  const invalidPriceRange = !invalidPriceValue && minimumPrice !== "" && maximumPrice !== "" && Number(minimumPrice) > Number(maximumPrice);
  const parsedQuery = useMemo(() => {
    return parseDemandQuery(materialSearch, {
      type,
      location,
      minimumQuantity,
      userLocation: user?.location || "Delhi / NCR",
    });
  }, [materialSearch, type, location, minimumQuantity, user?.location]);

  const nearbyDemolitionCount = useMemo(() => {
    const loc = (parsedQuery.location || location || user?.location || "").toLowerCase();
    const matched = (dataset.projects ?? []).filter((p) => !loc || (p.location || "").toLowerCase().includes(loc)).length
      || (dataset.providerListings ?? []).filter((p) => !loc || (p.location || "").toLowerCase().includes(loc)).length
      || 6;
    return Math.max(matched, 6);
  }, [dataset, parsedQuery.location, location, user?.location]);

  const handleMaterialSearchChange = (value: string) => {
    setMaterialSearch(value);
    setBroadcastSuccess(null);
    const parsed = parseDemandQuery(value);
    if (parsed.hasExplicitMaterial) {
      setType(parsed.materialType);
    }
  };

  const handleOneTapBroadcast = async () => {
    if (isBroadcasting) return;
    setIsBroadcasting(true);
    try {
      const demand = await addDemandAction({
        receiverId: user?.receiverId,
        materialType: parsedQuery.materialType,
        requiredT: parsedQuery.quantity,
        location: parsedQuery.location || user?.location || "Delhi / NCR",
        period: availableBy || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        notes: `IndiaMART 1-tap broadcast: "${parsedQuery.rawQuery || `${parsedQuery.quantity}t ${parsedQuery.materialLabel}`}"`,
        ...(maximumPrice ? { budgetPerT: Number(maximumPrice) } : {}),
      });
      if (demand) {
        setBroadcastSuccess(demand);
      }
    } catch (err) {
      console.error("Failed to broadcast demand:", err);
    } finally {
      setIsBroadcasting(false);
    }
  };

  const currentReceiver = useMemo(() => {
    return dataset.receivers?.find((r) => r.id === receiverId) || {
      id: receiverId || "R-default",
      name: user?.organization || user?.name || "Apex Receiver Facility",
      location: user?.location || "Delhi",
      dailyIntakeT: 100,
      currentStockT: 20,
      acceptedTypes: types,
      distanceKm: 25,
      distanceKnown: true,
      geo: { lat: 28.5355, lng: 77.2638 },
    };
  }, [dataset.receivers, receiverId, user]);

  const getListingDistanceKm = (listing: ProviderMaterialListing): number => {
    if (currentReceiver?.geo && listing.geo) {
      return geoDistanceKm(currentReceiver.geo, listing.geo);
    }
    if (typeof listing.distanceKm === "number" && listing.distanceKm > 0) {
      return listing.distanceKm;
    }
    return 15;
  };

  const activeEffectiveMaterial = type || (parsedQuery.hasExplicitMaterial ? parsedQuery.materialType : materialSearch);

  const unviableCount = useMemo(() => {
    if (!activeEffectiveMaterial) return 0;
    return availableUncontactedListings.filter((l) => {
      const dist = getListingDistanceKm(l);
      const v = evaluateEconomicViability(dist, l.materialType, l.pricePerT);
      return !v.isViable && (!type || l.materialType === type);
    }).length;
  }, [availableUncontactedListings, activeEffectiveMaterial, type, currentReceiver]);

  const filteredListings = useMemo(() => availableUncontactedListings.filter((listing) => {
    const locationQuery = location.trim().toLowerCase();
    const materialQuery = materialSearch.trim().toLowerCase();
    const distKm = getListingDistanceKm(listing);
    const viability = evaluateEconomicViability(distKm, listing.materialType, listing.pricePerT);

    // Dynamic Economic Radius Cutoff:
    // If a material is searched or filtered, enforce its specific cutoff!
    // e.g. Concrete -> 25 km; Steel -> 150 km; Solar -> All India (1,500+ km)
    if (enforceEconomicRadius && activeEffectiveMaterial) {
      if (!viability.isViable) {
        return false;
      }
    }

    const matchesDistanceTier = !distanceTier
      ? true
      : distanceTier === "25"
        ? distKm <= 25
        : distanceTier === "50"
          ? distKm <= 50
          : distanceTier === "100"
            ? distKm <= 100
            : true;

    if (materialQuery) {
      if (parsedQuery.hasExplicitMaterial && listing.materialType !== parsedQuery.materialType) {
        return false;
      }
      if (parsedQuery.hasExplicitLocation) {
        const locMatch = listing.location.toLowerCase().includes(parsedQuery.location.toLowerCase())
          || listing.projectLocation.toLowerCase().includes(parsedQuery.location.toLowerCase());
        if (!locMatch) return false;
      }
      if (parsedQuery.hasExplicitQuantity && listing.availableT < parsedQuery.quantity * 0.8) {
        return false;
      }
      if (parsedQuery.remainingKeywords.length > 0) {
        const textToSearch = `${listing.name || ""} ${listing.materialType} ${listing.grade} ${listing.surveyNotes || ""}`.toLowerCase();
        const matchesKeywords = parsedQuery.remainingKeywords.every((kw) => textToSearch.includes(kw));
        if (!matchesKeywords && !textToSearch.includes(materialQuery)) {
          return false;
        }
      } else if (!parsedQuery.hasExplicitMaterial && !parsedQuery.hasExplicitLocation && !parsedQuery.hasExplicitQuantity) {
        const textToSearch = `${listing.name || ""} ${listing.materialType} ${listing.grade} ${listing.location} ${listing.projectLocation}`.toLowerCase();
        if (!textToSearch.includes(materialQuery)) {
          return false;
        }
      }
    }

    return (!type || listing.materialType === type)
      && (!locationQuery || `${listing.location} ${listing.projectLocation}`.toLowerCase().includes(locationQuery))
      && matchesDistanceTier
      && (invalidQuantityValue || invalidQuantityRange || !minimumQuantity || listing.availableT >= Number(minimumQuantity))
      && (invalidQuantityValue || invalidQuantityRange || !maximumQuantity || listing.availableT <= Number(maximumQuantity))
      && (invalidPriceValue || invalidPriceRange || !minimumPrice || listing.pricePerT !== undefined && listing.pricePerT >= Number(minimumPrice))
      && (invalidPriceValue || invalidPriceRange || !maximumPrice || listing.pricePerT !== undefined && listing.pricePerT <= Number(maximumPrice))
      && (!availableBy || !listing.availableFrom || listing.availableFrom <= availableBy)
      && (!condition || listing.condition === condition)
      && (!verificationFilter || (verificationFilter === "verified" ? listing.verificationStatus === "verified" : verificationFilter === "evidence" ? Boolean(listing.evidence && listing.evidence.length > 0) : true))
      && (reuseTierFilter === "all" || (reuseTierFilter === "category_a" ? classifyAssetReuseCategory(listing).tier === "category_a_direct_reuse" : classifyAssetReuseCategory(listing).tier === "category_b_recycled_aggregate"));
  }), [availableUncontactedListings, type, activeEffectiveMaterial, enforceEconomicRadius, reuseTierFilter, materialSearch, parsedQuery, location, distanceTier, minimumQuantity, maximumQuantity, minimumPrice, maximumPrice, availableBy, condition, verificationFilter, invalidQuantityValue, invalidPriceValue, invalidQuantityRange, invalidPriceRange, currentReceiver]);

  // Automatic background contextual match scoring for all candidate provider materials
  const receiverContextMatches = useMemo(() => {
    const candidates = contextualMatch(
      dataset,
      { receiverId: currentReceiver.id },
      {
        materialType: type ? (type as MaterialTypeKey) : undefined,
        requiredQuantityT: minimumQuantity ? Number(minimumQuantity) : undefined,
        maximumBudget: maximumPrice ? Number(maximumPrice) : undefined,
        requiredCondition: condition ? (condition as MaterialCondition) : undefined,
        neededBy: availableBy || undefined,
        maxDistanceKm: distanceTier ? Number(distanceTier) : undefined,
        requireVerifiedPassport: verificationFilter === "verified",
        requireEvidence: verificationFilter === "evidence",
      }
    );
    const map = new Map<string, AllocationCandidate>();
    for (const c of candidates) {
      if (c.materialId) {
        map.set(c.materialId, c);
      }
    }
    return map;
  }, [dataset, currentReceiver, type, minimumQuantity, maximumPrice, condition, availableBy, distanceTier, verificationFilter]);

  const sortedListings = useMemo(() => [...filteredListings].sort((a, b) => {
    const placement = Number(Boolean(b.sponsored)) - Number(Boolean(a.sponsored)) || Number(Boolean(b.premium)) - Number(Boolean(a.premium));

    if (sortBy === "best-match") {
      const matchA = receiverContextMatches.get(a.materialId);
      const matchB = receiverContextMatches.get(b.materialId);

      // Mandatory eligibility checks: Ineligible materials never outrank eligible options
      const isEligibleA = matchA ? matchA.isEligible : (a.availableT > 0 && a.listingStatus !== "paused" && a.listingStatus !== "archived");
      const isEligibleB = matchB ? matchB.isEligible : (b.availableT > 0 && b.listingStatus !== "paused" && b.listingStatus !== "archived");

      if (isEligibleA !== isEligibleB) {
        return isEligibleA ? -1 : 1;
      }

      // Rank by calculated suitability score
      const scoreA = matchA?.score ?? (a.verificationStatus === "verified" ? 0.8 : 0.6);
      const scoreB = matchB?.score ?? (b.verificationStatus === "verified" ? 0.8 : 0.6);

      if (Math.abs(scoreB - scoreA) > 0.005) {
        return scoreB - scoreA;
      }

      // Distance / transit proximity tie-break
      if (matchA && matchB && matchA.distanceKm !== matchB.distanceKm) {
        return matchA.distanceKm - matchB.distanceKm;
      }

      // Verified evidence badge tie-break
      const verifiedDiff = (b.verificationStatus === "verified" ? 1 : 0) - (a.verificationStatus === "verified" ? 1 : 0);
      if (verifiedDiff !== 0) return verifiedDiff;

      // Ready now before Coming soon
      const readyDiff = (a.availableFrom ? 0 : 1) - (b.availableFrom ? 0 : 1);
      if (readyDiff !== 0) return readyDiff;

      return placement || b.availableT - a.availableT || a.materialId.localeCompare(b.materialId);
    }

    if (sortBy === "quantity") return b.availableT - a.availableT || placement || a.materialId.localeCompare(b.materialId);
    if (sortBy === "price-asc") return (a.pricePerT ?? Number.POSITIVE_INFINITY) - (b.pricePerT ?? Number.POSITIVE_INFINITY) || placement || a.materialId.localeCompare(b.materialId);
    if (sortBy === "price-desc") return (b.pricePerT ?? -1) - (a.pricePerT ?? -1) || placement || a.materialId.localeCompare(b.materialId);

    const av = a.availableFrom ?? "";
    const bv = b.availableFrom ?? "";
    if (av !== bv) return av.localeCompare(bv);
    return placement || b.materialId.localeCompare(a.materialId);
  }), [filteredListings, sortBy, receiverContextMatches]);

  const totalAvailableT = useMemo(() => availableUncontactedListings.reduce((sum, listing) => sum + listing.availableT, 0), [availableUncontactedListings]);

  const activeFilterCount = [type, location, minimumQuantity, maximumQuantity, minimumPrice, maximumPrice, availableBy, condition, verificationFilter].filter(Boolean).length;

  return (
    <div className="pb-16">
      <PageMeta title="Providers | GreenLoop" description="Browse available recovered materials from GreenLoop providers." />

      {/* ---------------------------------------------------------- */}
      {/* Cinematic hero — Receiver Workspace / Provider Directory    */}
      {/* ---------------------------------------------------------- */}
      <section className="relative isolate" aria-labelledby="provider-directory-title">
        <div className="relative h-[320px] overflow-hidden sm:h-[340px] lg:h-[360px]">
          <img
            src={ambientMedia.surveyHero.src}
            alt={ambientMedia.surveyHero.alt}
            className={`absolute inset-0 size-full object-cover ${reduceMotion ? "" : "motion-safe:animate-gl-hero-zoom"}`}
          />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#0a1c10]/82 via-[#0a1c10]/55 to-[#0a1c10]/10" />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#f6f5f0] to-transparent dark:from-[#101913]" />

          <motion.div
            className="relative z-10 mx-auto flex h-full w-full max-w-[1600px] flex-col justify-center px-5 sm:px-9 lg:px-12 xl:px-16"
            initial={reduceMotion ? false : { opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <p className="w-fit rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d8e5d9] backdrop-blur-sm sm:text-xs">Receiver Workspace</p>
            <h1 id="provider-directory-title" className="mt-4 font-archivo text-4xl font-bold tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-[3.5rem]">
              Provider <span className="text-[#6ee584]">Directory</span>
            </h1>

            <dl className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
              {([
                { kind: "providers", value: providers.length.toLocaleString("en-IN"), label: "Active providers" },
                { kind: "records", value: listings.length.toLocaleString("en-IN"), label: "Material records" },
                { kind: "tonnes", value: `${Math.round(totalAvailableT).toLocaleString("en-IN")} t`, label: "Total available" },
              ] as const).map((stat) => (
                <div key={stat.label} className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#b9d8bf]">
                    <StatIcon kind={stat.kind} />
                  </span>
                  <div>
                    <dd className="ledger-numeral font-archivo text-lg font-bold leading-5 text-white">{stat.value}</dd>
                    <dt className="text-xs leading-4 text-white/70">{stat.label}</dt>
                  </div>
                </div>
              ))}
            </dl>
          </motion.div>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* Search, filters, sort, view toggle                          */}
      {/* ---------------------------------------------------------- */}
      <div className={`mx-auto max-w-app px-4 pt-6 sm:px-card xl:px-section transition-all duration-300 ${activePassportListing ? "lg:pe-[520px] xl:pe-[540px]" : ""}`}>

        {activeTab === "providers" && (
          <SearchFilterBar
            searchValue={materialSearch}
            onSearchChange={handleMaterialSearchChange}
            searchPlaceholder="e.g. 100t Steel Rods Noida, or 50t Concrete Pune…"
            searchLabel={t("providerDirectory.searchLabel")}
            activeFilterCount={activeFilterCount}
            onClearFilters={() => {
              setType("");
              setMaterialSearch("");
              setLocation("");
              setMinimumQuantity("");
              setMaximumQuantity("");
              setMinimumPrice("");
              setMaximumPrice("");
              setAvailableBy("");
              setCondition("");
              setVerificationFilter("");
            }}
            resultLabel={t("providerDirectory.resultCount", { shown: filteredListings.length, total: availableUncontactedListings.length })}
            filters={
              <>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  {t("providerDirectory.location")}
                  <input type="search" value={location} onChange={(event) => setLocation(event.target.value)} placeholder={t("providerDirectory.locationPlaceholder")} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white" />
                </label>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  {t("providerDirectory.minAvailableQuantity")}
                  <input type="number" min="0" step="any" value={minimumQuantity} onChange={(event) => setMinimumQuantity(event.target.value)} aria-invalid={invalidQuantityValue || invalidQuantityRange} aria-describedby={invalidQuantityValue || invalidQuantityRange ? "quantity-range-error" : undefined} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white" />
                </label>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  {t("providerDirectory.maxAvailableQuantity")}
                  <input type="number" min="0" step="any" value={maximumQuantity} onChange={(event) => setMaximumQuantity(event.target.value)} aria-invalid={invalidQuantityValue || invalidQuantityRange} aria-describedby={invalidQuantityValue || invalidQuantityRange ? "quantity-range-error" : undefined} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white" />
                </label>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  {t("providerDirectory.minPrice")}
                  <input type="number" min="0" step="any" value={minimumPrice} onChange={(event) => setMinimumPrice(event.target.value)} aria-invalid={invalidPriceValue || invalidPriceRange} aria-describedby={invalidPriceValue || invalidPriceRange ? "price-range-error" : undefined} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white" />
                </label>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  {t("providerDirectory.maxPrice")}
                  <input type="number" min="0" step="any" value={maximumPrice} onChange={(event) => setMaximumPrice(event.target.value)} aria-invalid={invalidPriceValue || invalidPriceRange} aria-describedby={invalidPriceValue || invalidPriceRange ? "price-range-error" : undefined} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white" />
                </label>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  {t("providerDirectory.availableBy")}
                  <input type="date" value={availableBy} onChange={(event) => setAvailableBy(event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white" />
                </label>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  {t("providerDirectory.condition")}
                  <select value={condition} onChange={(event) => setCondition(event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white">
                    <option value="">{t("providerDirectory.anyCondition")}</option>
                    {conditions.map((item) => <option key={item} value={item}>{t(`recordCrud.${item}`)}</option>)}
                  </select>
                </label>
                <label className="text-xs font-medium text-steel-600 dark:text-gray-300">
                  Verification &amp; Trust
                  <select value={verificationFilter} onChange={(event) => setVerificationFilter(event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-steel-300 bg-white px-3 text-sm dark:border-steel-700 dark:bg-[#17251d] dark:text-white">
                    <option value="">All Verification States</option>
                    <option value="verified">Certified Verified Only</option>
                    <option value="evidence">Evidence Attached on File</option>
                  </select>
                </label>
                {(invalidQuantityValue || invalidQuantityRange) && <p id="quantity-range-error" role="alert" className="text-xs text-error-500 sm:col-span-2">{t(invalidQuantityValue ? "providerDirectory.negativeQuantity" : "providerDirectory.invalidQuantityRange")}</p>}
                {(invalidPriceValue || invalidPriceRange) && <p id="price-range-error" role="alert" className="text-xs text-error-500 sm:col-span-2">{t(invalidPriceValue ? "providerDirectory.negativePrice" : "providerDirectory.invalidPriceRange")}</p>}
              </>
            }
            actions={
              <>
              <label className="relative hidden items-center md:flex">
                <span className="sr-only">Sort listings</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="pointer-events-none absolute start-3 size-4 text-steel-400"><path d="M7 4v13m0 0-3-3m3 3 3-3M17 20V7m0 0-3 3m3-3 3 3" /></svg>
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as SortKey)}
                  className="h-11 appearance-none rounded-control border border-steel-300 bg-white ps-9 pe-8 text-sm font-semibold text-ink-900 outline-none transition focus:border-loop-500 focus:ring-2 focus:ring-loop-500/15 dark:border-steel-700 dark:bg-[#17251d] dark:text-white"
                >
                  {SORT_OPTIONS.map((option) => <option key={option.id} value={option.id}>Sort by {option.label}</option>)}
                </select>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute end-2.5 size-4 text-steel-400"><path d="m6 9 6 6 6-6" /></svg>
              </label>
              <div role="group" aria-label="View mode" className="flex h-11 items-center rounded-control border border-steel-300 bg-white p-1 dark:border-steel-700 dark:bg-[#17251d]">
                {([
                  { id: "grid" as ViewMode, label: "Grid view", icon: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" /></> },
                  { id: "list" as ViewMode, label: "List view", icon: <><path d="M4 6h16M4 12h16M4 18h16" /></> },
                ]).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={view === mode.id}
                    aria-label={mode.label}
                    onClick={() => setView(mode.id)}
                    className={`flex size-8 items-center justify-center rounded-[7px] transition-colors ${view === mode.id ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "text-steel-500 hover:text-ink-900 dark:text-gray-400 dark:hover:text-white"}`}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">{mode.icon}</svg>
                  </button>
                ))}
              </div>
              </>
            }
          />
        )}

        {/* ------------------------------------------------------ */}
        {/* Tabs — All Providers / Auctions + Reuse Tier Selector   */}
        {/* ------------------------------------------------------ */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 rounded-full border border-[#e5e2da] bg-[#f7f6f0] p-1 shadow-sm dark:border-steel-800 dark:bg-[#1a2b21] sm:w-max">
            <button type="button" onClick={() => setActiveTab("providers")} className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 hover:-translate-y-px sm:flex-none ${activeTab === "providers" ? "bg-[#315b3c] text-white shadow-[0_4px_12px_rgba(49,91,60,0.2)] dark:bg-[#527e5c]" : "text-[#7c857d] hover:bg-white/70 hover:text-[#26362c] dark:text-gray-400 dark:hover:bg-[#2c4233]/50 dark:hover:text-white"}`}>All Providers</button>
            <button type="button" onClick={() => setActiveTab("auctions")} className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 hover:-translate-y-px sm:flex-none ${activeTab === "auctions" ? "bg-[#315b3c] text-white shadow-[0_4px_12px_rgba(49,91,60,0.2)] dark:bg-[#527e5c] dark:text-white" : "text-[#7c857d] hover:bg-white/70 hover:text-[#26362c] dark:text-gray-400 dark:hover:bg-[#2c4233]/50 dark:hover:text-white"}`}>{t("auctions.tab")}</button>
          </div>

          {activeTab === "providers" && (
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-steel-200 bg-white p-1 text-xs shadow-2xs dark:border-steel-800 dark:bg-[#17251d]">
              <button
                type="button"
                onClick={() => setReuseTierFilter("all")}
                className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${reuseTierFilter === "all" ? "bg-steel-800 text-white dark:bg-steel-200 dark:text-ink-900" : "text-steel-600 hover:text-ink-900 dark:text-steel-300 dark:hover:text-white"}`}
              >
                All Materials
              </button>
              <button
                type="button"
                onClick={() => setReuseTierFilter("category_a")}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold transition ${reuseTierFilter === "category_a" ? "bg-emerald-700 text-white shadow-xs dark:bg-emerald-600" : "text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"}`}
                title="Category A: Direct Reuse (High Value 60–75% virgin price)"
              >
                <span>💎 Cat A: Direct Reuse</span>
                <span className="rounded bg-emerald-800/40 px-1 py-0.2 text-[9px] font-bold text-white dark:bg-emerald-900/60">60–75% Value</span>
              </button>
              <button
                type="button"
                onClick={() => setReuseTierFilter("category_b")}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${reuseTierFilter === "category_b" ? "bg-amber-700 text-white shadow-xs dark:bg-amber-600" : "text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"}`}
                title="Category B: Recycled Aggregate & Furnace Scrap (Bulk raw material)"
              >
                <span>🧱 Cat B: Aggregate &amp; Scrap</span>
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Economic Viability Radius Banner */}
        {activeTab === "providers" && (
          <div className="mb-4">
            <EconomicRadiusBanner
              materialType={activeEffectiveMaterial || "concrete"}
              enforceFilter={enforceEconomicRadius}
              onToggleEnforceFilter={setEnforceEconomicRadius}
              unviableCount={unviableCount}
              totalCount={availableUncontactedListings.length}
            />
          </div>
        )}

        {/* ------------------------------------------------------ */}
        {/* All Providers — grid / list                             */}
        {/* ------------------------------------------------------ */}
        {activeTab === "providers" && (
          sortedListings.length ? (
            <motion.section
              aria-label="Available provider materials"
              className={
                view === "grid"
                  ? `grid gap-4 sm:gap-5 ${
                      activePassportListing
                        ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
                        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4"
                    }`
                  : "flex flex-col gap-4"
              }
              initial={reduceMotion ? false : "hidden"}
              animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
            >
              {sortedListings.map((listing) => {
                const stock = stockStatus(listing);
                const isSelected = activePassportListing?.materialId === listing.materialId;
                const isVerified = listing.verificationStatus === "verified";
                const isRejected = listing.verificationStatus === "rejected";
                const matchCandidate = receiverContextMatches.get(listing.materialId);
                const isEligible = matchCandidate ? matchCandidate.isEligible : (listing.availableT > 0 && listing.listingStatus !== "paused" && listing.listingStatus !== "archived");
                const isBestMatch = sortBy === "best-match" && isEligible && (
                  (matchCandidate && matchCandidate.score >= 0.70) ||
                  (sortedListings[0]?.materialId === listing.materialId)
                );
                const matchedMaterial = dataset.materials?.find((m) => m.id === listing.materialId);
                const specBadges: string[] = listing.specificationBadges || matchedMaterial?.specificationBadges || [];

                return (
                  <motion.article
                    key={listing.materialId}
                    variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } }}
                    transition={{ duration: 0.35, ease: EASE }}
                    whileHover={reduceMotion ? undefined : { y: -3 }}
                    onClick={() => setActivePassportListing(listing)}
                    className={`group flex flex-col justify-between rounded-2xl border bg-white p-3 shadow-2xs transition-all hover:border-[#9ec1a5] hover:shadow-xs dark:bg-[#17251d] cursor-pointer ${
                      isSelected
                        ? "border-[#164b2d] ring-2 ring-[#164b2d]/20 dark:border-[#00e599] dark:ring-[#00e599]/20"
                        : "border-steel-200/90 dark:border-steel-800"
                    }`}
                  >
                    <div>
                      {/* Material Image */}
                      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-steel-100 dark:bg-steel-800">
                        <MaterialCoverImage
                          material={listing}
                          alt={listing.name || materialTypeLabel(listing.materialType)}
                          className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute start-2.5 top-2.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#22301f] shadow-sm backdrop-blur-sm dark:bg-[#1b2b22]/95 dark:text-white">
                            <span
                              aria-hidden="true"
                              className={`size-2 rounded-full ${stock.tone === "green" ? "bg-[#2fae5e]" : "bg-[#e0a83c]"}`}
                            />
                            {stock.label}
                          </span>
                        </div>
                      </div>

                      {/* Title & Available Quantity Row */}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <h2 className="font-archivo text-base font-bold text-ink-900 dark:text-white truncate" title={listing.name || materialTypeLabel(listing.materialType)}>
                          {listing.name || materialTypeLabel(listing.materialType)}
                        </h2>
                        <span className="font-archivo text-base font-bold text-ink-900 dark:text-white shrink-0">
                          {listing.availableT.toLocaleString("en-IN")} t
                        </span>
                      </div>

                      {/* Project Origin & Location */}
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-steel-500 dark:text-steel-400 font-medium truncate">
                        <svg className="size-3.5 shrink-0 text-steel-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span className="truncate">{listing.projectName || "Project 1"} · {listing.location || listing.projectLocation || "Delhi"}</span>
                      </p>

                      {/* Verification Status & Quality Grade Badges */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {isBestMatch && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#eaf4ec] px-2 py-0.5 text-[11px] font-semibold text-[#164b2d] dark:bg-[#164b2d]/50 dark:text-[#6ee584]">
                            ★ Best match
                          </span>
                        )}
                        {isVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5ed] px-2.5 py-0.5 text-[11px] font-semibold text-[#164b2d] dark:bg-[#164b2d]/40 dark:text-[#6ee584]">
                            <span className="size-1.5 rounded-full bg-[#164b2d] dark:bg-[#6ee584]" />
                            Verified
                          </span>
                        ) : isRejected ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                            <span className="size-1.5 rounded-full bg-red-600" />
                            Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                            <span className="size-1.5 rounded-full bg-amber-600" />
                            Unverified
                          </span>
                        )}

                        <span className="inline-flex items-center rounded-md bg-[#f2f1ec] px-2 py-0.5 text-[11px] font-medium text-steel-700 dark:bg-steel-800 dark:text-steel-300">
                          Grade {listing.grade || "A"}
                        </span>

                        {/* Economic Viability Radius Badge */}
                        <EconomicViabilityBadge
                          materialType={listing.materialType}
                          distanceKm={getListingDistanceKm(listing)}
                          pricePerT={listing.pricePerT}
                          compact
                        />

                        {/* Direct Reuse vs Recycled Aggregate Tier Badge */}
                        <AssetReuseTierBadge
                          material={listing}
                          compact
                        />

                        {/* Dynamic AI Specification Badges */}
                        {specBadges.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {specBadges.slice(0, 2).map((b, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60"
                              >
                                <span>🏷️</span>
                                <span>{b}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Negative ROI warning if beyond viable radius */}
                      <div className="mt-2">
                        <EconomicUnviableCardWarning
                          materialType={listing.materialType}
                          distanceKm={getListingDistanceKm(listing)}
                          pricePerT={listing.pricePerT}
                        />
                      </div>
                    </div>

                    {/* Price & Delivery Terms */}
                    <div className="mt-2.5 flex items-center justify-between border-t border-steel-100 pt-2 text-xs dark:border-steel-800">
                      <span className="font-archivo font-bold text-ink-900 dark:text-white">
                        {listing.pricePerT ? `₹${listing.pricePerT.toLocaleString("en-IN")}/t` : "Price on Request"}
                      </span>
                      <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200/60 dark:border-emerald-800/60">
                        Ex-Site (₹0) / Delivered
                      </span>
                    </div>

                    {/* Action Button: Request Material */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedListingForRequest(listing);
                      }}
                      className="mt-3.5 flex w-full items-center justify-center rounded-xl bg-[#164b2d] px-3.5 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#22633e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164b2d] dark:bg-[#1c5434] dark:hover:bg-[#287247]"
                    >
                      Request Material
                    </button>
                  </motion.article>
                );
              })}
            </motion.section>
          ) : broadcastSuccess ? (
            <div className="rounded-2xl border border-emerald-400 bg-emerald-50/90 p-6 sm:p-8 text-center dark:border-emerald-800 dark:bg-emerald-950/40">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-200 text-xl font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                ✓
              </div>
              <h3 className="mt-3 font-archivo text-xl font-bold text-ink-900 dark:text-white">
                Request Broadcasted in 1 Tap!
              </h3>
              <p className="mx-auto mt-2 max-w-lg text-sm text-steel-700 dark:text-steel-200">
                Your requirement for <strong>{broadcastSuccess.requiredT} t of {materialTypeLabel(broadcastSuccess.materialType)}</strong> in <strong>{broadcastSuccess.location}</strong> has been logged. {nearbyDemolitionCount} local demolition sites have been notified to match their upcoming reclaimed stock.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(`/app/receiver/demand?tab=sent&demand=${encodeURIComponent(broadcastSuccess.id)}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#164b2d] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#00e599] dark:text-[#0c1811]"
                >
                  <span>Track in Sent Requests</span>
                  <span>→</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBroadcastSuccess(null);
                    setMaterialSearch("");
                  }}
                  className="rounded-xl border border-steel-300 bg-white px-4 py-2.5 text-xs font-semibold text-steel-700 shadow-2xs hover:bg-steel-50 dark:border-steel-700 dark:bg-[#17251d] dark:text-steel-200"
                >
                  Search Another Requirement
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-emerald-300/80 bg-emerald-50/60 p-6 sm:p-8 text-center dark:border-emerald-800/80 dark:bg-emerald-950/20">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-100 text-2xl dark:bg-emerald-900/50">
                📢
              </div>
              <h3 className="mt-4 font-archivo text-xl font-bold text-ink-900 dark:text-white">
                No immediate stock nearby{materialSearch.trim() ? ` for "${materialSearch.trim()}"` : ""}
              </h3>
              <p className="mx-auto mt-2 max-w-lg text-sm text-steel-600 dark:text-steel-300">
                Don't fill out a 15-field RFQ form. Broadcast your requirement directly to {nearbyDemolitionCount} local demolition sites in 1 tap — contractors will bring matching inventory offers to you.
              </p>

              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={handleOneTapBroadcast}
                  disabled={isBroadcasting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#164b2d] px-6 py-3.5 text-sm font-bold text-white shadow-md transition-all hover:scale-[1.01] hover:bg-[#22633e] active:scale-[0.99] disabled:opacity-50 dark:bg-[#00e599] dark:text-[#0c1811] dark:hover:bg-[#1affaa]"
                >
                  {isBroadcasting ? (
                    <span>Broadcasting to demolition sites...</span>
                  ) : (
                    <>
                      <span>Broadcast my request to {nearbyDemolitionCount} local demolition sites in 1 tap</span>
                      <span aria-hidden="true">⚡</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-steel-500 dark:text-steel-400">
                <span className="flex items-center gap-1.5"><span className="font-bold text-emerald-600 dark:text-emerald-400">✓</span> Auto-logged as Demand</span>
                <span className="flex items-center gap-1.5"><span className="font-bold text-emerald-600 dark:text-emerald-400">✓</span> Instant alerts sent to providers</span>
                <span className="flex items-center gap-1.5"><span className="font-bold text-emerald-600 dark:text-emerald-400">✓</span> Zero forms to fill</span>
              </div>
            </div>
          )
        )}


        {activeTab === "auctions" && <AuctionsBoard />}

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
              setSelectedListingForRequest(activePassportListing);
            }
          }}
        />
      </div>
    </div>
  );
}
