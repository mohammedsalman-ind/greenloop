import PageMeta from "@/components/common/PageMeta";
import AddressLocation from "@/components/greenloop/AddressLocation";
import { materialMedia } from "@/components/greenloop/AppExploration.helpers";
import { LocationMap } from "@/components/greenloop/LocationMap";
import { VideoPanel } from "@/components/greenloop/kit";
import MatchDetailsPanel from "@/components/greenloop/MatchDetailsPanel";
import RecordActions from "@/components/greenloop/RecordActions";
import StatusBadge from "@/components/greenloop/StatusBadge";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import { ambientVideo, materialMediaFor } from "@/config/appMedia";
import { useAuth } from "@/context/AuthContext.helpers";
import { contextualMatch } from "@shared/domain/capacity";
import type {
  Booking,
  DemandRecord,
  GeoPoint,
  GreenLoopDataset,
  MaterialOffer,
  MaterialTypeKey,
  NegotiationConversation,
} from "@shared/domain/types";
import { CalenderIcon, FileIcon, MapIcon } from "@/icons";
import { EconomicViabilityBadge } from "@/components/greenloop/EconomicViabilityBadge";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import { cn, formatDate, formatINR, formatINRPerT, materialTypeLabel, parseDemandQuery } from "@/utils";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams, Link } from "react-router";
import DemandCapacity from "./DemandCapacity";

const TYPE_LABEL: Record<string, string> = {
  concrete: "Concrete",
  brick: "Brick",
  steel: "Steel",
  timber: "Timber",
  plasterboard: "Plasterboard",
  glass: "Glass",
};

const CUSTOM_TYPE = "__custom__";
const normalizeCustomType = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const requestInputClass = "mt-1.5 block h-10 w-full min-w-0 rounded-lg border border-steel-200 bg-white px-3 font-inter text-sm text-ink-900 shadow-sm outline-none transition focus:border-loop-500 focus:ring-2 focus:ring-loop-500/15 dark:border-steel-700 dark:bg-ink-900 dark:text-white";

export type RequestStageKey =
  | "in_negotiation"
  | "offer_received"
  | "waiting_provider"
  | "order_confirmed"
  | "matching_network"
  | "draft"
  | "cancelled";

export interface RequestStageInfo {
  key: RequestStageKey;
  label: string;
  badgeTone: "amber" | "green" | "emerald" | "blue" | "steel" | "red";
  description: string;
  activeOffer?: MaterialOffer;
  booking?: Booking;
  conversation?: NegotiationConversation;
}

export function computeRequestSentStage(
  demand: DemandRecord,
  dataset: GreenLoopDataset
): RequestStageInfo {
  if (demand.status === "DRAFT") {
    return {
      key: "draft",
      label: "Draft",
      badgeTone: "steel",
      description: "Draft requisition saved to workspace. Not yet submitted to providers.",
    };
  }

  if (demand.status === "CANCELLED") {
    return {
      key: "cancelled",
      label: "Cancelled",
      badgeTone: "red",
      description: "This request was cancelled.",
    };
  }

  // 1. Check for confirmed booking / order
  const booking = dataset.bookings?.find(
    (b) =>
      (b.demandId === demand.id || (demand.targetMaterialId && b.materialId === demand.targetMaterialId)) &&
      b.status !== "cancelled"
  );
  if (booking) {
    return {
      key: "order_confirmed",
      label: booking.status === "confirmed" ? "Order Confirmed" : "Order Scheduled",
      badgeTone: "emerald",
      description: `Confirmed order #${booking.id.slice(0, 6)} · ${booking.tonnesT} t scheduled for delivery`,
      booking,
    };
  }

  // 2. Check for linked offers
  const linkedOffers =
    dataset.offers?.filter(
      (o) =>
        (o.demandId === demand.id || (demand.targetMaterialId && o.passportId === demand.targetMaterialId)) &&
        o.status !== "declined" &&
        o.status !== "withdrawn"
    ) ?? [];

  // Accepted offer awaiting booking
  const acceptedOffer = linkedOffers.find((o) => o.status === "accepted");
  if (acceptedOffer) {
    return {
      key: "order_confirmed",
      label: "Offer Accepted",
      badgeTone: "emerald",
      description: `Agreed terms: ${acceptedOffer.offeredQuantityT} t @ ${acceptedOffer.pricePerT ? `₹${acceptedOffer.pricePerT}/t` : "agreed price"}. Ready for delivery slot.`,
      activeOffer: acceptedOffer,
    };
  }

  // Check for active negotiation
  for (const offer of linkedOffers) {
    const conv = dataset.negotiations?.find((c) => c.offerId === offer.id);
    const hasMessages = Boolean(conv && conv.messages && conv.messages.length > 0);
    const hasCounters = Boolean(offer.counters && offer.counters.length > 0);
    const hasProposals = Boolean(conv && conv.proposals && conv.proposals.length > 0);
    const isNegotiating = conv?.status === "negotiating" || hasMessages || hasCounters || hasProposals;

    if (isNegotiating) {
      const lastCounter = offer.counters?.at(-1);
      const priceText = lastCounter ? `₹${lastCounter.pricePerT}/t` : offer.pricePerT ? `₹${offer.pricePerT}/t` : "";
      return {
        key: "in_negotiation",
        label: "In Negotiation",
        badgeTone: "amber",
        description: `Active discussion with provider${priceText ? ` · Current proposal: ${priceText}` : ""}${conv?.messages?.length ? ` (${conv.messages.length} messages)` : ""}`,
        activeOffer: offer,
        conversation: conv,
      };
    }
  }

  // If offers exist but no counter yet (new incoming offer)
  const pendingOffer = linkedOffers.find((o) => o.status === "pending");
  if (pendingOffer) {
    return {
      key: "offer_received",
      label: "Offer Received",
      badgeTone: "green",
      description: `Provider submitted an offer: ${pendingOffer.offeredQuantityT} t @ ${pendingOffer.pricePerT ? `₹${pendingOffer.pricePerT}/t` : "negotiable"}`,
      activeOffer: pendingOffer,
    };
  }

  // 3. No offers yet
  if (demand.targetMaterialId || demand.targetProviderId) {
    const providerName =
      demand.targetProviderName ??
      dataset.providerListings?.find(
        (l) => l.materialId === demand.targetMaterialId || l.providerId === demand.targetProviderId
      )?.organization ??
      "Provider";
    return {
      key: "waiting_provider",
      label: "Waiting for Provider",
      badgeTone: "blue",
      description: `Direct request sent to ${providerName}. Awaiting provider's offer.`,
    };
  }

  return {
    key: "matching_network",
    label: "Matching in Network",
    badgeTone: "steel",
    description: "Published to network. Matching with active provider recovery projects.",
  };
}

export function computeOfferReceivedStage(
  offer: MaterialOffer,
  dataset: GreenLoopDataset
): RequestStageInfo {
  if (offer.status === "declined" || offer.status === "withdrawn") {
    return {
      key: "cancelled",
      label: offer.status === "declined" ? "Declined" : "Withdrawn",
      badgeTone: "red",
      description: "This offer has been closed.",
      activeOffer: offer,
    };
  }

  // 1. Check for booking / order
  const booking = dataset.bookings?.find((b) => b.offerId === offer.id && b.status !== "cancelled");
  if (booking) {
    return {
      key: "order_confirmed",
      label: booking.status === "confirmed" ? "Order Confirmed" : "Order Scheduled",
      badgeTone: "emerald",
      description: `Confirmed order #${booking.id.slice(0, 6)} · ${booking.tonnesT} t`,
      booking,
      activeOffer: offer,
    };
  }

  if (offer.status === "accepted") {
    return {
      key: "order_confirmed",
      label: "Offer Accepted",
      badgeTone: "emerald",
      description: `Agreed terms: ${offer.offeredQuantityT} t @ ${offer.pricePerT ? `₹${offer.pricePerT}/t` : "agreed price"}. Ready to schedule delivery slot.`,
      activeOffer: offer,
    };
  }

  // Check for active negotiation
  const conv = dataset.negotiations?.find((c) => c.offerId === offer.id);
  const hasMessages = Boolean(conv && conv.messages && conv.messages.length > 0);
  const hasCounters = Boolean(offer.counters && offer.counters.length > 0);
  const hasProposals = Boolean(conv && conv.proposals && conv.proposals.length > 0);
  const isNegotiating = conv?.status === "negotiating" || hasMessages || hasCounters || hasProposals;

  if (isNegotiating) {
    const lastCounter = offer.counters?.at(-1);
    const priceText = lastCounter ? `₹${lastCounter.pricePerT}/t` : offer.pricePerT ? `₹${offer.pricePerT}/t` : "";
    return {
      key: "in_negotiation",
      label: "In Negotiation",
      badgeTone: "amber",
      description: `Active negotiation${priceText ? ` · Current proposal: ${priceText}` : ""}${conv?.messages?.length ? ` (${conv.messages.length} messages)` : ""}`,
      activeOffer: offer,
      conversation: conv,
    };
  }

  return {
    key: "offer_received",
    label: "Offer Received",
    badgeTone: "green",
    description: `Provider proposed ${offer.offeredQuantityT} t @ ${offer.pricePerT ? `₹${offer.pricePerT}/t` : "negotiable"}. Review and negotiate terms.`,
    activeOffer: offer,
  };
}

