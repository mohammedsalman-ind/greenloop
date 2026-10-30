import InstantListerCard from "@/components/greenloop/InstantListerCard";
import WhatsAppListingSimulator from "@/components/greenloop/WhatsAppListingSimulator";
import PageMeta from "@/components/common/PageMeta";
import AddressLocation from "@/components/greenloop/AddressLocation";
import { InteractiveLocationMap } from "@/components/greenloop/InteractiveLocationMap";
import { materialMediaFor } from "@/config/appMedia";
import { MaterialCoverImage } from "@/components/greenloop/MaterialCoverImage";
import { PhotoVolumeTriageCard } from "@/components/greenloop/PhotoVolumeTriageCard";
import { recommendTransportForWeight } from "@/utils/volumeTriageEngine";
import { DynamicMaterialSpecQuestionChips } from "@/components/greenloop/DynamicMaterialSpecQuestionChips";
import { AssetReuseTierBadge } from "@/components/greenloop/AssetReuseTierBadge";
import type { SelectedSpecs } from "@/utils/specQuestionGenerator";
import type { Evidence, GeoPoint, MaterialCondition, MaterialGrade, MaterialPassport, MaterialTypeKey } from "@shared/domain/types";
import { uploadFile } from "@/lib/api";
import { offlineStorage } from "@/utils/offlineStorage";
import { fileToDataUrl } from "@/utils/offlineSync";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import { cn, materialTypeLabel } from "@/utils";
import { AnimatePresence, motion } from "motion/react";
import { useState, useMemo, useEffect, Fragment } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useSearchParams } from "react-router";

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