export default function Demand() {
  const { t } = useTranslation();
  const {
    dataset,
    addDemandAction,
    saveDemandDraftAction,
    deleteDemandDraftAction,
    updateDemandAction,
    acceptOfferAction,
    declineOfferAction,
    cancelDemandAction,
    addCapacityAction,
    updateCapacityAction,
  } = useGreenLoopStore();
  const { user } = useAuth();
  const receiverId = user?.receiverId ?? "";
  const [searchParams, setSearchParams] = useSearchParams();
  const initialType = searchParams.get("materialType");
  const targetMaterialId = searchParams.get("targetMaterialId") ?? undefined;
  const [isAdding, setIsAdding] = useState(Boolean(searchParams.get("materialType")));
  const [smartQuery, setSmartQuery] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleSmartQueryChange = (text: string) => {
    setSmartQuery(text);
    const parsed = parseDemandQuery(text, { userLocation: location || user?.location || "Delhi / NCR" });
    if (parsed.hasExplicitMaterial) setType(parsed.materialType);
    if (parsed.hasExplicitQuantity) setRequiredT(String(parsed.quantity));
    if (parsed.hasExplicitLocation) setLocation(parsed.location);
  };
  const query = searchParams.toString();
  const [expandedOverride, setExpandedOverride] = useState<{ query: string; id: string | null } | null>(null);
  const expandedId = expandedOverride?.query === query ? expandedOverride.id : searchParams.get("demand");

  const defaultNeededDate = () => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  };
  const [type, setType] = useState<MaterialTypeKey>(initialType && ["concrete", "brick", "steel", "timber", "plasterboard", "glass"].includes(initialType) ? initialType as MaterialTypeKey : "concrete");
  const [requiredT, setRequiredT] = useState(searchParams.get("quantityT") ?? "50");
  const [period, setPeriod] = useState(searchParams.get("neededBy") || defaultNeededDate());
  const [budgetPerT, setBudgetPerT] = useState(searchParams.get("budgetPerT") ?? "");
  const [error, setError] = useState("");
  const [location, setLocation] = useState(user?.location || user?.organization || "Main Receiving Facility");
  const [geo, setGeo] = useState<GeoPoint | undefined>();
  const [notes, setNotes] = useState("");
  const [sentMessage, setSentMessage] = useState("");
  const [customName, setCustomName] = useState("");
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);

  // Active top tab: "sent" or "received"
  const rawTab = searchParams.get("tab");
  const initialTab: "sent" | "received" =
    rawTab === "received" || rawTab === "offers" ? "received" : "sent";
  const [activeTab, setActiveTab] = useState<"sent" | "received">(initialTab);

  // Stage filter pill: "all" | "in_negotiation" | "offer_received" | "waiting_provider" | "order_confirmed"
  const [stageFilter, setStageFilter] = useState<string>("all");

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "received" || tabParam === "offers") {
      setActiveTab("received");
    } else if (tabParam === "sent") {
      setActiveTab("sent");
    }
    if (searchParams.get("stage")) {
      setStageFilter(searchParams.get("stage") || "all");
    }
  }, [searchParams]);

  const handleTabSwitch = (newTab: "sent" | "received", newStageFilter: string = "all") => {
    setActiveTab(newTab);
    setStageFilter(newStageFilter);
    const newParams = new URLSearchParams(searchParams);
    newParams.set("tab", newTab);
    if (newStageFilter !== "all") {
      newParams.set("stage", newStageFilter);
    } else {
      newParams.delete("stage");
    }
    setSearchParams(newParams, { replace: true });
  };

  const typeValue = type === CUSTOM_TYPE ? normalizeCustomType(customName) : type;
  const addressSources = [...new Set([
    user?.location,
    user?.organization,
    dataset.receivers.find((item) => item.id === receiverId)?.location,
    ...dataset.demands.filter((item) => item.receiverId === receiverId).map((item) => item.location),
  ].filter(Boolean) as string[])];

  const isOwnDemand = (d: DemandRecord) => {
    if (d.auctionId) return false;
    if (receiverId && d.receiverId === receiverId) return true;
    if (d.isOwner) return true;
    if (user?.id && d.ownerId === user.id) return true;
    if (user?.receiverId && d.receiverId === user.receiverId) return true;
    return false;
  };

  const receiverDemands = dataset.demands?.filter(isOwnDemand) ?? [];

  // Requests Sent with computed stage
  const requestsSentWithStage = useMemo(() => {
    return receiverDemands.map((demand) => {
      const stage = computeRequestSentStage(demand, dataset);
      const targetProvider = dataset.providerListings?.find(
        (l) => l.materialId === demand.targetMaterialId || l.providerId === demand.targetProviderId
      );
      return {
        demand,
        stage,
        targetProviderName: demand.targetProviderName ?? targetProvider?.organization ?? undefined,
      };
    });
  }, [receiverDemands, dataset, user?.id]);

  // Requests Received with computed stage
  const requestsReceivedWithStage = useMemo(() => {
    return (dataset.offers ?? [])
      .filter((o) => {
        if (o.auctionId) return false;
        const demand = dataset.demands?.find((d) => d.id === o.demandId);
        if (demand && (demand.receiverId === receiverId || demand.isOwner || (user?.id && demand.ownerId === user.id))) {
          return true;
        }
        const directDemand = dataset.demands?.find(
          (d) => d.targetMaterialId === o.passportId && (d.receiverId === receiverId || d.isOwner || (user?.id && d.ownerId === user.id))
        );
        if (directDemand) return true;
        return false;
      })
      .map((offer) => {
        const stage = computeOfferReceivedStage(offer, dataset);
        const demand = dataset.demands?.find((d) => d.id === offer.demandId || (offer.passportId && d.targetMaterialId === offer.passportId));
        const passport = dataset.materials?.find((m) => m.id === offer.passportId);
        const provider = dataset.providerListings?.find((l) => l.providerId === offer.providerId || l.materialId === offer.passportId);
        return { offer, stage, demand, passport, provider };
      });
  }, [dataset.offers, dataset.demands, dataset.materials, dataset.providerListings, receiverId, user]);

  // Filtered requests according to stage filter
  const displayedRequestsSent = useMemo(() => {
    if (stageFilter === "all") return requestsSentWithStage;
    return requestsSentWithStage.filter((i) => i.stage.key === stageFilter);
  }, [requestsSentWithStage, stageFilter]);

  const displayedRequestsReceived = useMemo(() => {
    if (stageFilter === "all") return requestsReceivedWithStage;
    return requestsReceivedWithStage.filter((i) => i.stage.key === stageFilter);
  }, [requestsReceivedWithStage, stageFilter]);

  // Count summaries
  const inNegSentCount = requestsSentWithStage.filter((i) => i.stage.key === "in_negotiation").length;
  const inNegReceivedCount = requestsReceivedWithStage.filter((i) => i.stage.key === "in_negotiation").length;
  const totalInNegotiation = inNegSentCount + inNegReceivedCount;

  const ordersSentCount = requestsSentWithStage.filter((i) => i.stage.key === "order_confirmed").length;
  const ordersReceivedCount = requestsReceivedWithStage.filter((i) => i.stage.key === "order_confirmed").length;
  const totalOrdersConfirmed = ordersSentCount + ordersReceivedCount;

  const summaryMetrics = useMemo(() => [
    {
      label: "Requests Sent",
      value: requestsSentWithStage.length,
      subtext: "Submitted to providers",
      onClick: () => handleTabSwitch("sent", "all"),
      icon: (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
      ),
    },
    {
      label: "Requests Received",
      value: requestsReceivedWithStage.length,
      subtext: "Provider offers on file",
      onClick: () => handleTabSwitch("received", "all"),
      icon: (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      ),
    },
    {
      label: "In Negotiation",
      value: totalInNegotiation,
      subtext: "Active terms discussion",
      highlight: totalInNegotiation > 0,
      onClick: () => handleTabSwitch(inNegSentCount > 0 ? "sent" : "received", "in_negotiation"),
      icon: (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      label: "Orders Confirmed",
      value: totalOrdersConfirmed,
      subtext: "Booked & in fulfillment",
      onClick: () => handleTabSwitch(ordersSentCount > 0 ? "sent" : "received", "order_confirmed"),
      icon: (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
  ], [requestsSentWithStage.length, requestsReceivedWithStage.length, totalInNegotiation, totalOrdersConfirmed, inNegSentCount, ordersSentCount]);

  useEffect(() => {
    if (searchParams.get("capacity") === "1") window.setTimeout(() => document.getElementById("receiving-capacity")?.scrollIntoView({ behavior: "smooth" }), 0);
    if (searchParams.get("new") === "1") setIsAdding(true);
  }, [searchParams]);

  useEffect(() => {
    const demandId = searchParams.get("demand");
    if (!demandId || expandedId !== demandId) return;
    const offerId = searchParams.get("offer");
    const timer = window.setTimeout(() => {
      const offer = offerId ? document.getElementById(`offer-${offerId}`) : null;
      offer?.scrollIntoView({ behavior: "smooth", block: "center" });
      offer?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [expandedId, searchParams]);

  useEffect(() => {
    const isDrawerOpen = isAdding || Boolean(expandedId);
    if (!isDrawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (isAdding) setIsAdding(false);
      else setExpandedOverride({ query, id: null });
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [expandedId, isAdding, query]);

  const handleAddDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (smartQuery.trim()) {
      const parsed = parseDemandQuery(smartQuery, {
        type: type !== CUSTOM_TYPE ? type : undefined,
        location,
        minimumQuantity: requiredT,
        userLocation: user?.location || "Delhi / NCR",
      });
      if (!requiredT) setRequiredT(String(parsed.quantity));
      if (!location) setLocation(parsed.location);
      if (!period) {
        const d = new Date();
        d.setDate(d.getDate() + 14);
        setPeriod(d.toISOString().slice(0, 10));
      }
    }
    if (!requiredT || !Number.isFinite(Number(requiredT)) || Number(requiredT) <= 0 || !period) {
      setError("Enter a positive quantity and needed-by date.");
      return;
    }
    if (typeValue.length < 2) {
      setError("Enter a material name for the custom material.");
      return;
    }
    setError("");

    if (editingDraftId) {
      const ok = await updateDemandAction(editingDraftId, {
        materialType: typeValue,
        requiredT: Number(requiredT),
        period: period || "Q4 2026",
        location: location || user?.organization || "Receiving facility",
        notes,
        status: "OPEN",
        ...(budgetPerT !== "" ? { budgetPerT: Number(budgetPerT) } : {}),
        ...(geo ? { geo } : {}),
      });
      if (!ok) return;
      setIsAdding(false);
      setEditingDraftId(null);
      setSentMessage("Draft requisition published to network!");
      setRequiredT(""); setPeriod(""); setNotes(""); setBudgetPerT("");
      return;
    }

    const demand = await addDemandAction({
      receiverId,
      materialType: typeValue,
      requiredT: Number(requiredT),
      period: period || "Q4 2026",
      location: location || user?.organization || "Receiving facility",
      notes: notes,
      ...(budgetPerT !== "" ? { budgetPerT: Number(budgetPerT) } : {}),
      ...(geo ? { geo } : {}),
      targetMaterialId,
    });
    
    if (!demand) return;
    setIsAdding(false);
    setSentMessage(t("backend.requestPublished"));
    setRequiredT("");
    setPeriod("");
    setNotes("");
    setBudgetPerT("");
  };

  const handleSaveDemandDraft = async () => {
    if (!requiredT || !Number.isFinite(Number(requiredT)) || Number(requiredT) <= 0 || !period) {
      setError("Enter a positive quantity and needed-by date to save this draft.");
      return;
    }
    if (typeValue.length < 2) {
      setError("Enter a material name for the custom material to save this draft.");
      return;
    }
    setError("");

    if (editingDraftId) {
      const ok = await updateDemandAction(editingDraftId, {
        materialType: typeValue,
        requiredT: Number(requiredT),
        period,
        location: location || user?.organization || "Receiving facility",
        notes,
        status: "DRAFT",
        ...(budgetPerT !== "" ? { budgetPerT: Number(budgetPerT) } : {}),
        ...(geo ? { geo } : {}),
      });
      if (!ok) return;
      setIsAdding(false);
      setEditingDraftId(null);
      setSentMessage("Draft updated successfully.");
      setRequiredT(""); setPeriod(""); setNotes(""); setBudgetPerT("");
      return;
    }

    const draft = await saveDemandDraftAction({
      receiverId,
      materialType: typeValue,
      requiredT: Number(requiredT),
      period,
      location: location || user?.organization || "Receiving facility",
      notes,
      ...(budgetPerT !== "" ? { budgetPerT: Number(budgetPerT) } : {}),
      ...(geo ? { geo } : {}),
      targetMaterialId,
    });
    if (!draft) return;
    setIsAdding(false);
    setSentMessage("Draft saved to workspace.");
    setRequiredT(""); setPeriod(""); setNotes(""); setBudgetPerT("");
  };


  const openEditDraft = (draft: DemandRecord) => {
    setEditingDraftId(draft.id);
    if (draft.materialType in TYPE_LABEL) {
      setType(draft.materialType as MaterialTypeKey);
      setCustomName("");
    } else {
      setType(CUSTOM_TYPE);
      setCustomName(draft.materialType);
    }
    setRequiredT(String(draft.requiredT));
    setPeriod(draft.period || defaultNeededDate());
    setBudgetPerT(draft.budgetPerT != null ? String(draft.budgetPerT) : "");
    setLocation(draft.location || user?.location || "Main Receiving Facility");
    setNotes(draft.notes || "");
    setGeo(draft.geo);
    setIsAdding(true);
  };

  const handlePublishDraft = async (demandId: string) => {
    try {
      const ok = await updateDemandAction(demandId, { status: "OPEN" });
      if (ok) {
        setSentMessage("Draft published successfully!");
        setTimeout(() => setSentMessage(""), 4000);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to publish draft";
      setError(msg);
    }
  };

  const handleDeleteDraft = async (demandId: string) => {
    if (!window.confirm("Are you sure you want to discard this draft?")) return;
    try {
      const ok = await deleteDemandDraftAction(demandId);
      if (ok) {
        setSentMessage("Draft removed.");
        setTimeout(() => setSentMessage(""), 3000);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete draft";
      setError(msg);
    }
  };

  const calculateCoveredT = (demandId: string) => {
    return dataset.bookings
      .filter((booking) => booking.demandId === demandId && booking.status === "confirmed")
      .reduce((sum, booking) => sum + booking.tonnesT, 0);
  };

  const expandedDemand = receiverDemands.find((d) => d.id === expandedId);

  return (
    <div className="relative min-h-screen bg-[#f6f5f0] pb-16 text-[#26342b] dark:bg-[#101913] dark:text-[#f2f3ef]">
      <PageMeta title="Requests & Negotiations | GreenLoop" description="Track all sent requests, incoming offers, and their current negotiation stages." />

      {/* Hero Section */}
      <section className="relative">
        <VideoPanel
          video={ambientVideo.receiverDemand}
          aspect="min-h-[250px] sm:min-h-[265px] lg:min-h-[285px]"
          className="rounded-none border-0 shadow-none"
          scrim="bg-gradient-to-r from-[#0d2217]/95 via-[#0e2418]/82 to-[#10251a]/40"
        >
          <div className="relative z-10 mx-auto flex h-full max-w-[1120px] flex-col justify-end px-4 pb-12 pt-16 sm:px-6 sm:pb-14 sm:pt-18 lg:pb-16 lg:pt-20">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-[#12251b]/50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d2dfd2] backdrop-blur-sm sm:text-xs">
              <span className="size-1.5 rounded-full bg-[#75e98b]" />
              Receiver operations
            </span>
            <div className="mt-2.5 max-w-2xl">
              <h1 className="font-archivo text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-[42px] leading-[1.1]">
                Material <span className="text-[#6ee584]">Requests</span>
              </h1>
              <p className="mt-1 text-xs text-white/75 sm:text-sm">
                Track all sent requests, inbound provider offers, and their current negotiation stages.
              </p>
            </div>
          </div>
        </VideoPanel>

        {/* 4 Interactive Summary Cards */}
        <section
          aria-label="Request stage metrics"
          className="relative z-20 mx-auto -mt-7 max-w-[1120px] px-4 sm:-mt-8 sm:px-6 lg:-mt-9"
        >
          <div className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4 lg:gap-4">
            {summaryMetrics.map((card, index) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: index * 0.04 }}
                onClick={card.onClick}
                className={cn(
                  "flex min-h-[72px] cursor-pointer items-center gap-3 rounded-2xl border bg-white/95 px-3.5 py-3 shadow-[0_8px_20px_rgba(20,35,25,0.06)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(20,35,25,0.1)] dark:bg-[#15231b]/95 sm:px-4 sm:py-3.5",
                  card.highlight
                    ? "border-amber-400/80 ring-2 ring-amber-400/20 dark:border-amber-600/70"
                    : "border-[#e4e1d7] dark:border-steel-700/80"
                )}
              >
                <span className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-xl sm:size-10",
                  card.highlight
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-[#eef6ef] text-[#2c6e43] dark:bg-[#20372a] dark:text-[#6ee584]"
                )}>
                  {card.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-archivo text-xl font-bold leading-tight text-[#17251d] dark:text-white sm:text-2xl">
                    {card.value}
                  </p>
                  <p className="truncate text-xs font-bold text-[#1f2e24] dark:text-gray-100 sm:text-[13px]">
                    {card.label}
                  </p>
                  <p className="truncate text-[10px] text-[#717c72] dark:text-gray-400 sm:text-[11px]">
                    {card.subtext}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      </section>

      {sentMessage && <p role="status" className="mx-auto mb-4 mt-4 max-w-[1120px] border-l-4 border-loop-500 bg-loop-50 px-4 py-3 text-sm font-medium text-loop-800 dark:bg-loop-500/10 dark:text-loop-200 sm:mx-6 lg:mx-auto">{sentMessage}</p>}

      {/* Add Request Modal */}
      <Modal isOpen={isAdding} onClose={() => { setIsAdding(false); setEditingDraftId(null); }} showCloseButton={false} className="mx-4 max-h-[90dvh] max-w-xl overflow-y-auto p-5 font-inter shadow-2xl sm:p-6">
        <div id="request-form" role="dialog" aria-modal="true" aria-labelledby="request-form-title">
          <div className="mb-4 flex items-start justify-between gap-3 border-b border-steel-200 pb-4 dark:border-steel-800">
            <div>
              <p className="text-xs font-semibold text-loop-700 dark:text-loop-300">
                {editingDraftId ? "Draft Requisition" : "IndiaMART 1-Tap Demand Engine"}
              </p>
              <h2 id="request-form-title" className="mt-1 font-archivo text-xl font-bold tracking-tight text-ink-900 dark:text-white">
                {editingDraftId ? "Review & Edit Saved Draft" : "Broadcast Requirement in 1 Tap"}
              </h2>
            </div>
            <button type="button" aria-label="Close request form" onClick={() => { setIsAdding(false); setEditingDraftId(null); }} className="flex size-9 shrink-0 items-center justify-center rounded-lg text-xl text-steel-500 transition hover:bg-steel-100 focus-visible:outline-2 focus-visible:outline-loop-500 dark:text-steel-400 dark:hover:bg-steel-800">×</button>
          </div>
          <form onSubmit={handleAddDemand} className="space-y-4">
            {!editingDraftId && (
              <div className="rounded-xl border border-emerald-300/80 bg-emerald-50/70 p-4 dark:border-emerald-800/80 dark:bg-emerald-950/20">
                <label htmlFor="smart-demand-query" className="flex items-center justify-between text-xs font-bold text-ink-900 dark:text-white">
                  <span>Type your requirement in plain words:</span>
                  <span className="text-[11px] font-normal text-emerald-700 dark:text-emerald-400">Zero forms required</span>
                </label>
                <div className="relative mt-2">
                  <input
                    id="smart-demand-query"
                    type="text"
                    value={smartQuery}
                    onChange={(e) => handleSmartQueryChange(e.target.value)}
                    placeholder="e.g. 100t Steel Rods Noida, or 50t Concrete Pune..."
                    autoFocus
                    className="h-11 w-full rounded-xl border border-emerald-400/80 bg-white px-3 text-sm font-medium text-ink-900 shadow-xs outline-none transition focus:border-loop-600 focus:ring-2 focus:ring-loop-500/20 dark:border-emerald-700 dark:bg-ink-900 dark:text-white"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-steel-500 dark:text-gray-400">Quick Tonnes:</span>
                    {[10, 25, 50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setRequiredT(String(preset));
                          const base = smartQuery ? smartQuery.replace(/\b\d+(?:\.\d+)?\s*(?:t|tons?|tonnes?)\b/i, "").trim() : (type !== CUSTOM_TYPE ? type : "materials");
                          setSmartQuery(`${preset}t ${base}`);
                        }}
                        className="rounded-md border border-steel-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-steel-700 hover:bg-steel-100 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-200"
                      >
                        {preset}t
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    className="text-xs font-semibold text-emerald-700 underline dark:text-emerald-400"
                  >
                    {showAdvanced ? "Hide manual fields" : "Show advanced fields (optional)"}
                  </button>
                </div>
              </div>
            )}

            <div className={cn("grid gap-x-4 gap-y-4 sm:grid-cols-2", !editingDraftId && !showAdvanced ? "hidden" : "block")}>
            <div>
              <label htmlFor="request-material" className="block text-sm font-medium text-steel-700 dark:text-gray-300">Material Type</label>
              <select
                id="request-material"
                autoFocus
                value={type}
                onChange={(e) => setType(e.target.value as MaterialTypeKey)}
                className={requestInputClass}
              >
                {Object.entries(TYPE_LABEL).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
                <option value={CUSTOM_TYPE}>Other / custom material…</option>
              </select>
              {type === CUSTOM_TYPE && (
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Material name, e.g. roof tiles"
                  aria-label="Custom material name"
                  required
                  className={requestInputClass}
                />
              )}
            </div>

            <div>
              <label htmlFor="request-quantity" className="block text-sm font-medium text-steel-700 dark:text-gray-300">Required Quantity (t)</label>
              <input
                id="request-quantity"
                type="number"
                value={requiredT}
                onChange={(e) => setRequiredT(e.target.value)}
                placeholder="e.g. 50"
                required
                min="0.1"
                step="0.1"
                className={requestInputClass}
              />
              <div className="mt-1.5 flex gap-1.5">
                {[10, 25, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRequiredT(String(preset))}
                    className="rounded-md border border-steel-200 bg-steel-50 px-2 py-0.5 text-[11px] font-semibold text-steel-700 hover:bg-steel-100 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-200"
                  >
                    {preset}t
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="request-date" className="block text-sm font-medium text-steel-700 dark:text-gray-300">Needed By</label>
              <input
                id="request-date"
                type="date"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="e.g. Q4 2026, Oct 2026"
                required
                className={requestInputClass}
              />
              <p className="mt-1 text-[11px] text-steel-500 dark:text-steel-400">Default: 14 days lead time</p>
            </div>

            <div>
              <label htmlFor="request-budget" className="block text-sm font-medium text-steel-700 dark:text-gray-300">Budget per tonne (₹, optional)</label>
              <input id="request-budget" type="number" min="0" step="1" value={budgetPerT} onChange={(event) => setBudgetPerT(event.target.value)} className={requestInputClass} />
            </div>

            <div className="sm:col-span-2">
              <AddressLocation
                label="Receiving Location"
                required
                address={location}
                onAddressChange={setLocation}
                geo={geo}
                onGeoChange={setGeo}
                sources={addressSources}
                placeholder="Search receiving address…"
                inputClassName="rounded-lg border border-steel-200 ps-9 pe-3 focus:ring-2 focus:ring-loop-500/15 dark:bg-ink-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="request-notes" className="block text-sm font-medium text-steel-700 dark:text-gray-300">Notes (Optional)</label>
              <input
                id="request-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Specific grade requirements"
                className={requestInputClass}
              />
            </div>

            {error && <p role="alert" className="text-sm text-error-500 sm:col-span-2">{error}</p>}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-steel-200 pt-4 sm:col-span-2 dark:border-steel-800">
              <Button size="sm" className="rounded-lg font-bold" type="submit">
                {editingDraftId ? "Publish Request" : "📢 Broadcast Requirement in 1 Tap ⚡"}
              </Button>
              <Button size="sm" className="rounded-lg" variant="outline" type="button" onClick={handleSaveDemandDraft}>
                {editingDraftId ? "Save Changes to Draft" : "Save Draft"}
              </Button>
              <Button size="sm" className="rounded-lg" variant="outline" type="button" onClick={() => { setIsAdding(false); setEditingDraftId(null); setRequiredT(""); setPeriod(""); setBudgetPerT(""); setNotes(""); setError(""); }}>
                Discard
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Main Tab Switch: Requests Sent vs Requests Received */}
      <div className="mx-auto mt-6 flex max-w-[1120px] flex-wrap items-center justify-between gap-3 px-4 sm:mt-7 sm:px-6">
        <div className="flex flex-wrap gap-1 rounded-full border border-[#e5e2da] bg-white/95 p-1 shadow-sm dark:border-steel-800 dark:bg-[#1a2b21] sm:w-max">
          <button
            type="button"
            onClick={() => handleTabSwitch("sent", "all")}
            className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-all sm:text-sm ${
              activeTab === "sent"
                ? "bg-[#315b3c] text-white shadow-[0_4px_12px_rgba(49,91,60,0.25)] dark:bg-[#527e5c]"
                : "text-[#7c857d] hover:bg-white/70 hover:text-[#26362c] dark:text-gray-400 dark:hover:bg-[#2c4233]/50 dark:hover:text-white"
            }`}
          >
            <span>Requests Sent</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
              activeTab === "sent" ? "bg-white/20 text-white" : "bg-steel-100 text-steel-700 dark:bg-white/10 dark:text-gray-300"
            }`}>
              {requestsSentWithStage.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabSwitch("received", "all")}
            className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-all sm:text-sm ${
              activeTab === "received"
                ? "bg-[#315b3c] text-white shadow-[0_4px_12px_rgba(49,91,60,0.25)] dark:bg-[#527e5c]"
                : "text-[#7c857d] hover:bg-white/70 hover:text-[#26362c] dark:text-gray-400 dark:hover:bg-[#2c4233]/50 dark:hover:text-white"
            }`}
          >
            <span>Requests Received</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
              activeTab === "received" ? "bg-white/20 text-white" : "bg-steel-100 text-steel-700 dark:bg-white/10 dark:text-gray-300"
            }`}>
              {requestsReceivedWithStage.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            id="request-material-btn"
            onClick={() => { setEditingDraftId(null); setIsAdding(true); setSentMessage(""); }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#14321d] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1c4428] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e5e39] dark:bg-[#00e599] dark:text-[#0c1811] dark:hover:bg-[#1affaa]"
          >
            <span aria-hidden="true" className="text-sm font-bold leading-none">+</span>
            <span>1-Tap Broadcast</span>
          </button>
          <Link
            to="/app/receiver/providers"
            className="inline-flex items-center gap-1 rounded-xl border border-steel-200 bg-white px-3.5 py-2 text-xs font-semibold text-steel-700 shadow-2xs hover:bg-steel-50 dark:border-steel-700 dark:bg-[#17251d] dark:text-steel-200"
          >
            <span>Providers Directory</span>
            <span>→</span>
          </Link>
        </div>
      </div>

      {/* Stage Filter Chips */}
      <div className="mx-auto mt-4 max-w-[1120px] px-4 sm:px-6">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <span className="font-semibold text-steel-500 me-1">Filter by Stage:</span>
          {([
            { id: "all", label: "All" },
            { id: "in_negotiation", label: "💬 In Negotiation" },
            { id: "offer_received", label: "📩 Offer Received" },
            ...(activeTab === "sent" ? [{ id: "waiting_provider", label: "⏳ Waiting for Provider" }] : []),
            { id: "order_confirmed", label: "📦 Orders Confirmed" },
          ]).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStageFilter(chip.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition whitespace-nowrap",
                stageFilter === chip.id
                  ? "bg-[#2e5e39] text-white shadow-xs dark:bg-[#00e599] dark:text-[#0c1811]"
                  : "bg-white text-steel-600 hover:bg-steel-100 border border-steel-200 dark:bg-white/5 dark:border-steel-800 dark:text-steel-300"
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* 1. Requests Sent View                                */}
      {/* ---------------------------------------------------- */}
      {activeTab === "sent" && (
        displayedRequestsSent.length === 0 ? (
          <div className="mx-auto mt-6 flex min-h-[28vh] max-w-[1120px] flex-col items-center justify-center rounded-2xl border border-dashed border-steel-300 bg-white/50 p-8 text-center dark:border-steel-800 dark:bg-white/[0.01]">
            <h2 className="font-archivo text-xl font-bold text-ink-900 dark:text-white">
              {stageFilter !== "all" ? "No requests in this stage" : "No requests sent yet"}
            </h2>
            <p className="mt-2 max-w-md text-sm text-steel-600 dark:text-gray-400">
              {stageFilter !== "all"
                ? "There are currently no sent requests matching this stage filter."
                : "Submit a request to providers or browse available listings in the Provider Directory."}
            </p>
            <div className="mt-5 flex gap-2.5">
              {stageFilter !== "all" && (
                <Button size="sm" variant="outline" onClick={() => setStageFilter("all")}>
                  Show All Sent Requests
                </Button>
              )}
              <Link to="/app/receiver/providers" className="inline-flex items-center gap-1.5 rounded-xl bg-[#14321d] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1c4428] dark:bg-[#00e599] dark:text-[#0c1811]">
                <span>Search in Provider Directory</span>
                <span>→</span>
              </Link>
              <Button size="sm" variant="outline" onClick={() => setIsAdding(true)}>
                ⚡ 1-Tap Broadcast
              </Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto mt-4 grid max-w-[1120px] gap-3 px-4 sm:px-6">
            {displayedRequestsSent.map(({ demand, stage, targetProviderName }, i) => {
              const media = materialMediaFor(demand.materialType);
              const typeLabel = materialTypeLabel(demand.materialType);

              return (
                <motion.article
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  key={demand.id}
                  id={`demand-${demand.id}`}
                  className={cn(
                    "group overflow-hidden rounded-2xl border bg-white p-4 shadow-[0_4px_16px_rgba(20,35,25,0.05)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(20,35,25,0.08)] dark:bg-[#17251d] sm:p-5",
                    stage.key === "in_negotiation"
                      ? "border-amber-400/80 bg-gradient-to-r from-amber-50/30 to-white dark:border-amber-700/60 dark:from-amber-950/20 dark:to-[#17251d]"
                      : stage.key === "offer_received"
                      ? "border-emerald-300/80 bg-gradient-to-r from-emerald-50/30 to-white dark:border-emerald-700/60 dark:from-emerald-950/20 dark:to-[#17251d]"
                      : "border-[#e5e2da] dark:border-steel-800"
                  )}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex gap-3.5 sm:gap-4 min-w-0 flex-1">
                      <img
                        src={media.src}
                        alt={media.alt}
                        className="size-20 shrink-0 rounded-xl object-cover sm:size-24"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-archivo text-lg font-bold text-ink-900 dark:text-white truncate">
                            {typeLabel}
                          </h2>

                          {/* Economic Viability Radius Badge */}
                          <EconomicViabilityBadge materialType={demand.materialType} compact />

                          {/* Dynamic Stage Pill */}
                          {stage.key === "in_negotiation" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-400/40 dark:bg-amber-950/70 dark:text-amber-300">
                              <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                              💬 In Negotiation
                            </span>
                          )}
                          {stage.key === "offer_received" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-400/40 dark:bg-emerald-950/70 dark:text-emerald-300">
                              <span className="size-2 rounded-full bg-emerald-600" />
                              📩 Offer Received
                            </span>
                          )}
                          {stage.key === "waiting_provider" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-900 ring-1 ring-blue-400/30 dark:bg-blue-950/70 dark:text-blue-300">
                              <span className="size-2 rounded-full bg-blue-500" />
                              ⏳ Waiting for Provider
                            </span>
                          )}
                          {stage.key === "order_confirmed" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-400/40 dark:bg-emerald-950/70 dark:text-emerald-300">
                              <span className="size-2 rounded-full bg-emerald-600" />
                              📦 {stage.label}
                            </span>
                          )}
                          {stage.key === "draft" && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePublishDraft(demand.id)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#2e5e39] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[#234a2c] dark:bg-[#00e599] dark:text-[#0c1811]"
                          >
                            Publish Request →
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDraft(demand)}
                            className="rounded-xl border border-steel-300 px-3 py-1.5 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:text-steel-200"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDraft(demand.id)}
                            className="rounded-xl border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                          >
                            Discard
                          </button>
                        </div>
                      )}

                      {stage.key === "matching_network" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-steel-100 px-3 py-1 text-xs font-bold text-steel-700 dark:bg-steel-800 dark:text-steel-300">
                              <span className="size-2 rounded-full bg-steel-400" />
                              🌐 Open Requisition
                            </span>
                          )}
                          {stage.key === "draft" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                              Draft
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-xs text-steel-600 dark:text-gray-400">
                          <span>Requested: <strong className="font-semibold text-ink-900 dark:text-white">{demand.requiredT.toFixed(1)} t</strong></span>
                          <span className="mx-1.5">·</span>
                          <span>Needed by: {demand.period}</span>
                          <span className="mx-1.5">·</span>
                          <span>{demand.location}</span>
                          {demand.budgetPerT && (
                            <>
                              <span className="mx-1.5">·</span>
                              <span>Budget: ₹{demand.budgetPerT}/t</span>
                            </>
                          )}
                        </p>

                        {targetProviderName && (
                          <p className="mt-0.5 text-xs text-steel-500">
                            Sent to: <span className="font-semibold text-ink-900 dark:text-gray-200">{targetProviderName}</span>
                            {demand.targetMaterialId && <span className="ms-1.5 font-mono text-[11px] text-steel-400">({demand.targetMaterialId})</span>}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Stage Primary Actions */}
                    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end shrink-0">
                      {stage.key === "in_negotiation" && stage.activeOffer && (
                        <Link
                          to={`/app/negotiations/${stage.activeOffer.id}`}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#164b2d] px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#23633e] dark:bg-[#1c5434] dark:hover:bg-[#287247]"
                        >
                          <span>Continue Negotiation</span>
                          <span>→</span>
                        </Link>
                      )}

                      {stage.key === "offer_received" && stage.activeOffer && (
                        <>
                          <Link
                            to={`/app/negotiations/${stage.activeOffer.id}`}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#164b2d] px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#23633e] dark:bg-[#1c5434]"
                          >
                            <span>Review Offer &amp; Negotiate</span>
                            <span>→</span>
                          </Link>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void acceptOfferAction(stage.activeOffer!.id)}
                              className="rounded-lg border border-emerald-600 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => declineOfferAction(stage.activeOffer!.id)}
                              className="rounded-lg border border-steel-200 px-2.5 py-1 text-xs font-semibold text-steel-600 transition hover:bg-steel-50 dark:border-steel-700 dark:text-steel-300"
                            >
                              Decline
                            </button>
                          </div>
                        </>
                      )}

                      {stage.key === "order_confirmed" && stage.booking && (
                        <Link
                          to={`/app/orders/${stage.booking.id}`}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
                        >
                          <span>View Order #{stage.booking.id.slice(0, 6)}</span>
                          <span>→</span>
                        </Link>
                      )}

                      {stage.key === "matching_network" && (
                        <Link
                          to={`/app/receiver/providers?materialType=${encodeURIComponent(demand.materialType)}&quantityT=${demand.requiredT}&budgetPerT=${demand.budgetPerT ?? ""}&neededBy=${encodeURIComponent(demand.period ?? "")}`}
                          className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#2e5e39] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#234a2c] dark:bg-[#437b50]"
                        >
                          <span>Find Matching Materials</span>
                          <span>→</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedOverride({ query, id: demand.id })}
                        className="text-xs font-semibold text-[#416d4b] hover:underline dark:text-[#b8d0bd]"
                      >
                        View Request Details →
                      </button>

                      {demand.status === "OPEN" && !stage.booking && (
                        <button
                          type="button"
                          onClick={() => cancelDemandAction(demand.id)}
                          className="text-[11px] text-red-600 hover:underline dark:text-red-400"
                        >
                          Cancel Request
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stage Status Callout Box */}
                  <div className={cn(
                    "mt-3.5 rounded-xl border p-3 text-xs flex flex-wrap items-center justify-between gap-2",
                    stage.key === "in_negotiation"
                      ? "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-200"
                      : stage.key === "offer_received"
                      ? "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/25 dark:text-emerald-200"
                      : stage.key === "order_confirmed"
                      ? "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/25 dark:text-emerald-200"
                      : "border-steel-200 bg-[#f9f8f4] text-steel-700 dark:border-steel-700 dark:bg-white/[0.02] dark:text-steel-300"
                  )}>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">Current Stage:</span>
                      <span>{stage.description}</span>
                    </div>
                    {stage.key === "in_negotiation" && stage.activeOffer && (
                      <Link
                        to={`/app/negotiations/${stage.activeOffer.id}`}
                        className="font-bold text-[#164b2d] hover:underline dark:text-[#6ee584]"
                      >
                        Open Discussion →
                      </Link>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        )
      )}

      {/* ---------------------------------------------------- */}
      {/* 2. Requests Received View                            */}
      {/* ---------------------------------------------------- */}
      {activeTab === "received" && (
        displayedRequestsReceived.length === 0 ? (
          <div className="mx-auto mt-6 flex min-h-[28vh] max-w-[1120px] flex-col items-center justify-center rounded-2xl border border-dashed border-steel-300 bg-white/50 p-8 text-center dark:border-steel-800 dark:bg-white/[0.01]">
            <h2 className="font-archivo text-xl font-bold text-ink-900 dark:text-white">
              {stageFilter !== "all" ? "No offers in this stage" : "No offers received yet"}
            </h2>
            <p className="mt-2 max-w-md text-sm text-steel-600 dark:text-gray-400">
              {stageFilter !== "all"
                ? "There are currently no received offers matching this stage filter."
                : "When providers submit offers or proposals for your requirements, they will appear here with their current stage."}
            </p>
            <div className="mt-5 flex gap-2.5">
              {stageFilter !== "all" && (
                <Button size="sm" variant="outline" onClick={() => setStageFilter("all")}>
                  Show All Received Offers
                </Button>
              )}
              <Link
                to="/app/receiver/providers"
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#2e5e39] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#234a2c] dark:bg-[#00e599] dark:text-[#0c1811]"
              >
                Browse Providers
              </Link>
            </div>
          </div>
        ) : (
          <div className="mx-auto mt-4 grid max-w-[1120px] gap-3 px-4 sm:px-6">
            {displayedRequestsReceived.map(({ offer, stage, demand, passport, provider }, i) => {
              const matType = (passport?.type ?? demand?.materialType ?? "concrete") as MaterialTypeKey;
              const photo = passport ? materialMedia(passport)[0] : undefined;
              const fallbackMedia = materialMediaFor(matType);
              const imgSrc = photo?.src || fallbackMedia.src;
              const imgAlt = photo?.caption || fallbackMedia.alt || "Material";
              const isFixed = passport?.allowNegotiation === false || Boolean(passport?.isQuickPublished);
              const matchCandidates = demand ? contextualMatch(dataset, { demandId: demand.id, offerId: offer.id }) : [];
              const matchCandidate = matchCandidates[0];

              return (
                <motion.article
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  key={offer.id}
                  className={cn(
                    "group overflow-hidden rounded-2xl border bg-white p-4 shadow-[0_4px_16px_rgba(20,35,25,0.05)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(20,35,25,0.08)] dark:bg-[#17251d] sm:p-5",
                    stage.key === "in_negotiation"
                      ? "border-amber-400/80 bg-gradient-to-r from-amber-50/30 to-white dark:border-amber-700/60 dark:from-amber-950/20 dark:to-[#17251d]"
                      : "border-[#e5e2da] dark:border-steel-800"
                  )}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex gap-3.5 sm:gap-4 min-w-0 flex-1">
                      <img src={imgSrc} alt={imgAlt} className="size-20 shrink-0 rounded-xl object-cover sm:size-24" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-archivo text-lg font-bold text-ink-900 dark:text-white truncate">
                            {passport ? materialTypeLabel(passport.type) : demand ? materialTypeLabel(demand.materialType) : "Material"}
                          </h2>

                          {/* Dynamic Stage Pill */}
                          {stage.key === "in_negotiation" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-400/40 dark:bg-amber-950/70 dark:text-amber-300">
                              <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                              💬 In Negotiation
                            </span>
                          )}
                          {stage.key === "offer_received" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-400/40 dark:bg-emerald-950/70 dark:text-emerald-300">
                              <span className="size-2 rounded-full bg-emerald-600" />
                              📩 Offer Received
                            </span>
                          )}
                          {stage.key === "order_confirmed" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-400/40 dark:bg-emerald-950/70 dark:text-emerald-300">
                              <span className="size-2 rounded-full bg-emerald-600" />
                              📦 {stage.label}
                            </span>
                          )}

                          {matchCandidate?.isFullMatch && <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">Full Match</span>}
                          {matchCandidate && (
                            <span className="rounded-md bg-steel-100 px-2 py-0.5 text-xs font-bold text-steel-700 dark:bg-steel-800 dark:text-steel-300">
                              {Math.round(matchCandidate.score * 100)}% Match
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-sm font-semibold text-[#234b30] dark:text-white">
                          {offer.offeredQuantityT.toFixed(1)} t offered @ {offer.pricePerT !== undefined ? formatINRPerT(offer.pricePerT) : "Negotiable"}
                          {offer.pricePerT !== undefined && (
                            <span className="ms-2 font-normal text-steel-600 dark:text-gray-400">
                              (Total {formatINR(offer.pricePerT * offer.offeredQuantityT)})
                            </span>
                          )}
                        </p>

                        <p className="mt-0.5 text-xs text-steel-500">
                          Provider: <span className="font-semibold text-ink-900 dark:text-gray-200">{provider?.organization ?? offer.providerId}</span>
                          {provider?.location && <span> · {provider.location}</span>}
                        </p>

                        {demand && (
                          <p className="mt-0.5 text-xs text-steel-500 truncate">
                            For requirement: {demand.requiredT.toFixed(1)} t {materialTypeLabel(demand.materialType)} (Needed by {demand.period})
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Stage Primary Actions */}
                    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end shrink-0">
                      {offer.status === "pending" && (
                        <>
                          <Link
                            to={`/app/negotiations/${offer.id}`}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#164b2d] px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#23633e] focus-visible:outline-2 focus-visible:outline-[#164b2d] dark:bg-[#1c5434] dark:hover:bg-[#287247]"
                          >
                            <span>{isFixed ? "Review Fixed Offer" : "Continue Negotiation"}</span>
                            <span>→</span>
                          </Link>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void acceptOfferAction(offer.id)}
                              className="rounded-lg border border-emerald-600 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => declineOfferAction(offer.id)}
                              className="rounded-lg border border-steel-200 px-2.5 py-1 text-xs font-semibold text-steel-600 transition hover:bg-steel-50 dark:border-steel-700 dark:text-steel-300"
                            >
                              Decline
                            </button>
                          </div>
                        </>
                      )}

                      {offer.status === "accepted" && (
                        <>
                          {stage.booking ? (
                            <Link
                              to={`/app/orders/${stage.booking.id}`}
                              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
                            >
                              <span>View Order #{stage.booking.id.slice(0, 6)}</span>
                              <span>→</span>
                            </Link>
                          ) : (
                            <Link
                              to="/app/bookings-deliveries"
                              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-amber-700"
                            >
                              <span>Schedule Slot</span>
                              <span>→</span>
                            </Link>
                          )}
                          <Link
                            to={`/app/negotiations/${offer.id}`}
                            className="text-xs font-semibold text-steel-600 hover:underline dark:text-steel-300"
                          >
                            Final Terms →
                          </Link>
                        </>
                      )}

                      {offer.status !== "pending" && offer.status !== "accepted" && (
                        <Link
                          to={`/app/negotiations/${offer.id}`}
                          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-steel-300 px-3 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:text-steel-200"
                        >
                          <span>View Discussion</span>
                          <span>→</span>
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Stage Status Callout Box */}
                  <div className={cn(
                    "mt-3.5 rounded-xl border p-3 text-xs flex flex-wrap items-center justify-between gap-2",
                    stage.key === "in_negotiation"
                      ? "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-200"
                      : "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/25 dark:text-emerald-200"
                  )}>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">Current Stage:</span>
                      <span>{stage.description}</span>
                    </div>
                    <Link
                      to={`/app/negotiations/${offer.id}`}
                      className="font-bold text-[#164b2d] hover:underline dark:text-[#6ee584]"
                    >
                      {isFixed ? "Review Terms →" : "Negotiate Terms →"}
                    </Link>
                  </div>

                  {matchCandidate && (
                    <details className="mt-3 text-xs text-[#526b58] dark:text-[#b6cfbd]">
                      <summary className="w-fit cursor-pointer font-semibold hover:underline">
                        View Match Analysis &amp; Criteria Details <span aria-hidden="true">→</span>
                      </summary>
                      <div className="mt-3 text-left">
                        <MatchDetailsPanel match={matchCandidate} />
                      </div>
                    </details>
                  )}
                </motion.article>
              );
            })}
          </div>
        )
      )}

      {/* ---------------------------------------------------- */}
      {/* Expandable Demand Details Drawer                     */}
      {/* ---------------------------------------------------- */}
      <AnimatePresence>
        {expandedDemand && (
          <>
            <motion.button
              type="button"
              aria-label="Close request details"
              onClick={() => setExpandedOverride({ query, id: null })}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[80] cursor-default bg-[#101a13]/45 backdrop-blur-[2px]"
            />
            <motion.article
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 300 }}
              key={`details-${expandedDemand.id}`}
              id={`demand-${expandedDemand.id}-details`}
              role="dialog"
              aria-modal="true"
              aria-label={`${materialTypeLabel(expandedDemand.materialType)} request details`}
              className="fixed inset-y-0 right-0 z-[81] w-full overflow-y-auto border-l border-[#e8e7df] bg-[#fffefa] shadow-2xl dark:border-steel-800 dark:bg-[#111b14] sm:max-w-[620px]"
            >
              {(() => {
                const coveredT = calculateCoveredT(expandedDemand.id);
                const heldT = dataset.bookings.filter((b) => b.demandId === expandedDemand.id && b.status === "hold")
                  .reduce((total, b) => total + b.tonnesT, 0);
                const remainingT = Math.max(0, expandedDemand.requiredT - coveredT);
                const percentCovered = Math.min(100, (coveredT / expandedDemand.requiredT) * 100);
                const media = materialMediaFor(expandedDemand.materialType);
                const typeLabel = materialTypeLabel(expandedDemand.materialType);
                const requestOffers = dataset.offers?.filter((o) => o.demandId === expandedDemand.id && ["pending", "accepted"].includes(o.status)) ?? [];

                return (
                  <>
                    <figure className="relative h-40 w-full overflow-hidden sm:h-52">
                      <img src={media.src} alt={media.alt} loading="lazy" className="size-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-ink-950/70 via-ink-950/25 to-ink-950/10" aria-hidden="true" />
                      <button
                        type="button"
                        aria-label="Close request details"
                        onClick={() => setExpandedOverride({ query, id: null })}
                        className="absolute right-4 top-4 z-10 flex size-9 items-center justify-center rounded-full border border-white/40 bg-ink-950/35 text-2xl leading-none text-white backdrop-blur-sm transition hover:bg-ink-950/65"
                      >
                        ×
                      </button>
                      <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between px-5 pb-4 sm:px-7 sm:pb-5">
                        <span className="font-archivo text-lg font-bold uppercase tracking-wide text-white sm:text-xl">{typeLabel}</span>
                        <span className="ledger-numeral text-base font-bold text-white/95 sm:text-lg">{expandedDemand.requiredT.toFixed(1)} t</span>
                      </figcaption>
                    </figure>

                    <div className="p-5 sm:p-7">
                      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                          <p className="eyebrow-label text-steel-500 dark:text-steel-400">Material request · {expandedDemand.id}</p>
                          <h3 className="mt-1.5 font-archivo text-2xl font-bold tracking-tight text-ink-900 dark:text-white sm:text-3xl">{typeLabel}</h3>
                          <p className="mt-1.5 text-sm text-steel-600 dark:text-gray-400">
                            <span className="font-semibold text-ink-900 dark:text-gray-200">{/^\d{4}-\d{2}-\d{2}$/.test(expandedDemand.period) ? formatDate(expandedDemand.period) : expandedDemand.period}</span> · {expandedDemand.location}
                          </p>
                          {expandedDemand.targetMaterialId && (
                            <p className="mt-2 text-sm font-semibold text-loop-700 dark:text-loop-300">
                              {t("directRequest.recipient", {
                                provider: expandedDemand.targetProviderName ?? dataset.providerListings?.find((item) => item.materialId === expandedDemand.targetMaterialId)?.organization ?? "Provider",
                                reference: expandedDemand.targetMaterialId,
                              })}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-start gap-x-12 gap-y-5">
                          <div>
                            <p className="eyebrow-label text-steel-500 dark:text-steel-400">Requested</p>
                            <p className="ledger-numeral mt-2 text-3xl font-bold tracking-tight text-ink-900 dark:text-white">
                              {expandedDemand.requiredT.toFixed(1)} <span className="text-xl font-bold text-steel-400">t</span>
                            </p>
                          </div>
                          <div>
                            <p className="eyebrow-label text-steel-500 dark:text-steel-400">Received</p>
                            <p className="ledger-numeral mt-2 text-3xl font-bold tracking-tight text-loop-600 dark:text-loop-400">
                              {coveredT.toFixed(1)} <span className="text-xl font-bold text-steel-400">t</span>
                            </p>
                          </div>
                          <div>
                            <p className="eyebrow-label text-steel-500 dark:text-steel-400">Remaining</p>
                            <p className="ledger-numeral mt-2 text-3xl font-bold tracking-tight text-ink-900 dark:text-white">
                              {remainingT.toFixed(1)} <span className="text-xl font-bold text-steel-400">t</span>
                            </p>
                            {heldT > 0 && <p className="mt-1 text-xs text-steel-500 dark:text-gray-400">{heldT.toFixed(1)} t waiting on capacity</p>}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 lg:flex-col lg:items-end">
                          <StatusBadge status={expandedDemand.status} />
                          <RecordActions kind="request" id={expandedDemand.id} />
                          {["OPEN", "PARTIALLY_COVERED"].includes(expandedDemand.status) &&
                            !dataset.bookings.some((booking) => booking.demandId === expandedDemand.id && booking.status !== "cancelled") && (
                              <Button size="sm" variant="outline" onClick={() => cancelDemandAction(expandedDemand.id)}>
                                Cancel Request
                              </Button>
                            )}
                          <button
                            type="button"
                            onClick={() => setExpandedOverride({ query, id: null })}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-steel-600 transition-colors hover:bg-steel-100 hover:text-ink-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white"
                          >
                            Close details <span aria-hidden="true">×</span>
                          </button>
                        </div>
                      </div>

                      {/* Coverage Progress */}
                      <div className="mt-section border-t border-steel-100 pt-5 dark:border-steel-800/60">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-steel-700 dark:text-gray-300">Coverage from confirmed slots</span>
                          <span className="ledger-numeral font-bold text-ink-900 dark:text-white">{coveredT.toFixed(1)} t covered</span>
                        </div>
                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-steel-100 dark:bg-steel-800" role="img" aria-label={`${percentCovered.toFixed(0)}% of the request covered`}>
                          <div
                            className={cn("h-full rounded-full transition-all", percentCovered === 100 ? "bg-loop-500" : "bg-loop-400 dark:bg-loop-500")}
                            style={{ width: `${percentCovered}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-5 grid gap-5 border-t border-steel-100 pt-5 sm:grid-cols-3 sm:gap-0 dark:border-steel-800/60">
                        <div className="flex items-start gap-3 sm:pr-6">
                          <CalenderIcon className="mt-0.5 size-5 shrink-0 text-steel-500 dark:text-steel-400" />
                          <div>
                            <p className="eyebrow-label text-steel-500 dark:text-steel-400">Required by</p>
                            <p className="mt-1.5 text-sm font-semibold text-ink-900 dark:text-white">{expandedDemand.period}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3 sm:border-l sm:border-steel-100 sm:px-6 dark:sm:border-steel-800/60">
                          <MapIcon className="mt-0.5 size-5 shrink-0 text-steel-500 dark:text-steel-400" />
                          <div>
                            <p className="eyebrow-label text-steel-500 dark:text-steel-400">Receiving facility</p>
                            <p className="mt-1.5 text-sm font-semibold text-ink-900 dark:text-white">{expandedDemand.location}</p>
                            {expandedDemand.geo && <LocationMap geo={expandedDemand.geo} className="mt-3 h-40" />}
                          </div>
                        </div>
                        <div className="flex items-start gap-3 sm:border-l sm:border-steel-100 sm:pl-6 dark:sm:border-steel-800/60">
                          <FileIcon className="mt-0.5 size-5 shrink-0 text-steel-500 dark:text-steel-400" />
                          <div>
                            <p className="eyebrow-label text-steel-500 dark:text-steel-400">Budget per tonne</p>
                            <p className="mt-1.5 text-sm font-semibold text-ink-900 dark:text-white">
                              {expandedDemand.budgetPerT !== undefined ? `₹${expandedDemand.budgetPerT.toLocaleString("en-IN")}/tonne` : "Not specified"}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 border border-steel-200 bg-steel-50/70 p-4 dark:border-steel-800 dark:bg-white/[0.03] rounded-surface">
                        <p className="eyebrow-label text-steel-500 dark:text-steel-400">Description</p>
                        <p className="mt-1.5 text-sm leading-relaxed text-ink-800 dark:text-gray-200">{expandedDemand.notes || "No additional description provided."}</p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c5dac9] bg-[#f4f9f5] p-3.5 dark:border-steel-700 dark:bg-[#15251a]">
                        <div>
                          <p className="text-xs font-bold text-[#1f4728] dark:text-[#8fe0a4]">Compatible Materials in Market</p>
                          <p className="mt-0.5 text-xs text-[#516b57] dark:text-gray-300">Automatically ranked by suitability, landed cost, and distance for this demand.</p>
                        </div>
                        <Link
                          to={`/app/receiver/providers?materialType=${encodeURIComponent(expandedDemand.materialType)}&quantityT=${remainingT > 0 && coveredT > 0 ? remainingT.toFixed(1) : expandedDemand.requiredT}&budgetPerT=${expandedDemand.budgetPerT ?? ""}&neededBy=${encodeURIComponent(expandedDemand.period ?? "")}`}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#2e5e39] px-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#234a2c] dark:bg-[#437b50]"
                        >
                          Browse Matching Providers {remainingT > 0 && coveredT > 0 ? `(${remainingT.toFixed(1)}t balance)` : ""} →
                        </Link>
                      </div>

                      <DemandCapacity demand={expandedDemand} dataset={dataset} receiverId={receiverId} addCapacityAction={addCapacityAction} updateCapacityAction={updateCapacityAction} />

                      {/* Offers inside drawer */}
                      {requestOffers.length > 0 && (
                        <div className="mt-6 border border-loop-200 bg-loop-50/50 p-4 dark:border-loop-900/30 dark:bg-loop-900/10 rounded-surface">
                          <h4 className="mb-3 font-archivo text-sm font-bold text-ink-900 dark:text-white">
                            Confirmed Offers ({requestOffers.filter((o) => o.status === "accepted").length}) · Pending proposals ({requestOffers.filter((o) => o.status === "pending").length})
                          </h4>
                          <div className="space-y-3">
                            {requestOffers.map((offer) => {
                              const passport = dataset.materials.find((material) => material.id === offer.passportId);
                              const photo = passport ? materialMedia(passport)[0] : undefined;
                              const receiverDistanceKm = dataset.receivers.find((item) => item.id === expandedDemand.receiverId)?.distanceKm;
                              const matchCandidates = contextualMatch(dataset, { demandId: expandedDemand.id, offerId: offer.id });
                              const bestMatch = matchCandidates.length > 0 ? matchCandidates[0] : null;
                              return (
                                <div key={offer.id} id={`offer-${offer.id}`} tabIndex={-1} className={cn("scroll-mt-24 flex flex-col gap-3 rounded-lg border border-steel-100 bg-white p-4 transition-colors hover:border-steel-400 dark:border-steel-800 dark:bg-gray-900 dark:hover:border-steel-600 sm:flex-row sm:items-start sm:justify-between sm:flex-wrap", searchParams.get("offer") === offer.id && "ring-2 ring-loop-500")}>
                                  <div className="flex min-w-0 flex-1 gap-3">
                                    {photo && <img src={photo.src} alt={photo.caption} className="size-20 shrink-0 rounded-md object-cover" />}
                                    <div>
                                      <p className="text-sm font-semibold text-ink-900 dark:text-gray-100">Provider offer · {receiverDistanceKm ?? "—"} km away</p>
                                      <p className="mt-1 font-archivo text-lg font-bold text-ink-900 dark:text-white">{offer.offeredQuantityT.toFixed(1)} t {materialTypeLabel(passport?.type ?? expandedDemand.materialType)}</p>
                                      <p className="text-sm text-steel-600 dark:text-gray-400">{passport?.condition ?? "Details unavailable"} condition · Grade {passport?.grade ?? "—"} · {passport?.evidence.length ?? 0} Evidence items</p>
                                      <p className="mt-1 text-sm font-semibold text-ink-900 dark:text-white">{offer.pricePerT !== undefined ? <>{formatINRPerT(offer.counters?.at(-1)?.pricePerT ?? offer.pricePerT)} · Total {formatINR((offer.counters?.at(-1)?.pricePerT ?? offer.pricePerT) * offer.offeredQuantityT)}</> : "Price on request"}</p>
                                      <details className="mt-2 text-xs text-steel-500"><summary className="cursor-pointer">View details ▾</summary><span className="mt-1 block">Provider: {offer.providerId} · Material Passport: {offer.passportId} · Offer: {offer.id}</span>{passport?.evidence.map((item) => <span key={`${offer.id}-${item.label}`} className="mt-1 block">Evidence: {item.label}</span>)}</details>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap gap-2 sm:flex-col sm:w-32">
                                    <StatusBadge status={offer.status} />
                                    {offer.status === "pending" && (
                                      <>
                                        <Button size="sm" className="min-h-11 w-full" onClick={() => void acceptOfferAction(offer.id)}>Accept offer</Button>
                                        <Link className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-ink-900 px-4 text-sm font-semibold text-white dark:bg-white dark:text-ink-900" to={`/app/negotiations/${offer.id}`}>{t("negotiationReview")}</Link>
                                        <Button size="sm" className="min-h-11 w-full" variant="outline" onClick={() => declineOfferAction(offer.id)}>Decline</Button>
                                      </>
                                    )}
                                    {offer.status === "accepted" && (() => {
                                      const linkedBooking = dataset.bookings.find((b) => (b.offerId === offer.id || (b.demandId === expandedDemand.id && b.materialId === offer.passportId)) && b.status !== "cancelled");
                                      return (
                                        <>
                                          {linkedBooking ? (
                                            <Link
                                              to={`/app/orders/${linkedBooking.id}`}
                                              className="inline-flex min-h-10 w-full items-center justify-center rounded-md bg-[#164b2d] px-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#23633e] dark:bg-[#2f6641]"
                                            >
                                              View Order →
                                            </Link>
                                          ) : (
                                            <Link
                                              to="/app/bookings-deliveries"
                                              className="inline-flex min-h-10 w-full items-center justify-center rounded-md bg-amber-600 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-amber-700"
                                            >
                                              Schedule Slot →
                                            </Link>
                                          )}
                                          <Link
                                            to={`/app/negotiations/${offer.id}`}
                                            className="inline-flex min-h-9 w-full items-center justify-center rounded-md border border-steel-300 px-3 text-xs font-semibold text-steel-700 hover:bg-steel-50 dark:border-steel-700 dark:text-steel-200"
                                          >
                                            Final Terms →
                                          </Link>
                                        </>
                                      );
                                    })()}
                                  </div>
                                  
                                  <details className="mt-1 basis-full"><summary className="cursor-pointer text-xs font-semibold text-loop-700 dark:text-loop-300">View Match Analysis</summary>
                                    <div className="mt-3 text-left">
                                      {bestMatch ? (
                                        <div className="space-y-4">
                                          <p className="text-sm text-steel-600 dark:text-gray-300">Analysis against your requirement:</p>
                                          <MatchDetailsPanel match={bestMatch} />
                                        </div>
                                      ) : <p className="text-sm text-steel-500">Match analysis unavailable.</p>}
                                    </div>
                                  </details>
                                  <div className="mt-1 basis-full"><Link className="text-sm font-semibold text-loop-800 underline dark:text-loop-300" to={`/app/negotiations/${offer.id}`}>{t("negotiationChat.open")}</Link></div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <p className="ledger-numeral mt-4 text-xs text-steel-500 dark:text-gray-400">Request ID: {expandedDemand.id}</p>
                    </div>
                  </>
                );
              })()}
            </motion.article>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