export default function NewSurvey() {
  const { t } = useTranslation();
  const { dataset, addMaterialAction, addProjectAction, updateMaterialAction, setMaterialListingStatusAction, addMaterialEvidenceAction } = useGreenLoopStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();

  const draftIdParam = params.get("draft") || params.get("draftId") || params.get("editId");
  const existingDraft = useMemo(() => {
    return draftIdParam ? dataset.materials.find((m) => m.id === draftIdParam) : null;
  }, [draftIdParam, dataset.materials]);
  
  const ownedProjects = useMemo(() => {
    return dataset.projects.filter((p) => p.isOwner !== false);
  }, [dataset.projects]);

  const requestedProjectId = location.state?.projectId || params.get("project");
  const [listingMode, setListingMode] = useState<'whatsapp' | 'instant' | 'wizard'>('whatsapp');
  const initialProject = dataset.projects.find((p) => p.id === requestedProjectId && p.isOwner !== false)
    || dataset.projects.find((p) => p.isOwner !== false);

  const [step, setStep] = useState(() => {
    const s = Number(params.get("step"));
    return s >= 1 && s <= 5 ? s : 1;
  });
  const [projectId, setProjectId] = useState(initialProject?.id || "");
  const [projectGeo, setProjectGeo] = useState<GeoPoint | undefined>(() => initialProject?.geo);
  const [type, setType] = useState<MaterialTypeKey>("concrete");
  const [customName, setCustomName] = useState("");
  const [unit, setUnit] = useState("tonnes");
  const [conversionFactor, setConversionFactor] = useState("1");
  const [quantity, setQuantity] = useState("10");
  const [rangeMin, setRangeMin] = useState("8");
  const [rangeMax, setRangeMax] = useState("12");
  const [condition, setCondition] = useState<MaterialCondition>("good");
  const [grade, setGrade] = useState<MaterialGrade>("A");
  const [availableFrom, setAvailableFrom] = useState("");
  const [pricePerT, setPricePerT] = useState("");
  const [reusable, setReusable] = useState(false);
  const [surveyNotes, setSurveyNotes] = useState("");
  const [confidence] = useState("0.85");
  const [showProjectForm, setShowProjectForm] = useState(() => !dataset.projects.some((p) => p.isOwner !== false));
  const [projectName, setProjectName] = useState("");
  const [projectLocation, setProjectLocation] = useState(() => initialProject?.location ?? "");
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [uploadError, setUploadError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [triageApplied, setTriageApplied] = useState(false);
  const [specifications, setSpecifications] = useState<SelectedSpecs>(() => existingDraft?.specifications || {});
  const [specificationBadges, setSpecificationBadges] = useState<string[]>(() => existingDraft?.specificationBadges || []);

  useEffect(() => {
    if (!existingDraft) return;
    if (existingDraft.projectId) setProjectId(existingDraft.projectId);
    if (existingDraft.geo) setProjectGeo(existingDraft.geo);
    if (existingDraft.specifications) setSpecifications(existingDraft.specifications);
    if (existingDraft.specificationBadges) setSpecificationBadges(existingDraft.specificationBadges);
    if (existingDraft.type) {
      if (existingDraft.type in TYPE_LABEL) {
        setType(existingDraft.type as MaterialTypeKey);
      } else {
        setType(CUSTOM_TYPE as MaterialTypeKey);
        setCustomName(existingDraft.name || existingDraft.type);
      }
    }
    if (existingDraft.originalUnit) setUnit(existingDraft.originalUnit);
    if (existingDraft.conversionFactor) setConversionFactor(String(existingDraft.conversionFactor));
    if (existingDraft.originalQuantity != null) setQuantity(String(existingDraft.originalQuantity));
    else if (existingDraft.quantityT != null) setQuantity(String(existingDraft.quantityT));
    if (existingDraft.quantityRangeT?.[0] != null) setRangeMin(String(existingDraft.quantityRangeT[0]));
    if (existingDraft.quantityRangeT?.[1] != null) setRangeMax(String(existingDraft.quantityRangeT[1]));
    if (existingDraft.condition) setCondition(existingDraft.condition);
    if (existingDraft.grade) setGrade(existingDraft.grade);
    if (existingDraft.availableFrom) setAvailableFrom(existingDraft.availableFrom);
    if (existingDraft.pricePerT != null) setPricePerT(String(existingDraft.pricePerT));
    if (existingDraft.reusable != null) setReusable(Boolean(existingDraft.reusable));
    if (existingDraft.surveyNotes) setSurveyNotes(existingDraft.surveyNotes);
    if (existingDraft.evidence?.length) setEvidence(existingDraft.evidence);
    const p = dataset.projects.find(proj => proj.id === existingDraft.projectId);
    if (p) setProjectLocation(p.location);
  }, [existingDraft, dataset.projects]);

  const [createdPassport, setCreatedPassport] = useState<MaterialPassport | null>(null);
  const typeValue = type === CUSTOM_TYPE ? normalizeCustomType(customName) : type;
  const isTonnes = unit.toLowerCase() === 'tonnes' || unit.toLowerCase() === 't';
  const cFactor = isTonnes ? 1 : Number(conversionFactor) || 1;
  const quantityTValue = (Number(quantity) || 0) * cFactor;
  
  const rangeIsValid = Number.isFinite(Number(rangeMin)) && Number.isFinite(Number(rangeMax)) && Number(rangeMin) >= 0 && Number(rangeMax) >= Number(rangeMin) && Number(rangeMin) <= Number(quantity) && Number(rangeMax) >= Number(quantity);
  const estimateRange: [number, number] = rangeIsValid ? [Number(rangeMin) * cFactor, Number(rangeMax) * cFactor] : [quantityTValue, quantityTValue];

  // Step validation helpers - returns error message string if invalid, or null if valid
  const validateStep1 = (): string | null => {
    if (type === CUSTOM_TYPE && normalizeCustomType(customName).length < 2) {
      return "Please enter a material name (at least 2 characters) for your custom material.";
    }
    if (!type) {
      return "Please select a material type.";
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    if (!unit.trim()) {
      return "Please enter a unit of measure (e.g. tonnes, m³, pallets).";
    }
    const q = Number(quantity);
    if (!quantity || !Number.isFinite(q) || q <= 0) {
      return "Please enter a valid quantity greater than zero.";
    }
    return null;
  };

  const validateStep3 = (): string | null => {
    if (showProjectForm || creatingProject) {
      return "Please finish creating and saving your project location.";
    }
    const owned = dataset.projects.filter((p) => p.isOwner !== false);
    const resolvedProjectId = projectId || (existingDraft ? existingDraft.projectId : owned[0]?.id);
    if (!resolvedProjectId) {
      return "Please choose or create a project location for this material.";
    }
    const targetProject = dataset.projects.find((p) => p.id === resolvedProjectId);
    if (targetProject && targetProject.isOwner === false) {
      return "You do not have permission to add materials to this project. Please select or create a project owned by your workspace.";
    }
    return null;
  };

  const validateStep4 = (): string | null => {
    if (evidence.length === 0) {
      return "Please attach at least one photo or document before continuing to Review.";
    }
    return null;
  };

  // Whether a specific step's own requirements are completed
  const isStepComplete = (stepNum: number): boolean => {
    switch (stepNum) {
      case 1:
        return validateStep1() === null;
      case 2:
        return validateStep1() === null && validateStep2() === null;
      case 3:
        return validateStep1() === null && validateStep2() === null && validateStep3() === null;
      case 4:
        return validateStep1() === null && validateStep2() === null && validateStep3() === null && validateStep4() === null;
      case 5:
        return (
          validateStep1() === null &&
          validateStep2() === null &&
          validateStep3() === null &&
          validateStep4() === null
        );
      default:
        return false;
    }
  };

  // Whether a step can be directly accessed (all previous steps are complete)
  const isStepAccessible = (stepNum: number): boolean => {
    for (let s = 1; s < stepNum; s++) {
      if (!isStepComplete(s)) return false;
    }
    return true;
  };

  // Validate all prerequisite steps before navigating to targetStep
  const validateUpToStep = (targetStep: number): { valid: boolean; redirectStep: number; error: string } => {
    if (targetStep >= 2) {
      const err1 = validateStep1();
      if (err1) return { valid: false, redirectStep: 1, error: err1 };
    }
    if (targetStep >= 3) {
      const err2 = validateStep2();
      if (err2) return { valid: false, redirectStep: 2, error: err2 };
    }
    if (targetStep >= 4) {
      const err3 = validateStep3();
      if (err3) return { valid: false, redirectStep: 3, error: err3 };
    }
    if (targetStep >= 5) {
      const err4 = validateStep4();
      if (err4) return { valid: false, redirectStep: 4, error: err4 };
    }
    return { valid: true, redirectStep: targetStep, error: "" };
  };

  // Safe step navigation
  const goToStep = (targetStep: number) => {
    if (targetStep === step) return;

    // Backward navigation is always allowed
    if (targetStep < step) {
      setValidationError("");
      setStep(targetStep);
      return;
    }

    // Forward navigation: validate all steps up to targetStep
    const { valid, redirectStep, error } = validateUpToStep(targetStep);
    if (!valid) {
      setValidationError(error);
      setStep(redirectStep);
      return;
    }

    setValidationError("");
    setStep(targetStep);
  };

  const [uploading, setUploading] = useState(false);
  const handleFiles = async (files: FileList | null) => {
    if (!files || uploading) return;
    setUploadError(""); setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
        if (isOffline) {
          const dataUrl = await fileToDataUrl(file);
          const kind: Evidence["kind"] = file.type.startsWith("image/") ? "site-photo" : "survey-sheet";
          setEvidence((current) => [
            ...current,
            { kind, label: `${file.name} (Basement Offline Photo)`, ref: dataUrl, recordedAt: new Date().toISOString() },
          ]);
          continue;
        }

        try {
          const ref = await uploadFile(file);
          const kind: Evidence["kind"] = file.type.startsWith("image/") ? "site-photo" : "survey-sheet";
          setEvidence((current) => [...current, { kind, label: file.name, ref, recordedAt: new Date().toISOString() }]);
        } catch {
          // Seamless fallback to offline Base64 dataUrl if upload drops
          const dataUrl = await fileToDataUrl(file);
          const kind: Evidence["kind"] = file.type.startsWith("image/") ? "site-photo" : "survey-sheet";
          setEvidence((current) => [
            ...current,
            { kind, label: `${file.name} (Offline Cache)`, ref: dataUrl, recordedAt: new Date().toISOString() },
          ]);
        }
      }
    } catch (cause) { setUploadError(cause instanceof Error ? cause.message : t("backend.uploadFailed")); }
    finally { setUploading(false); }
  };

  const handleCreateProject = async () => {
    if (creatingProject) return;
    if (!projectName.trim() || !projectLocation.trim()) {
      setProjectError(t("projectLocationForm.required"));
      return;
    }
    setCreatingProject(true);
    setProjectError("");
    try {
      const project = await addProjectAction({ name: projectName.trim(), location: projectLocation.trim(), status: "active", ...(projectGeo ? { geo: projectGeo } : {}) });
      if (!project) { setProjectError(t("projectLocationForm.failed")); return; }
      setProjectId(project.id);
      setProjectGeo(project.geo);
      setProjectName("");
      setProjectLocation(project.location);
      setShowProjectForm(false);
    } finally { setCreatingProject(false); }
  };

  const handleQuantityChange = (val: string) => {
    setQuantity(val);
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      setRangeMin(String(Math.round(num * 0.9 * 10) / 10));
      setRangeMax(String(Math.round(num * 1.1 * 10) / 10));
    }
  };

  const handleSave = async (publishStatus: "published" | "draft" = "published", isQuickPublish = false) => {
    if (uploading || isSavingDraft) return;
    const quantityValue = Number(quantity);
    if (publishStatus === "published") {
      if (!Number.isFinite(quantityValue) || quantityValue <= 0) {
        setValidationError("Enter a quantity greater than zero.");
        setStep(2);
        return;
      }
      if (typeValue.length < 2) {
        setValidationError("Enter a material name for the custom material.");
        setStep(1);
        return;
      }
      if (isQuickPublish) {
        if (!pricePerT || !Number.isFinite(Number(pricePerT)) || Number(pricePerT) <= 0) {
          setValidationError("⚡ Quick Publish requires fixed, non-negotiable terms. Please enter a valid Price per tonne (₹). (Optional pricing is only for Standard Passports open to negotiation.)");
          setStep(2);
          return;
        }
        if (!availableFrom || !availableFrom.trim()) {
          setValidationError("⚡ Quick Publish requires fixed terms. Please select an Available From date. (Optional dates are only for Standard Passports open to negotiation.)");
          setStep(2);
          return;
        }
      }
    }
    const owned = dataset.projects.filter((p) => p.isOwner !== false);
    const resolvedProjectId = projectId || (existingDraft ? existingDraft.projectId : owned[0]?.id);
    if (publishStatus === "published" && !resolvedProjectId) {
      setValidationError(isQuickPublish ? "⚡ Quick Publish requires a Project Location. Please choose or create the project location." : "Choose or create the project location for this material.");
      setStep(3);
      return;
    }
    const targetProject = dataset.projects.find((p) => p.id === resolvedProjectId);
    if (targetProject && targetProject.isOwner === false) {
      setValidationError("You do not have permission to add materials to this project. Please select or create a project owned by your workspace.");
      setStep(3);
      return;
    }
    const resolvedGeo = projectGeo || targetProject?.geo;
    setValidationError("");

    const specNote = specificationBadges.length > 0 ? `[AI Specs: ${specificationBadges.join(", ")}]` : "";
    const cleanNotes = surveyNotes.trim();
    const finalNotes = specNote && !cleanNotes.includes("[AI Specs:")
      ? (cleanNotes ? `${cleanNotes} · ${specNote}` : specNote)
      : cleanNotes;

    if (existingDraft) {
      setIsSavingDraft(true);
      try {
        await updateMaterialAction(existingDraft.id, {
          type: typeValue.length >= 2 ? typeValue : existingDraft.type,
          quantityT: Number.isFinite(quantityValue) && quantityValue > 0 ? quantityTValue : existingDraft.quantityT,
          condition,
          grade,
          surveyNotes: finalNotes,
          specifications: Object.keys(specifications).length > 0 ? specifications : undefined,
          specificationBadges: specificationBadges.length > 0 ? specificationBadges : undefined,
          pricePerT: pricePerT !== "" ? Number(pricePerT) : null,
          availableFrom: availableFrom || null,
          reusable,
          allowNegotiation: !isQuickPublish,
          isQuickPublished: Boolean(isQuickPublish),
          ...(resolvedGeo ? { geo: resolvedGeo } : {}),
        });
        const existingRefOrIds = new Set((existingDraft.evidence ?? []).map((e) => e.ref || e.id || e.label));
        for (const ev of evidence) {
          if (!existingRefOrIds.has(ev.ref || ev.id || ev.label)) {
            await addMaterialEvidenceAction(existingDraft.id, ev);
          }
        }
        if (publishStatus === "published") {
          await setMaterialListingStatusAction(existingDraft.id, "published");
          navigate(`/app/materials/${existingDraft.id}`);
        } else {
          navigate("/app/materials");
        }
      } finally {
        setIsSavingDraft(false);
      }
      return;
    }

    setIsSavingDraft(true);
    try {
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      if (isOffline) {
        const targetProject = dataset.projects.find((p) => p.id === resolvedProjectId);
        await offlineStorage.queueOfflineSurvey({
          surveyData: {
            projectId: resolvedProjectId || dataset.projects[0]?.id || "p-offline",
            projectName: targetProject?.name || "Basement Demolition Site",
            projectLocation: targetProject?.location || "Delhi / NCR",
            name: customName.trim() || `${grade === "A" ? "Grade A" : `Grade ${grade}`} ${materialTypeLabel(typeValue)}`,
            type: typeValue.length >= 2 ? typeValue : "concrete",
            quantityT: Number.isFinite(quantityValue) && quantityValue > 0 ? quantityTValue : 1,
            quantityRangeT: estimateRange,
            originalUnit: isTonnes ? undefined : unit,
            originalQuantity: isTonnes ? undefined : Number(quantity) || 1,
            condition,
            grade,
            confidence: parseFloat(confidence) || 0.85,
            surveyNotes: finalNotes || undefined,
            specifications: Object.keys(specifications).length > 0 ? specifications : undefined,
            specificationBadges: specificationBadges.length > 0 ? specificationBadges : undefined,
            reusable,
            availableFrom: availableFrom || null,
            pricePerT: pricePerT !== "" ? Number(pricePerT) : null,
            allowNegotiation: !isQuickPublish,
            isQuickPublished: Boolean(isQuickPublish),
            geo: resolvedGeo,
            listingStatus: publishStatus,
          },
          photos: evidence.map((e, idx) => ({
            id: `photo-${idx}`,
            name: e.label || `Photo ${idx + 1}`,
            type: "image/jpeg",
            sizeBytes: 1024,
            dataUrl: e.ref || "",
            capturedAt: e.recordedAt,
          })),
        });

        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("greenloop:offline-storage-updated"));
        }

        setIsSavingDraft(false);
        navigate("/app/materials?offline_saved=true");
        return;
      }

      const passport = await addMaterialAction({
        projectId: resolvedProjectId || dataset.projects[0]?.id || "",
        type: typeValue.length >= 2 ? typeValue : "concrete",
        quantityT: Number.isFinite(quantityValue) && quantityValue > 0 ? quantityTValue : 1,
        quantityRangeT: estimateRange,
        ...(isTonnes ? {} : {
          originalUnit: unit,
          originalQuantity: Number(quantity) || 1,
          conversionFactor: cFactor,
        }),
        condition,
        grade,
        confidence: parseFloat(confidence) || 0.85,
        surveyNotes: finalNotes || undefined,
        specifications: Object.keys(specifications).length > 0 ? specifications : undefined,
        specificationBadges: specificationBadges.length > 0 ? specificationBadges : undefined,
        evidence,
        ...(reusable ? { reusable: true } : {}),
        ...(availableFrom ? { availableFrom } : {}),
        ...(pricePerT !== "" ? { pricePerT: Number(pricePerT) } : {}),
        allowNegotiation: !isQuickPublish,
        isQuickPublished: Boolean(isQuickPublish),
        ...(resolvedGeo ? { geo: resolvedGeo } : {}),
        listingStatus: publishStatus,
      });
      if (!passport) return;
      if (publishStatus === "draft") {
        navigate("/app/materials?tab=drafts_paused");
      } else {
        setCreatedPassport(passport);
        navigate(`/app/materials/${passport.id}`);
      }
    } finally {
      setIsSavingDraft(false);
    }
  };

  return (
    <div className="relative min-h-screen pb-12">
      <PageMeta title="Add Material | GreenLoop" description="Add construction material from a project and attach supporting photos." />

      <div className="mx-auto max-w-5xl">
        <header className="mb-4">
          {existingDraft && (
            <div className="mb-3 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/90 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-200">
              <div className="flex items-center gap-2">
                <span className="flex size-5 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">i</span>
                <span>
                  Resuming incomplete draft <strong>{existingDraft.id}</strong> ({existingDraft.listingStatus || "draft"}). Edit details and publish without starting over.
                </span>
              </div>
              <span className="rounded-full bg-blue-100 px-2 py-0.5 font-bold text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">Incomplete Draft</span>
            </div>
          )}
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <h1 className="font-archivo text-2xl font-bold tracking-tight text-[#1e3024] dark:text-white sm:text-3xl">Add Material</h1>
            <p className="text-xs font-semibold text-[#597061] dark:text-gray-300">
              Step {step < 6 ? step : 5} of 5 · {step === 1 ? "Choose material" : step === 2 ? "Enter amount" : step === 3 ? "Choose location" : step === 4 ? "Add photos" : step === 5 ? "Review" : "Complete"}
            </p>
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-5 text-[#68756b] dark:text-gray-400">
            Add what you have, how much there is, where it is, and a photo. GreenLoop creates a Material Passport—your material’s digital record.
          </p>

          {/* Priority 1 Process Simplification Mode Switcher */}
          <div className="mt-4 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-50/50 p-2.5 dark:border-emerald-700/40 dark:bg-emerald-950/20 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setListingMode('whatsapp')}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition shadow-xs ${
                  listingMode === 'whatsapp'
                    ? "bg-[#25D366] text-white shadow-md ring-2 ring-[#25D366]/30"
                    : "bg-white text-slate-700 hover:text-black dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <span>💬 WhatsApp AI Bot (Contractor Flow)</span>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold text-white">Recommended</span>
              </button>
              <button
                type="button"
                onClick={() => setListingMode('instant')}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  listingMode === 'instant'
                    ? "bg-emerald-700 text-white shadow-md"
                    : "bg-white text-slate-700 hover:text-black dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <span>⚡ 10-Second Web Lister</span>
              </button>
              <button
                type="button"
                onClick={() => setListingMode('wizard')}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  listingMode === 'wizard'
                    ? "bg-slate-800 text-white shadow-md dark:bg-slate-200 dark:text-slate-900"
                    : "bg-white text-slate-700 hover:text-black dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <span>📋 5-Step Detailed Wizard</span>
              </button>
            </div>
            <span className="hidden lg:inline-block text-[11px] font-medium text-emerald-800 dark:text-emerald-300 pr-2">
              {listingMode === 'whatsapp' 
                ? "Demolition supervisors send 1 WhatsApp text/photo · AI gets live Mandi price & lists"
                : listingMode === 'instant'
                ? "Type 1 line or drop 1 photo · AI auto-drafts specs & live Mandi price"
                : "Full manual survey with tare tickets & weight certificates"}
            </span>
          </div>

          {listingMode === 'whatsapp' && (
            <div className="mb-6">
              <WhatsAppListingSimulator />
            </div>
          )}

          {listingMode === 'instant' && (
            <div className="mb-6">
              <InstantListerCard
                defaultProjectId={requestedProjectId || ownedProjects[0]?.id}
                onPublished={(id) => navigate(`/app/materials/${id}`)}
              />
            </div>
          )}
        </header>

        {listingMode === 'wizard' && (
          <>
            {step < 6 && (
          <nav aria-label="Material passport progress" className="mb-4 rounded-2xl border border-[#e1e5dc] bg-white/90 px-3 py-3 shadow-sm dark:border-white/10 dark:bg-[#17241b] sm:px-6">
            <ol className="flex items-center justify-between gap-1 sm:gap-2">
              {["Material Type", "Details", "Location", "Photos", "Review"].map((label, idx) => {
                const stepNumber = idx + 1;
                const active = step === stepNumber;
                const complete = isStepComplete(stepNumber);
                const canNavigate = stepNumber <= step || isStepAccessible(stepNumber);
                return (
                  <Fragment key={label}>
                    {idx > 0 && (
                      <div
                        className={cn(
                          "hidden sm:block h-0.5 min-w-3 sm:min-w-6 flex-1 rounded-full transition-colors",
                          isStepComplete(idx) ? "bg-[#4b8b67]" : "bg-[#dfe5dc] dark:bg-white/10"
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <li className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => goToStep(stepNumber)}
                        className={cn(
                          "flex items-center gap-1.5 sm:gap-2 text-start transition-opacity hover:opacity-90 focus:outline-none",
                          !canNavigate && "cursor-not-allowed opacity-70"
                        )}
                        title={
                          complete
                            ? `${label} (Completed)`
                            : active
                              ? `${label} (Current Step)`
                              : !canNavigate
                                ? `${label} (Complete previous steps first)`
                                : `Step ${stepNumber}: ${label}`
                        }
                      >
                        <span
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold sm:size-7 sm:text-xs transition-all",
                            active
                              ? "border-[#145b35] bg-[#145b35] text-white shadow-[0_0_0_3px_rgba(20,91,53,.15)]"
                              : complete
                                ? "border-[#4b8b67] bg-[#4b8b67] text-white"
                                : "border-[#d5ddd4] bg-[#f5f7f2] text-[#7a887d] dark:border-white/15 dark:bg-white/5 dark:text-gray-400"
                          )}
                        >
                          {complete ? "✓" : stepNumber}
                        </span>
                        <span
                          className={cn(
                            "whitespace-nowrap text-[10px] font-semibold sm:text-xs transition-colors",
                            active
                              ? "font-bold text-[#1c3424] dark:text-white"
                              : complete
                                ? "text-[#4b805e] dark:text-[#a6c7ad]"
                                : "text-[#879188] dark:text-gray-500"
                          )}
                        >
                          {label}
                        </span>
                      </button>
                    </li>
                  </Fragment>
                );
              })}
            </ol>
          </nav>
        )}

        {/* Global Actionable Validation Notice */}
        {validationError && (
          <div role="alert" className="mb-4 flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50/95 p-4 text-xs text-red-950 shadow-sm dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white shadow">!</span>
            <div className="flex-1">
              <p className="font-bold text-sm text-red-900 dark:text-red-300">Publishing Requirement Notice</p>
              <p className="mt-1 leading-relaxed text-red-800 dark:text-red-200 font-medium">{validationError}</p>
            </div>
            <button
              type="button"
              onClick={() => setValidationError("")}
              className="text-red-600 hover:text-red-800 dark:text-red-400 text-sm font-bold px-1.5 py-0.5 rounded"
              title="Dismiss notice"
            >
              ✕
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div key="choose-material" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="rounded-2xl border border-[#e3e5dc] bg-white p-4 shadow-[0_12px_36px_rgba(31,49,35,.06)] dark:border-white/10 dark:bg-[#17241b] sm:p-6">
              <h2 className="font-archivo text-2xl font-bold tracking-tight text-[#1e3024] dark:text-white">What material do you have?</h2>
              <p className="mt-1 text-sm text-[#68756b] dark:text-gray-400">Choose the material that best matches what you want to list.</p>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4" role="radiogroup" aria-label="Material type">
                {(Object.entries(TYPE_LABEL) as [MaterialTypeKey, string][]).map(([key, label]) => {
                  const media = materialMediaFor(key);
                  const active = type === key;
                  const descriptions: Record<MaterialTypeKey, string> = {
                    concrete: "Broken concrete, RCC, slabs, blocks and more.",
                    brick: "Bricks, blocks and masonry materials.",
                    steel: "Rebar, structural steel and metal components.",
                    timber: "Beams, planks, shuttering wood and components.",
                    plasterboard: "Gypsum boards, drywall and ceiling materials.",
                    glass: "Glass panels, windows and glass waste.",
                  };
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setType(key)}
                      className={cn(
                        "group relative overflow-hidden rounded-2xl border text-start shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#37794e]",
                        active ? "border-[#24643d] ring-2 ring-[#24643d] dark:border-[#8fc69c] dark:ring-[#8fc69c]" : "border-[#e2e5dd] hover:border-[#76a782] dark:border-white/10",
                      )}
                    >
                      <span className="relative block h-[118px] w-full overflow-hidden sm:h-[132px]">
                        <img src={media.src} alt={media.alt} loading="lazy" className={cn("size-full object-cover transition-transform duration-500", active ? "scale-105" : "group-hover:scale-105")} />
                        <span className="absolute inset-0 bg-gradient-to-t from-[#101d14]/90 via-[#101d14]/15 to-transparent" aria-hidden="true" />
                        <span className="absolute inset-x-3 bottom-2.5 text-white">
                          <span className="block font-archivo text-sm font-bold">{label}</span>
                          <span className="mt-0.5 block line-clamp-2 text-[10px] leading-3.5 text-white/85">{descriptions[key]}</span>
                        </span>
                        {active && <span className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-[#267448] text-xs font-bold text-white shadow" aria-hidden="true">✓</span>}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  role="radio"
                  aria-checked={type === CUSTOM_TYPE}
                  onClick={() => setType(CUSTOM_TYPE)}
                  className={cn(
                    "group relative col-span-2 overflow-hidden rounded-2xl border text-start shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#37794e] sm:col-span-3",
                    type === CUSTOM_TYPE ? "border-[#24643d] ring-2 ring-[#24643d] dark:border-[#8fc69c] dark:ring-[#8fc69c]" : "border-[#e2e5dd] hover:border-[#76a782] dark:border-white/10",
                  )}
                >
                  <span className="relative block h-[92px] w-full overflow-hidden sm:h-[100px]">
                    <img src={materialMediaFor("custom").src} alt="Other construction materials" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    <span className="absolute inset-0 bg-gradient-to-r from-[#101d14]/90 via-[#101d14]/55 to-transparent" aria-hidden="true" />
                    <span className="absolute inset-y-0 start-4 flex max-w-[75%] flex-col justify-center text-white">
                      <span className="font-archivo text-sm font-bold">Other / Custom</span>
                      <span className="mt-1 text-[10px] text-white/85">Other construction materials not listed above.</span>
                    </span>
                    {type === CUSTOM_TYPE && <span className="absolute right-3 top-3 flex size-6 items-center justify-center rounded-full border-2 border-white bg-[#267448] text-xs font-bold text-white shadow" aria-hidden="true">✓</span>}
                  </span>
                </button>
              </div>
              {type === CUSTOM_TYPE && (
                <div className="mt-4 rounded-xl border border-[#dce7da] bg-[#f2f7ef] p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <label htmlFor="custom-material-name" className="block text-sm font-semibold text-ink-800 dark:text-gray-200">Material name</label>
                  <input
                    id="custom-material-name"
                    type="text"
                    value={customName}
                    onChange={(event) => setCustomName(event.target.value)}
                    placeholder="Enter material name, e.g. roof tiles, copper wire"
                    required
                    className="mt-2 block w-full rounded-xl border border-[#d7ded5] bg-white p-3 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white"
                  />
                  <p className="mt-2 text-xs text-steel-500 dark:text-gray-400">Your custom material becomes a real GreenLoop material — usable in inventory, requests, offers, matching and pricing.</p>
                </div>
              )}

              {/* Dynamic AI Material Specification Question Chips (Zero Hardcoding) */}
              <div className="mt-5">
                <DynamicMaterialSpecQuestionChips
                  materialInput={type === CUSTOM_TYPE ? (customName.trim() || "Salvaged Material") : type}
                  selectedSpecs={specifications}
                  onSelectionChange={(specs, badges) => {
                    setSpecifications(specs);
                    setSpecificationBadges(badges.map((b) => b.badgeText));
                  }}
                />

                {/* Direct Reuse vs Downcycling Superpower Tier Badge */}
                <AssetReuseTierBadge
                  material={{
                    type: type === CUSTOM_TYPE ? (customName.trim() || "Salvaged Material") : type,
                    name: customName.trim() || type,
                    specifications,
                  }}
                  showSlogan
                  showValueBenchmark
                  className="mt-3.5"
                />
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  id="step1-continue-btn"
                  onClick={() => goToStep(2)}
                  className="min-h-10 rounded-xl bg-[#164b2d] px-7 py-2.5 font-semibold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#2d7047]"
                >
                  Continue <span aria-hidden="true">→</span>
                </button>
              </div>
            </motion.div>
          )}
          {step === 3 && (
            <motion.div key="choose-location" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="rounded-2xl border border-[#e3e5dc] bg-white p-4 shadow-[0_12px_36px_rgba(31,49,35,.06)] dark:border-white/10 dark:bg-[#17241b] sm:p-6">
              <h2 className="font-archivo text-2xl font-bold tracking-tight text-[#1e3024] dark:text-white">Where is the material?</h2>
              <p className="mt-1 text-sm text-[#68756b] dark:text-gray-400">Choose the project and confirm the material’s location.</p>
              <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(330px,1.2fr)]">
                <div className="rounded-2xl border border-[#e2e7df] bg-[#f8f9f6] p-3.5 dark:border-white/10 dark:bg-white/[0.025] sm:p-4">
                  <AddressLocation
                    label="Project location"
                    address={projectLocation}
                    onAddressChange={value => { setProjectLocation(value); setProjectGeo(undefined); }}
                    geo={projectGeo}
                    onGeoChange={setProjectGeo}
                    sources={[...dataset.projects.map((project) => project.location), ...dataset.demands.map((demand) => demand.location)]}
                    placeholder="Search project address…"
                    showMapPreview={false}
                  />
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#536559] dark:text-gray-300">Project</p>
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Required</span>
                    </div>
                    <p className="text-[11px] text-[#55705d] dark:text-[#a0cfae]">
                      ✓ Site location and coordinates automatically sync from the selected project profile.
                    </p>
                    {ownedProjects.length > 0 ? (
                      ownedProjects.map(p => (
                        <label key={p.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-all hover:border-[#75a682]", projectId === p.id ? "border-[#6d9a73] bg-[#e9f2e7] dark:bg-[#203a28]" : "border-[#e2e7df] bg-white dark:border-white/10 dark:bg-[#17241b]")}>
                          <input type="radio" name="project" value={p.id} checked={projectId === p.id} onChange={() => { setProjectId(p.id); setProjectGeo(p.geo); setProjectLocation(p.location); }} className="size-4 accent-[#24643d]" />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-[#243229] dark:text-white">{p.name}</span>
                            <span className="block truncate text-[10px] text-[#748078] dark:text-gray-400">{p.location} · {p.status}</span>
                          </span>
                        </label>
                      ))
                    ) : (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-800/40 dark:bg-amber-950/30 dark:text-amber-200">
                        No projects registered for your organization yet. Create a project below to register materials.
                      </div>
                    )}
                    {showProjectForm ? (
                      <div className="grid gap-3 rounded-xl border border-[#dce7da] bg-white p-3 dark:border-white/10 dark:bg-[#17241b]">
                        <label className="text-xs font-medium text-[#536559] dark:text-gray-300">{t("projectLocationForm.name")}<input value={projectName} maxLength={250} disabled={creatingProject} onChange={(event) => setProjectName(event.target.value)} placeholder={t("projectLocationForm.name")} className="mt-1 h-10 w-full rounded-xl border border-[#d7ded5] bg-white px-3 text-sm dark:border-steel-700 dark:bg-black dark:text-white" /></label>
                        <label className="text-xs font-medium text-[#536559] dark:text-gray-300">{t("projectLocationForm.location")}<input value={projectLocation} maxLength={250} disabled={creatingProject} onChange={event => { setProjectLocation(event.target.value); setProjectGeo(undefined); setProjectError(""); }} placeholder={t("projectLocationForm.placeholder")} className="mt-1 h-10 w-full rounded-xl border border-[#d7ded5] bg-white px-3 text-sm dark:border-steel-700 dark:bg-black dark:text-white" /></label>
                        <p className="text-xs text-[#748078] dark:text-gray-400">{t("projectLocationForm.hint")}</p>
                        {projectError && <p role="alert" className="text-sm text-error-600 dark:text-error-300">{projectError}</p>}
                        <div className="flex gap-2">
                          <button type="button" onClick={handleCreateProject} disabled={creatingProject || !projectName.trim() || !projectLocation.trim()} className="min-h-9 rounded-lg bg-[#24643d] px-4 text-xs font-semibold text-white transition hover:bg-[#174b2d] disabled:opacity-50">{t(creatingProject ? "projectLocationForm.creating" : "projectLocationForm.create")}</button>
                          {ownedProjects.length > 0 && <button type="button" disabled={creatingProject} onClick={() => setShowProjectForm(false)} className="min-h-9 rounded-lg px-3 text-xs font-semibold text-[#536559] dark:text-gray-300">Cancel</button>}
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setShowProjectForm(true)} className="flex min-h-10 w-full items-center gap-2 rounded-xl border border-dashed border-[#cbd8c9] px-3 text-start text-xs font-semibold text-[#315f3d] transition hover:bg-[#f2f7ef] dark:border-white/15 dark:text-[#a6c7ad]">
                        <span className="flex size-5 items-center justify-center rounded-full border border-current">+</span>
                        Create a project
                      </button>
                    )}
                  </div>
                </div>
                <div className="lg:sticky lg:top-4">
                  <InteractiveLocationMap
                    geo={projectGeo}
                    address={projectLocation}
                    onLocationChange={(newGeo, newAddress) => {
                      setProjectGeo(newGeo);
                      if (newAddress) setProjectLocation(newAddress);
                    }}
                    onClearGeo={() => setProjectGeo(undefined)}
                    height="270px"
                    autoDetectOnMount={true}
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => goToStep(2)} className="min-h-10 rounded-xl px-4 font-semibold text-[#536559] transition hover:bg-[#eff3ec] dark:text-gray-300 dark:hover:bg-white/5">Back</button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSave("draft")}
                    disabled={isSavingDraft}
                    className="min-h-10 rounded-xl border border-[#cbd5cb] px-4 py-2 text-xs font-semibold text-[#3b5443] transition hover:bg-[#edf3eb] dark:border-steel-700 dark:text-gray-300 dark:hover:bg-white/5"
                  >
                    {isSavingDraft ? "Saving…" : "Save as Draft"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave("published", true)}
                    disabled={!projectId || creatingProject || showProjectForm || isSavingDraft}
                    className="min-h-10 rounded-xl border border-[#24643d] px-5 py-2 text-xs font-bold text-[#164b2d] transition hover:bg-[#f2f7f0] disabled:opacity-50 dark:border-[#8fc69c] dark:text-[#a5d8b1] dark:hover:bg-white/5"
                    title="Publish immediately with non-negotiable fixed price & quantity"
                  >
                    ⚡ Quick Publish (Fixed Terms)
                  </button>
                  <button type="button" onClick={() => goToStep(4)} disabled={!projectId || creatingProject || showProjectForm} className="min-h-10 rounded-xl bg-[#164b2d] px-7 py-2.5 font-semibold text-white shadow-sm transition hover:bg-[#22633e] disabled:opacity-50 dark:bg-[#2d7047]">Continue <span aria-hidden="true">→</span></button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="step2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="rounded-2xl border border-[#e3e5dc] bg-white p-4 shadow-[0_12px_36px_rgba(31,49,35,.06)] dark:border-white/10 dark:bg-[#17241b] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-archivo text-2xl font-bold tracking-tight text-[#1e3024] dark:text-white">Material Details &amp; Commercial Terms</h2>
                  <p className="mt-1 text-sm text-[#68756b] dark:text-gray-400">Specify quantity, pricing, condition, and availability for your material.</p>
                </div>
              </div>

              {/* Explanatory banner distinguishing Quick Publish vs Create Material Passport */}
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <p className="font-bold text-[11px] uppercase tracking-wider text-emerald-900 dark:text-[#8fe0a4]">Publishing Modes Explained</p>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2 text-xs leading-relaxed">
                  <div className="rounded-xl border border-emerald-200/90 bg-white/90 p-3 shadow-2xs dark:border-emerald-800/60 dark:bg-[#132219]">
                    <div className="flex items-center gap-1.5 font-bold text-[#164b2d] dark:text-[#8fe0a4]">
                      <span>⚡ 1. Quick Publish</span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">Fixed Terms</span>
                    </div>
                    <p className="mt-1 text-steel-700 dark:text-steel-300">
                      <strong>All fields mandatory:</strong> Price/tonne, Available Date, Quantity, and Project Location. Once published, receivers <strong>have NO option to negotiate</strong>. Orders are placed directly at your stated price and quantity.
                    </p>
                  </div>
                  <div className="rounded-xl border border-steel-200 bg-white/90 p-3 shadow-2xs dark:border-steel-700 dark:bg-[#132219]">
                    <div className="flex items-center gap-1.5 font-bold text-ink-900 dark:text-white">
                      <span>📋 2. Create Material Passport</span>
                      <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[9px] font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">Open to Negotiation</span>
                    </div>
                    <p className="mt-1 text-steel-700 dark:text-steel-300">
                      Pricing and dates remain <strong>optional</strong>. Continue all 5 steps to add site photos &amp; survey proof. Receivers <strong>can propose counter-terms</strong> and negotiate price, staged dates, and quantity.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {/* Selected Material Summary Card */}
                <div className="sm:col-span-2 flex items-center gap-3 rounded-2xl border border-[#e0e7dc] bg-[#f5f7f2] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <img src={materialMediaFor(typeValue).src} alt={materialMediaFor(typeValue).alt} className="size-14 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#79877c] dark:text-gray-400">Selected material</p>
                    <p className="truncate font-archivo text-base font-bold text-[#243229] dark:text-white">{materialTypeLabel(typeValue) || "Custom material"}</p>
                  </div>
                  <button type="button" onClick={() => goToStep(1)} className="min-h-9 rounded-lg border border-[#b8c9b9] bg-white px-4 text-xs font-semibold text-[#315f3d] transition hover:bg-[#edf4e9] dark:border-white/15 dark:bg-[#17241b] dark:text-[#b9d9bf]">Change</button>
                </div>

                {/* Amount / Unit fields */}
                <div className="rounded-2xl border border-[#e4e8df] bg-[#f8f9f6] p-3.5 dark:border-white/10 dark:bg-white/[0.025]">
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#536559] dark:text-gray-300">
                    <span>Unit of measure</span>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Required</span>
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={e => {
                      setUnit(e.target.value);
                      if (e.target.value.toLowerCase() === 'tonnes' || e.target.value.toLowerCase() === 't') setConversionFactor("1");
                    }}
                    className="h-10 w-full rounded-xl border border-[#d7ded5] bg-white px-3 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white"
                    placeholder="tonnes, m3, pallets..."
                  />
                </div>

                <div className="rounded-2xl border border-[#e4e8df] bg-[#f8f9f6] p-3.5 dark:border-white/10 dark:bg-white/[0.025]">
                  <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#536559] dark:text-gray-300">
                    <span>Quantity ({unit || "tonnes"})</span>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Required</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quantity}
                    onChange={e => handleQuantityChange(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#d7ded5] bg-white px-3 text-sm font-semibold outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white"
                    placeholder="e.g. 10"
                  />
                  {Number(quantity) > 0 && (
                    <div className="mt-2 flex items-center justify-between rounded-xl bg-amber-500/10 px-3 py-1.5 text-xs text-amber-900 border border-amber-500/20 dark:bg-amber-950/30 dark:border-amber-900/40 dark:text-amber-200">
                      <div className="flex items-center gap-1.5 font-medium">
                        <span>🚚 Vehicle Sizing:</span>
                        <span className="font-bold">{recommendTransportForWeight(Number(quantity)).primary}</span>
                      </div>
                      <span className="text-[10px] text-amber-800/80 dark:text-amber-400">
                        (~{quantity} tonnes)
                      </span>
                    </div>
                  )}
                </div>

                {/* Commercial Specifications & Availability Card */}
                <div className="sm:col-span-2 rounded-2xl border border-steel-200 bg-white p-4 dark:border-white/10 dark:bg-[#1a2b21]/40">
                  <h3 className="font-archivo text-sm font-bold text-[#1e3024] dark:text-white flex items-center gap-2">
                    <span>Commercial Terms &amp; Availability</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-[#68756b] dark:text-gray-400">
                    Set your asking price and delivery timeline. These terms become locked and non-negotiable for Quick Publish.
                  </p>

                  <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
                    {/* Price per Tonne */}
                    <div className={cn(
                      "rounded-xl border p-3 transition-colors",
                      validationError.includes("Price per tonne")
                        ? "border-red-400 bg-red-50/50 dark:border-red-800 dark:bg-red-950/30"
                        : "border-[#e2e7df] bg-[#f8f9f6] dark:border-white/10 dark:bg-white/[0.02]"
                    )}>
                      <label className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-[#536559] dark:text-gray-300">
                        <span>Price per tonne (₹)</span>
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/80 dark:text-amber-200">
                          Mandatory for ⚡ Quick Publish
                        </span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="100"
                        value={pricePerT}
                        onChange={(event) => setPricePerT(event.target.value)}
                        placeholder="e.g. 4500"
                        className="h-10 w-full rounded-xl border border-[#d7ded5] bg-white px-3 text-sm font-semibold outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white"
                      />
                      <p className="mt-1.5 text-[11px] text-[#718075] dark:text-gray-400">
                        Fixed selling price. (Optional only if creating a standard passport open to negotiation).
                      </p>
                    </div>

                    {/* Available From Date */}
                    <div className={cn(
                      "rounded-xl border p-3 transition-colors",
                      validationError.includes("Available From date")
                        ? "border-red-400 bg-red-50/50 dark:border-red-800 dark:bg-red-950/30"
                        : "border-[#e2e7df] bg-[#f8f9f6] dark:border-white/10 dark:bg-white/[0.02]"
                    )}>
                      <label className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-[#536559] dark:text-gray-300">
                        <span>Available From Date</span>
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/80 dark:text-amber-200">
                          Mandatory for ⚡ Quick Publish
                        </span>
                      </label>
                      <input
                        type="date"
                        value={availableFrom}
                        onChange={(event) => setAvailableFrom(event.target.value)}
                        className="h-10 w-full rounded-xl border border-[#d7ded5] bg-white px-3 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white"
                      />
                      <p className="mt-1.5 text-[11px] text-[#718075] dark:text-gray-400">
                        Date when material is ready for receiver intake or transport dispatch.
                      </p>
                    </div>

                    {/* Condition */}
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#536559] dark:text-gray-300">Physical Condition</label>
                      <select value={condition} onChange={e => setCondition(e.target.value as MaterialCondition)} className="h-10 w-full rounded-xl border border-[#d7ded5] bg-[#f8f9f6] px-3 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white">
                        <option value="good">Good (Clean, sorted, ready for direct reuse or recycling)</option>
                        <option value="fair">Fair (Minor rubble or mixed fragments present)</option>
                        <option value="poor">Poor (Heavy commingling, needs pre-sorting)</option>
                      </select>
                    </div>

                    {/* Grade */}
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#536559] dark:text-gray-300">Quality Grade</label>
                      <select value={grade} onChange={e => setGrade(e.target.value as MaterialGrade)} className="h-10 w-full rounded-xl border border-[#d7ded5] bg-[#f8f9f6] px-3 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white">
                        <option value="A">Grade A (High purity structural grade)</option>
                        <option value="B">Grade B (Standard commercial grade)</option>
                        <option value="C">Grade C (Sub-base or low-specification grade)</option>
                      </select>
                    </div>

                    {/* Reusable Asset Toggle */}
                    <div className="sm:col-span-2 rounded-xl border border-[#d6e5d8] bg-[#f4f9f5] p-3 dark:border-steel-800 dark:bg-white/[0.02]">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={reusable}
                          onChange={(e) => setReusable(e.target.checked)}
                          className="size-4 accent-[#164b2d] rounded"
                        />
                        <span className="text-xs font-semibold text-[#1e3b26] dark:text-gray-200">
                          Designate as Reusable Asset
                          <span className="block text-[11px] font-normal text-[#586b5c] dark:text-gray-400">
                            Select if the material consists of intact, salvaged components suitable for direct circular reuse without downcycling (e.g. whole bricks, structural timber, steel beams, rebar).
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Dynamic AI Material Specification Question Chips in Step 2 */}
                <div className="sm:col-span-2">
                  <DynamicMaterialSpecQuestionChips
                    materialInput={type === CUSTOM_TYPE ? (customName.trim() || "Salvaged Material") : type}
                    selectedSpecs={specifications}
                    onSelectionChange={(specs, badges) => {
                      setSpecifications(specs);
                      setSpecificationBadges(badges.map((b) => b.badgeText));
                    }}
                  />

                  {/* Direct Reuse vs Downcycling Tier Preview */}
                  <AssetReuseTierBadge
                    material={{
                      type: type === CUSTOM_TYPE ? (customName.trim() || "Salvaged Material") : type,
                      name: customName.trim() || type,
                      specifications,
                    }}
                    showSlogan
                    showValueBenchmark
                    className="mt-3"
                  />
                </div>

                {/* Supplementary Survey Details (Collapsible) */}
                <details className="sm:col-span-2 rounded-xl border border-[#e2e7df] bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                  <summary className="cursor-pointer text-xs font-semibold text-[#35443a] dark:text-gray-200">
                    Additional details: estimate range and survey notes
                  </summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#536559] dark:text-gray-300">Estimate range · minimum ({unit})</label>
                      <input type="number" value={rangeMin} onChange={e => setRangeMin(e.target.value)} className="h-10 w-full rounded-xl border border-[#d7ded5] bg-[#f8f9f6] px-3 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#536559] dark:text-gray-300">Estimate range · maximum ({unit})</label>
                      <input type="number" value={rangeMax} onChange={e => setRangeMax(e.target.value)} className="h-10 w-full rounded-xl border border-[#d7ded5] bg-[#f8f9f6] px-3 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="survey-notes" className="mb-1.5 block text-xs font-semibold text-[#536559] dark:text-gray-300">Survey notes</label>
                      <textarea id="survey-notes" value={surveyNotes} onChange={(event) => setSurveyNotes(event.target.value)} rows={3} placeholder="Site accessibility, extraction notes, contamination tests..." className="w-full rounded-xl border border-[#d7ded5] bg-[#f8f9f6] px-3 py-2 text-sm outline-none transition focus:border-[#4f8b60] focus:ring-2 focus:ring-[#4f8b60]/15 dark:border-steel-700 dark:bg-black dark:text-white" />
                    </div>
                  </div>
                </details>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => goToStep(1)} className="min-h-10 rounded-xl px-4 font-semibold text-[#536559] transition hover:bg-[#eff3ec] dark:text-gray-300 dark:hover:bg-white/5">Back</button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSave("draft")}
                    disabled={isSavingDraft}
                    className="min-h-10 rounded-xl border border-[#cbd5cb] px-4 py-2 text-xs font-semibold text-[#3b5443] transition hover:bg-[#edf3eb] dark:border-steel-700 dark:text-gray-300 dark:hover:bg-white/5"
                  >
                    {isSavingDraft ? "Saving…" : "Save as Draft"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave("published", true)}
                    disabled={isSavingDraft}
                    className="min-h-10 rounded-xl border border-[#24643d] bg-white px-5 py-2 text-xs font-bold text-[#164b2d] shadow-sm transition hover:bg-[#f2f7f0] dark:border-[#8fc69c] dark:bg-transparent dark:text-[#a5d8b1] dark:hover:bg-white/5"
                    title="Publish immediately with non-negotiable fixed price & quantity (mandatory details required)"
                  >
                    ⚡ Quick Publish (Fixed Terms)
                  </button>
                  <button type="button" onClick={() => goToStep(3)} className="min-h-10 rounded-xl bg-[#164b2d] px-7 py-2.5 font-semibold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#2d7047]">Continue to Location (Step 3) <span aria-hidden="true">→</span></button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div key="add-photos" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="rounded-2xl border border-[#e3e5dc] bg-white p-4 shadow-[0_12px_36px_rgba(31,49,35,.06)] dark:border-white/10 dark:bg-[#17241b] sm:p-6">
              <h2 className="font-archivo text-2xl font-bold tracking-tight text-[#1e3024] dark:text-white">Add photos</h2>
              <p className="mt-1 text-sm text-[#68756b] dark:text-gray-400">Photos help providers and receivers understand what the material looks like.</p>

              <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(220px,.8fr)]">
                <div className="flex min-h-[210px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#bdcdbd] bg-[#f7f9f5] px-4 py-5 text-center transition focus-within:ring-2 focus-within:ring-[#4f8b60]/25 focus-within:ring-offset-2 dark:border-white/15 dark:bg-white/[0.025] dark:focus-within:ring-offset-[#17241b]">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-[#e3f0e2] text-[#2d7546] dark:bg-[#203a28] dark:text-[#a6c7ad]" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" className="size-6" stroke="currentColor" strokeWidth="1.7"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <p className="mt-3 font-archivo text-sm font-bold text-[#263b2c] dark:text-white">Add photos or documents</p>
                  <p className="mt-1 text-xs text-[#748078] dark:text-gray-400">Choose images or PDF evidence from your device.</p>
                  <input id="material-evidence-files" type="file" disabled={uploading} multiple accept="image/png,image/jpeg,image/webp,.pdf" onChange={(event) => handleFiles(event.target.files)} className="sr-only" />
                  <label htmlFor="material-evidence-files" className={cn("mt-3 inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-[#164b2d] px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#22633e]", uploading && "pointer-events-none opacity-50")}>
                    {uploading ? t("backend.uploadingEvidence") : "Choose files"}
                  </label>
                  <p className="mt-2 text-[10px] text-[#879188] dark:text-gray-500">{t("backend.uploadLimits")}</p>
                  {uploading && <p role="status" className="sr-only">{t("backend.uploadingEvidence")}</p>}
                  {uploadError && <p role="alert" className="mt-2 text-xs text-error-500">{uploadError}</p>}
                  {evidence.length === 0 && <p className="mt-1 text-[10px] text-[#879188]">No evidence attached yet.</p>}
                </div>
                <aside className="rounded-2xl border border-[#e2e7df] bg-[#f6f8f3] p-4 dark:border-white/10 dark:bg-white/[0.025]">
                  <h3 className="font-archivo text-sm font-bold text-[#263b2c] dark:text-white">Tips for good photos</h3>
                  <ul className="mt-3 space-y-2.5 text-xs text-[#536559] dark:text-gray-300">
                    {["Show the material clearly", "Include multiple angles", "Show scale if possible", "Avoid blurred or dark images"].map((tip) => (
                      <li key={tip} className="flex items-center gap-2">
                        <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-[#dff0df] text-[10px] font-bold text-[#287244] dark:bg-[#203a28] dark:text-[#a6c7ad]" aria-hidden="true">✓</span>
                        {tip}
                      </li>
                    ))}
                  </ul>
                </aside>
              </div>

              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="text-xs font-bold text-[#35443a] dark:text-gray-200">Preview</h3>
                  {evidence.length > 0 && (
                    <label htmlFor="material-evidence-files" className={cn("cursor-pointer text-xs font-semibold text-[#37794e] underline underline-offset-2 dark:text-[#a6c7ad]", uploading && "pointer-events-none opacity-50")}>
                      + Add more
                    </label>
                  )}
                </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {evidence.map((ev, idx) => (
                  <div key={idx} className="group relative overflow-hidden rounded-xl border border-[#e2e7df] bg-white dark:border-white/10 dark:bg-[#17241b]">
                    {ev.kind === "site-photo" && ev.ref ? (
                      <div className="relative h-28 w-full bg-[#eef1eb] dark:bg-steel-900">
                        <img src={ev.ref} alt={ev.label} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      </div>
                    ) : (
                      <div className="flex h-28 w-full items-center justify-center bg-[#f4f6f2] dark:bg-steel-900/50">
                        <svg className="size-8 text-steel-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                    )}
                    <div className={cn("p-2.5", ev.kind === "site-photo" ? "text-[#263b2c] dark:text-white" : "text-ink-900 dark:text-white")}>
                      <div className="flex items-start justify-between gap-1">
                        <p className="truncate text-[11px] font-bold">{ev.label}</p>
                        <button
                          type="button"
                          onClick={() => setEvidence(prev => prev.filter((_, i) => i !== idx))}
                          className="text-xs text-red-500 hover:text-red-700 dark:text-red-400 font-bold px-1"
                          title="Remove attachment"
                        >
                          ×
                        </button>
                      </div>
                      <p className="mt-0.5 flex items-center justify-between text-[9px] text-[#748078] dark:text-gray-400">
                        <span>{ev.kind}</span>
                        <span className="text-loop-400 font-medium">Attached</span>
                      </p>
                    </div>
                  </div>
                ))}
                {evidence.length > 0 && (
                  <label htmlFor="material-evidence-files" className={cn("flex min-h-[150px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#cbd8c9] bg-[#fafbf9] text-[#68756b] transition hover:border-[#7aa584] hover:bg-[#f2f7ef] dark:border-white/15 dark:bg-white/[0.02] dark:text-gray-300 dark:hover:bg-white/[0.05]", uploading && "pointer-events-none opacity-50")}>
                    <span className="flex size-8 items-center justify-center rounded-full border border-[#d8e2d6] bg-white text-lg dark:border-white/10 dark:bg-[#17241b]" aria-hidden="true">+</span>
                    <span className="mt-2 text-[10px] font-semibold">Add more</span>
                  </label>
                )}
              </div>
              </div>

              {/* AI Photo-to-Tonnage & Vehicle Sizing Triage */}
              {evidence.some((ev) => ev.kind === "site-photo") && (
                <div className="mt-5">
                  <PhotoVolumeTriageCard
                    materialType={typeValue}
                    filename={evidence.find((ev) => ev.kind === "site-photo")?.label}
                    onApplyEstimate={(recT, minT, maxT) => {
                      setQuantity(String(recT));
                      setRangeMin(String(minT));
                      setRangeMax(String(maxT));
                      setUnit("tonnes");
                      setConversionFactor("1");
                      setTriageApplied(true);
                    }}
                  />
                  {triageApplied && (
                    <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
                      <span>✓ Applied ~{quantity} tonnes (range {rangeMin}–{rangeMax}t) to listing details (Step 2).</span>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => goToStep(3)} className="min-h-10 rounded-xl px-4 font-semibold text-[#536559] transition hover:bg-[#eff3ec] dark:text-gray-300 dark:hover:bg-white/5">Back</button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSave("draft")}
                    disabled={isSavingDraft}
                    className="min-h-10 rounded-xl border border-[#cbd5cb] px-4 py-2 text-xs font-semibold text-[#3b5443] transition hover:bg-[#edf3eb] dark:border-steel-700 dark:text-gray-300 dark:hover:bg-white/5"
                  >
                    {isSavingDraft ? "Saving…" : "Save as Draft"}
                  </button>
                  <button type="button" onClick={() => goToStep(5)} disabled={evidence.length === 0} className="min-h-10 rounded-xl bg-[#164b2d] px-7 py-2.5 font-semibold text-white shadow-sm transition hover:bg-[#22633e] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2d7047]">Continue <span aria-hidden="true">→</span></button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 5 && (
            <motion.div key="review-material" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="rounded-2xl border border-[#e3e5dc] bg-white p-4 shadow-[0_12px_36px_rgba(31,49,35,.06)] dark:border-white/10 dark:bg-[#17241b] sm:p-6">
              <h2 className="font-archivo text-2xl font-bold tracking-tight text-[#1e3024] dark:text-white">Review &amp; Create Passport</h2>
              <p className="mt-1 text-sm text-[#68756b] dark:text-gray-400">Check the details before creating the material passport.</p>

              <div className="mt-5 grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
                <div className="overflow-hidden rounded-2xl border border-[#e2e7df] bg-[#f5f7f2] dark:border-white/10 dark:bg-white/[0.03]">
                  <img src={materialMediaFor(typeValue).src} alt={materialMediaFor(typeValue).alt} className="h-40 w-full object-cover sm:h-48" />
                  <div className="p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#79877c]">Material</p>
                    <p className="mt-0.5 font-archivo text-sm font-bold text-[#243229] dark:text-white">{materialTypeLabel(typeValue) || "Custom material"}</p>
                    <p className="mt-1 text-xs text-[#68756b] dark:text-gray-400">Grade {grade} · {condition}</p>
                  </div>
                </div>

                <dl className="grid content-start grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025]">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Project</dt>
                    <dd className="mt-1 text-sm font-bold text-[#243229] dark:text-white">{dataset.projects.find(p => p.id === projectId)?.name || "Not assigned"}</dd>
                  </div>
                  <div className="rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025]">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Quantity</dt>
                    <dd className="mt-1 text-sm font-bold text-[#243229] dark:text-white">{isTonnes ? `${quantity} t` : `${quantity} ${unit} (${quantityTValue.toFixed(1)} t)`}</dd>
                  </div>
                  <div className="rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025]">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Location</dt>
                    <dd className="mt-1 text-sm font-bold text-[#243229] dark:text-white">{projectLocation || "Not specified"}</dd>
                    {projectGeo && <dd className="mt-1 text-[10px] text-[#748078] dark:text-gray-400">Pinned on map</dd>}
                  </div>
                  <div className="rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025]">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Availability</dt>
                    <dd className="mt-1 text-sm font-bold text-[#243229] dark:text-white">{availableFrom || "Not specified"}</dd>
                  </div>
                  {pricePerT !== "" && <div className="rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025]"><dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Price / tonne</dt><dd className="mt-1 text-sm font-bold text-[#243229] dark:text-white">₹{Number(pricePerT).toLocaleString("en-IN")}</dd></div>}
                  <div className="rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025]">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Estimate range</dt>
                    <dd className="mt-1 text-sm font-bold text-[#243229] dark:text-white">{estimateRange[0].toFixed(1)}–{estimateRange[1].toFixed(1)} t</dd>
                  </div>
                  <div className="rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025]">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Photos &amp; evidence</dt>
                    <dd className="mt-1 text-sm font-bold text-[#243229] dark:text-white">{evidence.length} attachments</dd>
                  </div>
                  <div className="rounded-xl border border-[#d7e6d4] bg-[#eff6ec] p-3 dark:border-white/10 dark:bg-[#203a28]">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#5d8064] dark:text-[#a6c7ad]">Status</dt>
                    <dd className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-[#28613c] dark:text-white"><span className="size-1.5 rounded-full bg-[#4c9a5e]" />Ready to create</dd>
                  </div>
                  {reusable && (
                    <div className="rounded-xl border border-[#d7e6d4] bg-[#eff6ec] p-3 dark:border-white/10 dark:bg-[#203a28]">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#5d8064] dark:text-[#a6c7ad]">Asset Type</dt>
                      <dd className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-[#28613c] dark:text-white">♻ Reusable Asset</dd>
                    </div>
                  )}
                  {specificationBadges.length > 0 && (
                    <div className="col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20 sm:col-span-3">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                        AI Verified Specifications (Zero Hardcoding)
                      </dt>
                      <dd className="mt-1.5 flex flex-wrap gap-1.5">
                        {specificationBadges.map((badge, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-xs font-bold text-emerald-900 shadow-2xs dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200"
                          >
                            <span>🏷️</span>
                            <span>{badge}</span>
                          </span>
                        ))}
                      </dd>
                    </div>
                  )}
                  {surveyNotes.trim() && <div className="col-span-2 rounded-xl border border-[#e2e7df] bg-[#f8f9f6] p-3 dark:border-white/10 dark:bg-white/[0.025] sm:col-span-3"><dt className="text-[10px] font-semibold uppercase tracking-wide text-[#879188]">Survey notes</dt><dd className="mt-1 text-sm text-[#536559] dark:text-gray-300">{surveyNotes.trim()}</dd></div>}
                </dl>
              </div>

              {/* Verification Limitations Scope Notice */}
              <div className="mt-4 rounded-xl border border-[#d8e5d9] bg-[#f4f8f5] p-3.5 text-xs text-[#2b4c33] dark:border-steel-800 dark:bg-[#14291c] dark:text-[#a6d5b0]">
                <p className="font-bold uppercase tracking-wider text-[11px] text-[#224e2c] dark:text-[#8fe0a4]">Notice on Survey Scope &amp; Verification Limitations</p>
                <p className="mt-1 leading-relaxed opacity-95">
                  Initial Material Passports capture on-site survey estimations and uploaded digital evidence. Definitive net weight and material purity verification are executed upon delivery arrival at the destination facility weighbridge.
                </p>
              </div>
              {evidence.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {evidence.slice(0, 5).map((item, index) => item.kind === "site-photo" ? (
                    <img key={`${item.label}-${index}`} src={item.ref} alt={item.label} title={item.label} className="size-14 rounded-lg border border-[#e2e7df] object-cover dark:border-white/10" />
                  ) : (
                    <span key={`${item.label}-${index}`} title={item.label} className="flex h-14 max-w-36 items-center gap-2 rounded-lg border border-[#e2e7df] bg-[#f8f9f6] px-2 text-[10px] text-[#536559] dark:border-white/10 dark:bg-white/[0.025] dark:text-gray-300"><span aria-hidden="true">▤</span><span className="truncate">{item.label}</span></span>
                  ))}
                  {evidence.length > 5 && <span className="flex size-14 items-center justify-center rounded-lg bg-[#edf3ea] text-xs font-semibold text-[#536559] dark:bg-white/5 dark:text-gray-300">+{evidence.length - 5}</span>}
                </div>
              )}

              {validationError && <p role="alert" className="mt-4 text-sm text-error-500">{validationError}</p>}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => goToStep(4)} className="min-h-10 rounded-xl px-4 font-semibold text-[#536559] transition hover:bg-[#eff3ec] dark:text-gray-300 dark:hover:bg-white/5">Back</button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSave("draft")}
                    disabled={isSavingDraft}
                    className="min-h-10 rounded-xl border border-[#cbd5cb] px-4 py-2 text-xs font-semibold text-[#3b5443] transition hover:bg-[#edf3eb] dark:border-steel-700 dark:text-gray-300 dark:hover:bg-white/5"
                  >
                    {isSavingDraft ? "Saving…" : "Save as Draft"}
                  </button>
                  <button
                    onClick={() => void handleSave("published", false)}
                    disabled={uploading || isSavingDraft}
                    className="min-h-10 rounded-xl bg-[#164b2d] px-6 py-2.5 font-semibold text-white shadow-sm transition hover:bg-[#22633e] disabled:opacity-50 dark:bg-[#2d7047] sm:px-8"
                    title="Publish passport with negotiable commercial terms"
                  >
                    {existingDraft ? "Update & Publish (Open to Negotiation)" : "Create Material Passport (Open to Negotiation)"} <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 6 && createdPassport && (
            <motion.div key="step5" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45 }} className="relative overflow-hidden rounded-3xl border border-[#dfe8d9] bg-gradient-to-br from-[#f8fbf5] via-white to-[#eaf3e5] p-4 shadow-[0_20px_60px_rgba(31,49,35,.1)] dark:border-white/10 dark:from-[#17241b] dark:via-[#1a2c20] dark:to-[#203a28] sm:p-8">
              <div className="grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_minmax(260px,.8fr)]">
              <div className="text-center md:py-6">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-[#dff1df] text-[#218247] shadow-[0_0_0_8px_rgba(88,153,96,.1)] dark:bg-loop-500/20 dark:text-loop-300">
                <svg className="size-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="text-xs font-bold uppercase tracking-[.18em] text-[#4b805e] dark:text-[#a6c7ad]">GreenLoop Material Passport</p>
              <h2 className="mt-2 font-archivo text-3xl font-bold tracking-tight text-[#1e3024] dark:text-white sm:text-4xl">Material Passport Created</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#68756b] dark:text-gray-300">
                Passport <strong className="text-ink-900 dark:text-white">{createdPassport.id}</strong> has been issued for {createdPassport.quantityT}t of {materialTypeLabel(createdPassport.type)}.
              </p>
              
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button onClick={() => navigate(`/app/materials/${createdPassport.id}`)} className="min-h-10 rounded-xl border border-[#b8c9b9] bg-white px-5 text-sm font-semibold text-[#315f3d] shadow-sm transition hover:bg-[#edf4e9] dark:border-white/15 dark:bg-[#17241b] dark:text-[#b9d9bf]">View Passport</button>
                <button onClick={() => navigate(`/app/market-demand?view=receivers&materialId=${encodeURIComponent(createdPassport.id)}&type=${encodeURIComponent(createdPassport.type)}`, { state: { materialId: createdPassport.id } })} className="min-h-10 rounded-xl bg-[#164b2d] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#22633e] dark:bg-[#2d7047]">Find a Receiver <span aria-hidden="true">→</span></button>
              </div>
              </div>
              <div className="relative min-h-[220px] overflow-hidden rounded-2xl border border-white/70 bg-[#dfe8d9] shadow-inner dark:border-white/10">
                <MaterialCoverImage material={createdPassport} alt={materialTypeLabel(createdPassport.type)} className="absolute inset-0 size-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#102218]/70 via-transparent to-transparent" aria-hidden="true" />
                <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                  <div className="rounded-xl bg-[#f7faf2]/95 px-3 py-2 shadow-sm dark:bg-[#17241b]/90">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-[#718075] dark:text-gray-400">Created passport</p>
                    <p className="mt-0.5 font-archivo text-sm font-bold text-[#243229] dark:text-white">{createdPassport.id}</p>
                  </div>
                  <span className="rounded-full border border-white/60 bg-white/90 px-3 py-1.5 text-[10px] font-bold text-[#315f3d] shadow-sm dark:border-white/10 dark:bg-[#17241b]/90 dark:text-[#b9d9bf]">{createdPassport.quantityT} t · {materialTypeLabel(createdPassport.type)}</span>
                </div>
              </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        </>
        )}
      </div>
    </div>
  );
}
