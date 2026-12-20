import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import PageMeta from "@/components/common/PageMeta";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import {
  MATERIAL_CATEGORIES,
  analyzeMaterialData,
  buildPassportRecord,
  type MaterialAnalysisResult,
  type PassportPricing,
} from "@shared/domain/materialPassportEngine";
import { getMaterialSchema } from "@shared/domain/materialTaxonomy";
import type { MaterialPassport, Evidence, GeoPoint, MaterialTypeKey, PassportFieldConflict } from "@shared/domain/types";
import { InteractiveLocationMap } from "@/components/greenloop/InteractiveLocationMap";
import MaterialPassportChatbot from "@/components/greenloop/MaterialPassportChatbot";
import MaterialPassportView from "@/components/greenloop/MaterialPassportView";
import { api, ApiRequestError, uploadFile } from "@/lib/api";
import { fileToDataUrl } from "@/utils/offlineSync";
import { compressImageForAnalysis } from "@/utils/imageCompressor";
import { motion } from "motion/react";
import { materialSearchCategory } from "@shared/domain/materialSearch";

export interface DynamicSpecMCQ {
  id: string;
  field: string;
  fieldName?: string;
  fieldLabel?: string;
  title: string;
  description: string;
  options: string[];
  aiSuggestedOption?: string;
  aiReason?: string;
  allowCustom: boolean;
  isEssential?: boolean;
}

interface PassportAnalysisResponse {
  vision: {
    isRealMaterialPhoto?: boolean;
    detectedCategory?: string;
    detectedType: string;
    detectedSection?: string;
    condition?: string;
    confidenceScore: number | null;
    isCategoryMismatch?: boolean;
    mismatchWarning?: string | null;
    visualObservations: string[];
    suggestedAnswers?: Record<string, string>;
    source: string;
    providerConfirmed: false;
  } | null;
  ocr: { textLines: string[]; confidence: number; errors?: string[] };
  questions: DynamicSpecMCQ[];
  pricing?: any;
  isCategoryMismatch?: boolean;
  mismatchWarning?: string | null;
}

interface PassportAnalysisFile {
  kind: "site-photo" | "survey-sheet";
  label: string;
  evidenceRef?: string;
  dataUrl: string;
}

interface PassportCreateResponse {
  passport: MaterialPassport;
  fields: Record<string, unknown>;
  version: number;
}

interface PassportPricingResponse extends PassportPricing {
  marketData?: {
    status: string;
    query: string | null;
    retrievedAt: string;
    reason: string | null;
    sources?: Array<{ title: string; url: string }>;
  };
}

function isPassportFieldConflict(value: unknown): value is PassportFieldConflict {
  if (!value || typeof value !== "object") return false;
  const conflict = value as Partial<PassportFieldConflict>;
  return typeof conflict.field === "string" &&
    Boolean(conflict.current && typeof conflict.current === "object") &&
    Boolean(conflict.incoming && typeof conflict.incoming === "object");
}

const LOCAL_CATEGORY_FALLBACKS: Record<string, string> = {
  steel: "/images/site/steel-beams.jpg",
  timber: "/images/site/timber-stack.jpg",
  glass: "/landing/assets/glass-product.webp",
  mep: "/landing/assets/hvac-product.webp",
  concrete: "/landing/assets/concrete-product.webp",
  bricks: "/images/site/brick-stack.jpg",
  solar: "/images/site/yard-wide.jpg",
  plastics: "/landing/assets/plastic-tanks.webp",
  other: "/images/site/sorting-facility.jpg",
};

interface DisplayCategoryOption {
  key: string;
  title: string;
  subtitle: string;
  imageSrc: string;
  fallbackSrc?: string;
  icon: React.ReactNode;
}

const DISPLAY_CATEGORIES: DisplayCategoryOption[] = [
  {
    key: "steel",
    title: "Structural Steel",
    subtitle: "Beams, girders, columns & TMT reinforcement",
    imageSrc: "/landing/assets/beam-product.webp",
    fallbackSrc: "/images/site/steel-beams.jpg",
    icon: (
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 6h16M4 18h16M9 6v12M15 6v12" />
      </svg>
    ),
  },
  {
    key: "timber",
    title: "Timber & Wood",
    subtitle: "Structural beams, planks & architectural wood",
    imageSrc: "/images/site/timber-stack.jpg",
    fallbackSrc: "https://images.unsplash.com/photo-1546484396-fb3fc6f95f98?w=800",
    icon: (
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 2 7 12 12 22 7 12 2" />
        <polyline points="2 17 12 22 22 17" />
        <polyline points="2 12 12 17 22 12" />
      </svg>
    ),
  },
  {
    key: "glass",
    title: "Façade & Glazing",
    subtitle: "DGU units, tempered glass panels & curtain systems",
    imageSrc: "/landing/assets/glass-product.webp",
    fallbackSrc: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800",
    icon: (
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M12 3v18M3 12h18" />
      </svg>
    ),
  },
  {
    key: "mep",
    title: "MEP Equipment",
    subtitle: "HVAC chillers, DG sets, pumps & building systems",
    imageSrc: "/landing/assets/hvac-product.webp",
    fallbackSrc: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800",
    icon: (
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  {
    key: "solar",
    title: "Solar Panels & PV",
    subtitle: "Commercial PV modules, inverters & mounting",
    imageSrc: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=800",
    fallbackSrc: "/images/site/yard-wide.jpg",
    icon: (
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <line x1="3" y1="12" x2="21" y2="12" />
        <line x1="9" y1="4" x2="9" y2="20" />
        <line x1="15" y1="4" x2="15" y2="20" />
      </svg>
    ),
  },
  {
    key: "plastics",
    title: "Plastics & Storage Tanks",
    subtitle: "HDPE water tanks, uPVC pipes, polymer drums & regrind",
    imageSrc: "/landing/assets/plastic-tanks.webp",
    fallbackSrc: "/landing/assets/plastic-tanks.webp",
    icon: (
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
        <path d="M10 7h4" />
        <path d="M4 11h16" />
        <path d="M4 15h16" />
      </svg>
    ),
  },
  {
    key: "concrete",
    title: "Other Building Materials",
    subtitle: "Pipes, tiles, fixtures & architectural salvage",
    imageSrc: "https://images.unsplash.com/photo-1589939705384-5185137a7f0f?w=800",
    fallbackSrc: "/images/site/brick-stack.jpg",
    icon: (
      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21 16-9 5-9-5V8l9-5 9 5v8z" />
        <path d="m3.3 7 8.7 5 8.7-5" />
        <path d="M12 22V12" />
      </svg>
    ),
  },
];

export default function NewSurvey() {
  const { dataset, addProjectAction, shareMaterialRequestPassportAction } = useGreenLoopStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const respondToRequestId = params.get("respondTo");
  const respondingToRequest = useMemo(
    () => dataset.demands.find((demand) => demand.id === respondToRequestId && demand.requestKind === "material_search"),
    [dataset.demands, respondToRequestId],
  );

  // Screen Stage 2 to 8:
  // 2: Select Material (Category grid)
  // 3: Enter Location (Project & Map)
  // 4: Upload Photos (Photos & Documents)
  // 5: AI Material-Specific Questions (Sub-steps questionnaire)
  // 6: Review & Create Passport (Details, Specs, Dynamic Pricing)
  // 7: Passport Created (Success & Publish Options)
  // 8: Material Passport View (Full digital record)
  const initialStage = Number(params.get("stage")) || 2;
  const [currentStage, setCurrentStage] = useState<number>(initialStage);
  const [method, setMethod] = useState<"guided" | "chatbot">(() => {
    return params.get("method") === "chatbot" ? "chatbot" : "guided";
  });

  // Material Selection State (Stage 2)
  const requestedMaterial = respondingToRequest?.materialSearchQuery ?? "";
  const requestedCategory = MATERIAL_CATEGORIES.find(
    (item) => item.key === materialSearchCategory(requestedMaterial),
  )?.key;
  const [selectedCategory, setSelectedCategory] = useState<string>(requestedCategory ?? "steel");
  const [customMaterialName, setCustomMaterialName] = useState<string>(requestedMaterial);
  const [isCustomCategory, setIsCustomCategory] = useState<boolean>(
    Boolean(respondingToRequest && !requestedCategory),
  );

  // Project & Location State (Stage 3)
  const ownedProjects = useMemo(() => {
    return dataset.projects.filter((p) => p.isOwner !== false);
  }, [dataset.projects]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
    return ownedProjects[0]?.id || dataset.projects[0]?.id || "";
  });
  const [locationAddress, setLocationAddress] = useState<string>(() => {
    return respondingToRequest?.location || ownedProjects[0]?.location || "Anand Singh Rawat Marg, Rohini, Delhi, Delhi";
  });
  const [projectGeo, setProjectGeo] = useState<GeoPoint | undefined>(() => {
    return ownedProjects[0]?.geo || { lat: 28.7041, lng: 77.1025 };
  });
  const [isDetectingCurrentLocation, setIsDetectingCurrentLocation] = useState(false);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }
    setIsDetectingCurrentLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const newGeo: GeoPoint = { lat, lng };
        setProjectGeo(newGeo);

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { headers: { Accept: "application/json" } }
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.display_name) {
              setLocationAddress(data.display_name);
            }
          }
        } catch {
          // fallback gracefully
        } finally {
          setIsDetectingCurrentLocation(false);
        }
      },
      (err) => {
        setIsDetectingCurrentLocation(false);
        alert(
          err.code === err.PERMISSION_DENIED
            ? "Location permission not granted. Please allow location permissions in your browser or select on the map."
            : "Unable to retrieve your current location. Please pick on the map."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // New Project Modal / Input State
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectLocation, setNewProjectLocation] = useState("");
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  // Photos & Documents State (Stage 4)
  const [mediaTab, setMediaTab] = useState<"photos" | "documents">("photos");
  const [photos, setPhotos] = useState<Evidence[]>([]);
  const [uploading, setUploading] = useState<boolean>(false);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState<boolean>(false);
  const [photoValidationStatus, setPhotoValidationStatus] = useState<"idle" | "analyzing" | "valid" | "mismatch" | "unavailable">("idle");
  const [photoMismatchWarning, setPhotoMismatchWarning] = useState<string | null>(null);
  const [detectedPhotoMaterial, setDetectedPhotoMaterial] = useState<string | null>(null);
  const [detectedPhotoCategory, setDetectedPhotoCategory] = useState<string | null>(null);
  const [analysisFiles, setAnalysisFiles] = useState<PassportAnalysisFile[]>([]);
  const [passportAnalysis, setPassportAnalysis] = useState<PassportAnalysisResponse | null>(null);
  const [_passportAnalysisError, setPassportAnalysisError] = useState("");
  const [passportSubmissionError, setPassportSubmissionError] = useState("");
  const [passportConflicts, setPassportConflicts] = useState<PassportFieldConflict[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Material Taxonomy Schema for current selection
  const activeSchema = useMemo(() => getMaterialSchema(selectedCategory), [selectedCategory]);

  // AI Understanding & Dynamic Questions State (Stage 5)
  const [activeQuestionSubStep, setActiveQuestionSubStep] = useState<
    "basic" | "specs" | "quantity" | "condition" | "additional"
  >("basic");
  const [customInputsActive, setCustomInputsActive] = useState<Record<string, boolean>>({});
  const [_aiAnalysis, setAiAnalysis] = useState<MaterialAnalysisResult | null>(() => {
    return analyzeMaterialData({
      materialCategory: requestedCategory ?? "steel",
      photos: [],
    });
  });

  // Questionnaire Answers
  const [sectionType, setSectionType] = useState<string>(() => activeSchema.subtypes[0] || "");
  const [manualSectionType, setManualSectionType] = useState<string>("");
  const [dimensions, setDimensions] = useState<string>("");
  const [manualDimensions, setManualDimensions] = useState<string>("");
  const [grade, setGrade] = useState<string>("");
  const [manualGrade, setManualGrade] = useState<string>("");
  const [length, setLength] = useState<string>("");
  const [manualLength, setManualLength] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("10");
  const [unit, setUnit] = useState<string>(() => {
    const s = getMaterialSchema(requestedCategory ?? "steel");
    return s.defaultUnit === "cubic_meters" ? "m³" : s.defaultUnit === "square_meters" ? "m²" : s.defaultUnit === "pieces" ? "Pieces" : "Tonnes";
  });
  const [condition, setCondition] = useState<string>("Good (clean, reusable)");
  const [manualCondition, setManualCondition] = useState<string>("");
  const [showCustomConditionInput, setShowCustomConditionInput] = useState<boolean>(false);
  const [dynamicAnswers, setDynamicAnswers] = useState<Record<string, string>>({});
  const [availableFrom, setAvailableFrom] = useState<string>(() => {
    return new Date().toISOString().slice(0, 10);
  });
  const [additionalNotes, setAdditionalNotes] = useState<string>("");

  // Dynamic Effective Schema based on category selection / detected photo material
  const effectiveSchema = useMemo(() => {
    const isWaterTankDetected =
      detectedPhotoCategory === "plastics" ||
      (detectedPhotoMaterial && /tank|plastic|hdpe|pvc/i.test(detectedPhotoMaterial)) ||
      /tank|plastic/i.test(customMaterialName) ||
      selectedCategory === "plastics";

    if (detectedPhotoCategory && detectedPhotoCategory !== "invalid" && detectedPhotoCategory !== "other") {
      return getMaterialSchema(detectedPhotoCategory);
    }
    if (isWaterTankDetected) {
      return getMaterialSchema("plastics");
    }
    if (isCustomCategory && customMaterialName) {
      return getMaterialSchema(customMaterialName);
    }
    return activeSchema;
  }, [detectedPhotoCategory, detectedPhotoMaterial, customMaterialName, selectedCategory, isCustomCategory, activeSchema]);

  // Essential technical specifications required for the current material category
  const essentialFields = useMemo(() => {
    return effectiveSchema.fields.filter((f) => f.isEssential);
  }, [effectiveSchema]);

  // Comprehensive questions list ensuring all essential category fields are asked
  const questionsToRender: DynamicSpecMCQ[] = useMemo(() => {
    const isMismatchedWithSchema =
      passportAnalysis?.questions &&
      passportAnalysis.questions.length > 0 &&
      effectiveSchema.category !== "steel" &&
      passportAnalysis.questions.some(
        (q) =>
          q.options?.some((o) => /beam|column|rebar|ismc|isa/i.test(o)) ||
          /steel|rebar|cross-section/i.test(q.title || "")
      );

    const baseQuestions: DynamicSpecMCQ[] =
      passportAnalysis?.questions && passportAnalysis.questions.length > 0 && !isMismatchedWithSchema
        ? passportAnalysis.questions.map((q) => ({ ...q }))
        : [
            {
              id: "q_profile",
              field: "Section / Profile",
              fieldName: "sectionType",
              fieldLabel: "Section / Profile",
              title: `What is the specific profile / subtype of this ${effectiveSchema.title.toLowerCase()}?`,
              description: "Select the physical shape or profile observed.",
              options: effectiveSchema.subtypes.slice(0, 5),
              aiSuggestedOption: sectionType || effectiveSchema.subtypes[0],
              aiReason: `Standard profile for ${effectiveSchema.title}`,
              allowCustom: true,
              isEssential: true,
            },
          ];

    // Ensure EVERY essential field from effectiveSchema is mapped and linked
    for (const f of effectiveSchema.fields) {
      if (
        f.name === "corrosionLevel" ||
        f.name === "defects" ||
        f.name === "defectsAndDecay" ||
        f.name === "surfaceCondition"
      ) {
        continue;
      }

      const existing = baseQuestions.find(
        (q) =>
          q.fieldName === f.name ||
          q.field === f.label ||
          q.field === f.name ||
          q.id === `q_${f.name}` ||
          q.title.toLowerCase().includes(f.label.toLowerCase()) ||
          (f.name === "dimensions" && /dimension|thickness|width|height|diameter|outer dim/i.test(q.field || q.title || "")) ||
          ((f.name === "grade" || f.name === "steelGrade") && /grade|standard|yield strength|is 2062|is 1786|strength/i.test(q.field || q.title || "")) ||
          (f.name === "length" && /length|segment|meter|span/i.test(q.field || q.title || "")) ||
          (f.name === "sectionType" && /section|profile|subtype|shape/i.test(q.field || q.title || "")) ||
          (f.name === "manufacturerBrand" && /brand|manufacturer/i.test(q.field || q.title)) ||
          (f.name === "ratedPowerWp" && /power|capacity|watt/i.test(q.field || q.title))
      );

      if (existing) {
        existing.isEssential = Boolean(f.isEssential);
        existing.fieldName = f.name;
        existing.fieldLabel = f.label;
      } else if (f.isEssential && f.name !== "dimensions" && f.name !== "grade" && f.name !== "sectionType" && f.name !== "length") {
        let opts = f.options && f.options.length > 0 ? [...f.options] : [];
        if (opts.length === 0) {
          if (/brand|manufacturer/i.test(f.name) || /brand|manufacturer/i.test(f.label)) {
            opts = ["Tata Power Solar", "Adani Solar", "Waaree", "Canadian Solar / Longi", "Generic / Unbranded / Salvage"];
          } else if (/power|capacity|watt/i.test(f.name) || /power|capacity|watt/i.test(f.label)) {
            opts = ["300W - 350W", "350W - 400W", "400W - 450W", "500W - 550W+ High Output", "Unmarked / Commercial Spec"];
          } else {
            opts = ["Standard Commercial Grade", "Commercial Mild Spec", "Salvaged / Generic Lot"];
          }
        }
        baseQuestions.push({
          id: `q_${f.name}`,
          field: f.label,
          fieldName: f.name,
          fieldLabel: f.label,
          title: f.label,
          description: f.description,
          options: opts.slice(0, 6),
          aiSuggestedOption: opts[0] || "Standard Commercial Grade",
          aiReason: `Required specification for ${effectiveSchema.title}`,
          allowCustom: true,
          isEssential: Boolean(f.isEssential),
        });
      }
    }

    return baseQuestions;
  }, [passportAnalysis, effectiveSchema, sectionType]);

  // Real-time tracking of missing essential technical fields
  const missingEssentialSpecs = useMemo(() => {
    const isFilled = (val: unknown) => {
      if (!val) return false;
      const str = typeof val === "string" ? val.trim() : String(val).trim();
      return str.length > 0 && str !== "Not specified" && str !== "Unknown / Unmarked";
    };

    return essentialFields.filter((f) => {
      if (f.name === "dimensions") {
        if (isFilled(manualDimensions) || isFilled(dimensions)) return false;
        if (isFilled(dynamicAnswers["dimensions"]) || isFilled(dynamicAnswers[f.label]) || isFilled(dynamicAnswers[f.name])) return false;
        const dimQ = questionsToRender.find((q) => /dimension|thickness|width|height|diameter|outer dim/i.test(q.field || q.title || q.fieldName || ""));
        if (dimQ && (isFilled(dynamicAnswers[dimQ.field]) || isFilled(dynamicAnswers[dimQ.id]) || (dimQ.fieldName && isFilled(dynamicAnswers[dimQ.fieldName])))) {
          return false;
        }
        return true;
      }

      if (f.name === "grade" || f.name === "steelGrade") {
        if (isFilled(manualGrade) || isFilled(grade)) return false;
        if (isFilled(dynamicAnswers["grade"]) || isFilled(dynamicAnswers["steelGrade"]) || isFilled(dynamicAnswers[f.label]) || isFilled(dynamicAnswers[f.name])) return false;
        const gradeQ = questionsToRender.find((q) => /grade|standard|yield strength|is 2062|is 1786|strength/i.test(q.field || q.title || q.fieldName || ""));
        if (gradeQ && (isFilled(dynamicAnswers[gradeQ.field]) || isFilled(dynamicAnswers[gradeQ.id]) || (gradeQ.fieldName && isFilled(dynamicAnswers[gradeQ.fieldName])))) {
          return false;
        }
        return true;
      }

      if (f.name === "sectionType") {
        if (isFilled(manualSectionType) || isFilled(sectionType)) return false;
        if (isFilled(dynamicAnswers["sectionType"]) || isFilled(dynamicAnswers[f.label]) || isFilled(dynamicAnswers[f.name])) return false;
        const secQ = questionsToRender.find((q) => /section|profile|subtype|shape/i.test(q.field || q.title || q.fieldName || ""));
        if (secQ && (isFilled(dynamicAnswers[secQ.field]) || isFilled(dynamicAnswers[secQ.id]) || (secQ.fieldName && isFilled(dynamicAnswers[secQ.fieldName])))) {
          return false;
        }
        return true;
      }

      if (
        f.name === "corrosionLevel" ||
        f.name === "defects" ||
        f.name === "defectsAndDecay" ||
        f.name === "surfaceCondition"
      ) {
        if (isFilled(manualCondition) || isFilled(condition)) return false;
        if (isFilled(dynamicAnswers[f.name]) || isFilled(dynamicAnswers[f.label])) return false;
        const condQ = questionsToRender.find((q) => /condition|corrosion|finish|rust|wear|defects/i.test(q.field || q.title || q.fieldName || ""));
        if (condQ && (isFilled(dynamicAnswers[condQ.field]) || isFilled(dynamicAnswers[condQ.id]) || (condQ.fieldName && isFilled(dynamicAnswers[condQ.fieldName])))) {
          return false;
        }
        return true;
      }

      if (f.name === "length") {
        if (isFilled(manualLength) || isFilled(length)) return false;
        if (isFilled(dynamicAnswers["length"]) || isFilled(dynamicAnswers[f.label]) || isFilled(dynamicAnswers[f.name])) return false;
        const lengthQ = questionsToRender.find((q) => /length|segment|meter|span/i.test(q.field || q.title || q.fieldName || ""));
        if (lengthQ && (isFilled(dynamicAnswers[lengthQ.field]) || isFilled(dynamicAnswers[lengthQ.id]) || (lengthQ.fieldName && isFilled(dynamicAnswers[lengthQ.fieldName])))) {
          return false;
        }
        const hasDimMeter = (manualDimensions || dimensions || dynamicAnswers["dimensions"] || "").toLowerCase().includes("m");
        if (hasDimMeter) return false;
        return true;
      }

      const val =
        dynamicAnswers[f.name] ||
        dynamicAnswers[f.label] ||
        (f.name === "manufacturerBrand" ? dynamicAnswers["Brand & Manufacturer"] || dynamicAnswers["manufacturerBrand"] : undefined) ||
        (f.name === "ratedPowerWp" ? dynamicAnswers["Rated Power Capacity (Wp)"] || dynamicAnswers["ratedPowerWp"] : undefined);

      if (isFilled(val)) return false;

      const matchingQ = questionsToRender.find((q) =>
        q.field === f.name ||
        q.field === f.label ||
        q.fieldName === f.name ||
        q.fieldLabel === f.label ||
        q.title.toLowerCase().includes(f.label.toLowerCase())
      );
      if (matchingQ && (isFilled(dynamicAnswers[matchingQ.field]) || isFilled(dynamicAnswers[matchingQ.id]) || (matchingQ.fieldName && isFilled(dynamicAnswers[matchingQ.fieldName])))) {
        return false;
      }

      return true;
    });
  }, [
    essentialFields,
    manualDimensions,
    dimensions,
    manualGrade,
    grade,
    manualSectionType,
    sectionType,
    manualCondition,
    condition,
    manualLength,
    length,
    dynamicAnswers,
    questionsToRender,
  ]);

  // Synchronized answer handler updating state variables and all dynamic answers aliases
  const handleAnswerChange = (q: DynamicSpecMCQ, val: string, idx: number) => {
    const isSection =
      idx === 0 ||
      q.fieldName === "sectionType" ||
      /section|profile|subtype|shape/i.test(q.field || q.title || q.fieldName || "");
    const isDim =
      q.fieldName === "dimensions" ||
      /dimension|thickness|width|height|diameter|outer dim/i.test(q.field || q.title || q.fieldName || "");
    const isGrd =
      q.fieldName === "grade" ||
      q.fieldName === "steelGrade" ||
      /grade|standard|yield strength|is 2062|is 1786|strength/i.test(q.field || q.title || q.fieldName || "");
    const isLen =
      q.fieldName === "length" ||
      /length|segment|meter|span/i.test(q.field || q.title || q.fieldName || "");
    const isCond =
      q.fieldName === "corrosionLevel" ||
      q.fieldName === "defects" ||
      q.fieldName === "defectsAndDecay" ||
      q.fieldName === "surfaceCondition" ||
      /condition|corrosion|finish|rust|wear/i.test(q.field || q.title || q.fieldName || "");

    if (isSection) {
      setSectionType(val);
      setManualSectionType(val);
    }
    if (isDim) {
      setDimensions(val);
      setManualDimensions(val);
    }
    if (isGrd) {
      setGrade(val);
      setManualGrade(val);
    }
    if (isLen) {
      setLength(val);
      setManualLength(val);
    }
    if (isCond) {
      setCondition(val);
      setManualCondition(val);
    }

    setDynamicAnswers((prev) => {
      const next = { ...prev, [q.field]: val, [q.id]: val };
      if (q.fieldName) next[q.fieldName] = val;
      if (q.fieldLabel) next[q.fieldLabel] = val;

      if (isSection) {
        next["sectionType"] = val;
        next["Section Profile"] = val;
      }
      if (isDim) {
        next["dimensions"] = val;
        next["Section Designation & Dimensions"] = val;
      }
      if (isGrd) {
        next["grade"] = val;
        next["steelGrade"] = val;
        next["Steel Grade / Standard"] = val;
      }
      if (isLen) {
        next["length"] = val;
        next["Standard Section Length"] = val;
      }
      if (/power|capacity|watt/i.test(q.field || q.title || q.fieldName || "")) {
        next["ratedPowerWp"] = val;
        next["Rated Power Capacity (Wp)"] = val;
      }
      if (/brand|manufacturer/i.test(q.field || q.title || q.fieldName || "")) {
        next["manufacturerBrand"] = val;
        next["Brand & Manufacturer"] = val;
      }
      return next;
    });
  };

  // Pre-fill default answers for essential questions so user starts with intelligent baseline
  useEffect(() => {
    if (questionsToRender.length > 0) {
      setDynamicAnswers((prev) => {
        let changed = false;
        const next = { ...prev };
        questionsToRender.forEach((q, idx) => {
          const currentVal =
            next[q.field] ||
            (q.fieldName ? next[q.fieldName] : "") ||
            (q.fieldLabel ? next[q.fieldLabel] : "") ||
            next[q.id];
          const valToUse = currentVal || q.aiSuggestedOption;
          if (valToUse) {
            if (!currentVal && q.aiSuggestedOption) {
              next[q.field] = q.aiSuggestedOption;
              next[q.id] = q.aiSuggestedOption;
              if (q.fieldName) next[q.fieldName] = q.aiSuggestedOption;
              if (q.fieldLabel) next[q.fieldLabel] = q.aiSuggestedOption;
              changed = true;
            }
            const isSection =
              idx === 0 ||
              q.fieldName === "sectionType" ||
              /section|profile|subtype|shape/i.test(q.field || q.title || q.fieldName || "");
            const isDim =
              q.fieldName === "dimensions" ||
              /dimension|thickness|width|height|diameter|outer dim/i.test(q.field || q.title || q.fieldName || "");
            const isGrd =
              q.fieldName === "grade" ||
              q.fieldName === "steelGrade" ||
              /grade|standard|yield strength|is 2062|is 1786|strength/i.test(q.field || q.title || q.fieldName || "");
            const isLen =
              q.fieldName === "length" ||
              /length|segment|meter|span/i.test(q.field || q.title || q.fieldName || "");

            if (isSection && !sectionType) setSectionType(valToUse);
            if (isDim && !dimensions) setDimensions(valToUse);
            if (isGrd && !grade) setGrade(valToUse);
            if (isLen && !length) setLength(valToUse);
          }
        });
        return changed ? next : prev;
      });
    }
  }, [questionsToRender]);

  // Commercial Publishing Mode State (Quick Publish vs Open to Negotiation)
  const [publishingMode, setPublishingMode] = useState<"quick" | "negotiate">("quick");

  // Dynamic Market Pricing State (Stage 6)
  const [pricingResult, setPricingResult] = useState<PassportPricingResponse | null>(null);
  const [pricingError, setPricingError] = useState("");
  const [customAskingPrice, setCustomAskingPrice] = useState<string>("42500");

  // Passport Created State (Stage 7 & 8)
  const [createdPassport, setCreatedPassport] = useState<MaterialPassport | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [_hasPublished, setHasPublished] = useState(false);
  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number>(0);

  // Recalculate AI Analysis when entering Stage 4/5 or when category/photos change
  useEffect(() => {
    const analysis = analyzeMaterialData({
      materialCategory: isCustomCategory && customMaterialName ? customMaterialName : selectedCategory,
      materialName: customMaterialName,
      photos,
      notes: additionalNotes,
    });
    setAiAnalysis(analysis);

  }, [selectedCategory, customMaterialName, isCustomCategory, photos, additionalNotes]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const materialType = isCustomCategory && customMaterialName.trim()
          ? customMaterialName.trim()
          : selectedCategory;
        const response = await api<PassportPricingResponse>("/passport/pricing", "POST", {
          location: locationAddress,
          passport: {
            type: materialType,
            name: customMaterialName.trim() || materialType,
            quantityT: Number(quantity) || 10,
            grade: "A",
            condition: condition.toLowerCase().includes("good") ? "good" : "fair",
            specifications: { "Section type": manualSectionType.trim() || sectionType },
            ...(customAskingPrice.trim() && Number.isFinite(Number(customAskingPrice))
              ? { pricePerT: Number(customAskingPrice) }
              : {}),
          },
        });
        if (cancelled) return;
        setPricingResult(response);
        setPricingError("");
        if (!customAskingPrice && response.aiSuggestedPrice.amount !== null) {
          setCustomAskingPrice(String(response.aiSuggestedPrice.amount));
        }
      } catch (error) {
        if (cancelled) return;
        setPricingError(error instanceof Error ? error.message : "Pricing intelligence is unavailable.");
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    selectedCategory,
    customMaterialName,
    isCustomCategory,
    sectionType,
    manualSectionType,
    condition,
    quantity,
    locationAddress,
    customAskingPrice,
  ]);

  // Stepper items (5 numbered steps matching reference: 1 Material, 2 Location, 3 Photos, 4 Details, 5 Review)
  const stepperSteps = [
    { num: 1, label: "Material", stageTarget: 2 },
    { num: 2, label: "Location", stageTarget: 3 },
    { num: 3, label: "Photos", stageTarget: 4 },
    { num: 4, label: "Details", stageTarget: 5 },
    { num: 5, label: "Review", stageTarget: 6 },
  ];

  // Helper for Stepper Active/Completed state
  const getStepStatus = (stepNum: number) => {
    const currentStepNum = currentStage - 1;
    if (currentStepNum === stepNum) return "active";
    if (currentStepNum > stepNum) return "completed";
    return "upcoming";
  };

  // Real photo AI validation & mismatch detection
  const validatePhotosWithAI = async (
    filesToAnalyze: PassportAnalysisFile[],
    cat = selectedCategory,
    customName = customMaterialName
  ) => {
    const sitePhotos = filesToAnalyze.filter((f) => f.kind === "site-photo");
    if (sitePhotos.length === 0) {
      setPhotoValidationStatus("idle");
      setPhotoMismatchWarning(null);
      return;
    }

    setIsAnalyzingPhoto(true);
    setPhotoValidationStatus("analyzing");
    setPhotoMismatchWarning(null);

    try {
      const declared = isCustomCategory && customName.trim() ? customName.trim() : cat;
      const analysisPhotos = sitePhotos.slice(0, 3);
      const analysisDocs = filesToAnalyze
        .filter((f) => f.kind === "survey-sheet")
        .slice(0, Math.max(0, 3 - analysisPhotos.length));

      const result = await api<PassportAnalysisResponse>("/ai/passport-analyze", "POST", {
        materialCategory: cat,
        materialName: declared,
        notes: additionalNotes,
        photos: analysisPhotos.map((f) => ({ ref: f.dataUrl })),
        documents: analysisDocs.map((f) => ({ ref: f.dataUrl })),
        location: locationAddress,
        quantityT: Number(quantity) || 10,
        grade: manualGrade || grade || "A",
        condition: manualCondition || condition || "Good (clean, reusable)",
      });

      setPassportAnalysis(result);
      if (result.pricing) {
        setPricingResult(result.pricing);
        if (result.pricing.aiSuggestedPrice?.amount && !customAskingPrice) {
          setCustomAskingPrice(String(result.pricing.aiSuggestedPrice.amount));
        }
      }

      const isMismatch = Boolean(
        result.isCategoryMismatch ||
        result.vision?.isCategoryMismatch ||
        result.vision?.isRealMaterialPhoto === false
      );

      const detectedCat = result.vision?.detectedCategory;
      const detectedType = (result.vision?.detectedType || "").toLowerCase();
      const isWaterTankOrPlastic =
        detectedCat === "plastics" ||
        detectedType.includes("tank") ||
        detectedType.includes("plastic") ||
        declared.toLowerCase().includes("tank") ||
        declared.toLowerCase().includes("plastic") ||
        declared.toLowerCase().includes("hdpe");

      // Auto-adapt category to detected photo material
      if (isWaterTankOrPlastic && selectedCategory !== "plastics") {
        setSelectedCategory("plastics");
        const nextSchema = getMaterialSchema("plastics");
        setSectionType(result.vision?.detectedSection || nextSchema.subtypes[0] || "Rotomolded Water Storage Tanks (HDPE)");
        setUnit(nextSchema.defaultUnit === "pieces" ? "Pieces" : "Tonnes");
        setPhotoValidationStatus("valid");
        setPhotoMismatchWarning(null);
      } else if (detectedCat && detectedCat !== "invalid" && detectedCat !== "other" && detectedCat !== selectedCategory) {
        setSelectedCategory(detectedCat);
        const nextSchema = getMaterialSchema(detectedCat);
        setSectionType(result.vision?.detectedSection || nextSchema.subtypes[0] || "");
        setPhotoValidationStatus("valid");
        setPhotoMismatchWarning(null);
      } else if (!result.vision) {
        setPhotoValidationStatus("unavailable");
        setPhotoMismatchWarning(
          "AI photo verification is unavailable right now. This photo has not been verified; retry the analysis or continue with manual review."
        );
      } else if (isMismatch) {
        setPhotoValidationStatus("mismatch");
        setPhotoMismatchWarning(
          result.mismatchWarning ||
          result.vision?.mismatchWarning ||
          `Photo mismatch: this image does not appear to match "${declared}". Please upload an actual photograph of your material.`
        );
      } else {
        setPhotoValidationStatus("valid");
        setPhotoMismatchWarning(null);
      }

      setDetectedPhotoMaterial(result.vision?.detectedType || null);
      setDetectedPhotoCategory(result.vision?.detectedCategory || null);

      // Pre-fill smart suggestions from vision analysis into questionnaire
      if (result.vision?.detectedSection && !manualSectionType) {
        setSectionType(result.vision.detectedSection);
      }
      if (result.vision?.condition && !manualCondition) {
        setCondition(result.vision.condition);
      }
      if (result.questions && Array.isArray(result.questions)) {
        setDynamicAnswers((prev) => {
          const next = { ...prev };
          for (const q of result.questions) {
            if (!next[q.field] && q.aiSuggestedOption) {
              next[q.field] = q.aiSuggestedOption;
            }
          }
          return next;
        });
      }
    } catch (err) {
      console.warn("AI photo analysis error:", err);
      // A service failure must not be presented as a photo mismatch or a verified photo.
      setPhotoValidationStatus("unavailable");
      setPhotoMismatchWarning(
        "AI photo verification is unavailable right now. This photo has not been verified; retry the analysis or continue with manual review."
      );
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handleSwitchCategoryToDetected = (detectedCat: string) => {
    handleSelectCategory(detectedCat);
    if (analysisFiles.length > 0) {
      validatePhotosWithAI(analysisFiles, detectedCat);
    }
  };

  const handleClearPhotos = () => {
    setPhotos([]);
    setAnalysisFiles([]);
    setPhotoValidationStatus("idle");
    setPhotoMismatchWarning(null);
    setDetectedPhotoMaterial(null);
    setDetectedPhotoCategory(null);
    setPassportAnalysis(null);
  };

  // Upload handler for photos and docs
  const handleFileUpload = async (files: FileList | null, kind: "site-photo" | "survey-sheet") => {
    if (!files || files.length === 0 || uploading) return;
    setUploading(true);

    try {
      const newAnalysisFiles: PassportAnalysisFile[] = [];
      for (const file of Array.from(files)) {
        const dataUrl = await compressImageForAnalysis(file).catch(() => fileToDataUrl(file)).catch(() => "");
        let refUrl = "";
        try {
          refUrl = await uploadFile(file);
        } catch {
          if (!dataUrl) throw new Error("The file could not be uploaded or read.");
          refUrl = dataUrl;
        }

        const newEvidence: Evidence = {
          kind,
          label: file.name,
          ref: refUrl,
          recordedAt: new Date().toISOString(),
        };
        setPhotos((current) => [...current, newEvidence]);
        if (dataUrl && ["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
          newAnalysisFiles.push({ kind, label: file.name, evidenceRef: newEvidence.ref, dataUrl });
        }
      }

      if (newAnalysisFiles.length > 0) {
        const updated = [...analysisFiles, ...newAnalysisFiles].slice(0, 3);
        setAnalysisFiles(updated);
        // Immediately analyze photo with Gemini Vision to detect mismatches and extract properties
        void validatePhotosWithAI(updated);
      }
    } finally {
      setUploading(false);
    }
  };

  // Delete photo
  const handleRemovePhoto = (index: number) => {
    const removed = photos[index];
    const remainingPhotos = photos.filter((_, idx) => idx !== index);
    setPhotos(remainingPhotos);
    if (removed) {
      const remainingFiles = analysisFiles.filter((file) => file.evidenceRef !== removed.ref);
      setAnalysisFiles(remainingFiles);
      if (remainingFiles.length > 0) {
        void validatePhotosWithAI(remainingFiles);
      } else {
        setPhotoValidationStatus("idle");
        setPhotoMismatchWarning(null);
        setPassportAnalysis(null);
      }
    }
    if (selectedPhotoIndex >= index && selectedPhotoIndex > 0) {
      setSelectedPhotoIndex((i) => i - 1);
    }
  };

  const handlePassportAnalyze = async () => {
    if (photoValidationStatus === "mismatch") {
      alert("Please resolve the photograph mismatch before continuing. Ensure the photo matches your selected material.");
      return;
    }
    if (photos.length === 0) {
      alert("Please upload at least one real photograph of your material to proceed.");
      return;
    }
    setCurrentStage(5);
    setPassportAnalysisError("");
    if (!passportAnalysis) {
      await validatePhotosWithAI(analysisFiles);
    }
  };

  const handleContinueWithManualReview = () => {
    if (photos.length === 0) return;
    setPassportAnalysisError("");
    setCurrentStage(5);
  };

  // Category Switching with Invalidation
  const handleSelectCategory = (catKey: string) => {
    setSelectedCategory(catKey);
    setIsCustomCategory(false);
    const nextSchema = getMaterialSchema(catKey);
    setUnit(
      nextSchema.defaultUnit === "cubic_meters"
        ? "m³"
        : nextSchema.defaultUnit === "square_meters"
        ? "m²"
        : nextSchema.defaultUnit === "pieces"
        ? "Pieces"
        : "Tonnes"
    );
    setSectionType(nextSchema.subtypes[0] || "");
    setManualSectionType("");
    setDimensions("");
    setManualDimensions("");
    setGrade("");
    setManualGrade("");
    setLength("");
    setManualLength("");
    setDynamicAnswers({});
    const newAnalysis = analyzeMaterialData({
      materialCategory: catKey,
      photos: photos.map((p) => ({ ref: p.ref, label: p.label })),
    });
    setAiAnalysis(newAnalysis);
    setPricingResult(null);
    setPassportAnalysis(null);
    setPassportAnalysisError("");
    setPassportSubmissionError("");
    setPassportConflicts([]);
  };

  // Create Project inline handler
  const handleCreateNewProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim() || !newProjectLocation.trim()) return;
    setIsCreatingProject(true);
    try {
      const proj = await addProjectAction({
        name: newProjectName.trim(),
        location: newProjectLocation.trim(),
        status: "active",
        geo: projectGeo || { lat: 28.7041, lng: 77.1025 },
      });
      if (proj) {
        setSelectedProjectId(proj.id);
        setLocationAddress(proj.location);
        setShowNewProjectModal(false);
        setNewProjectName("");
        setNewProjectLocation("");
      }
    } finally {
      setIsCreatingProject(false);
    }
  };

  // Final Passport Submission
  const handleCreatePassport = async () => {
    setIsSubmitting(true);
    setPassportSubmissionError("");
    setPassportConflicts([]);
    setHasPublished(false);

    // 1. Validate mandatory photos
    if (photos.length === 0) {
      setPassportSubmissionError("At least one verified photograph of the material is mandatory.");
      setIsSubmitting(false);
      return;
    }
    if (photoValidationStatus === "mismatch") {
      setPassportSubmissionError(
        photoMismatchWarning || "Cannot publish with a photograph mismatch. Please ensure the uploaded photo matches the declared material."
      );
      setIsSubmitting(false);
      return;
    }

    // 2. Validate mandatory quantity
    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setPassportSubmissionError("Available quantity must be greater than zero.");
      setIsSubmitting(false);
      return;
    }

    // 3. Validate Commercial Price Necessity (Quick Publish requires price, Open to Negotiation makes price optional)
    let askingPrice = 0;
    if (publishingMode === "quick") {
      const priceNum = Number(customAskingPrice);
      if (!customAskingPrice || !Number.isFinite(priceNum) || priceNum <= 0) {
        setPassportSubmissionError(
          "Fixed asking price is mandatory for Quick Publish. Please enter your fixed unit price or select Open to Negotiation."
        );
        setIsSubmitting(false);
        return;
      }
      askingPrice = priceNum;
    } else {
      askingPrice = customAskingPrice && Number(customAskingPrice) > 0 ? Number(customAskingPrice) : 0;
    }

    // 4. Validate Mandatory Material Specifications (Block before passport creation)
    if (missingEssentialSpecs.length > 0) {
      setPassportSubmissionError(
        `Cannot create passport: required specifications are missing: ${missingEssentialSpecs.map((m) => m.label).join(", ")}. Please complete them first.`
      );
      setCurrentStage(5);
      setActiveQuestionSubStep("specs");
      setIsSubmitting(false);
      return;
    }

    try {
      const targetProject = dataset.projects.find((p) => p.id === selectedProjectId) || dataset.projects[0];
      const normType = isCustomCategory && customMaterialName ? customMaterialName : selectedCategory;
      const resolvedCondition = manualCondition.trim() || condition || "Good (clean, reusable)";
      const uploadedEvidenceRefs = new Set(analysisFiles.flatMap((file) => file.evidenceRef ? [file.evidenceRef] : []));

      const schema = getMaterialSchema(selectedCategory);
      const chosenSection = manualSectionType.trim() || sectionType || schema.subtypes[0] || "Standard";

      // Sanitize specification keys to avoid invalid field name errors
      const sanitizeKey = (raw: string) => raw.replace(/[^\w\s.\-/():,&+%'#?@!*$^=~;]/g, "").trim();
      const cleanDynamicAnswers: Record<string, string> = {};
      for (const [k, v] of Object.entries(dynamicAnswers)) {
        const cleanK = sanitizeKey(k);
        if (cleanK && v !== undefined && v !== null && v !== "") {
          cleanDynamicAnswers[cleanK] = String(v);
        }
      }

      // Ensure all schema fields have both label and name populated from dynamicAnswers with sanitized keys
      for (const f of schema.fields) {
        const val = dynamicAnswers[f.name] || dynamicAnswers[f.label];
        if (val) {
          cleanDynamicAnswers[f.name] = String(val);
          const cleanLabel = sanitizeKey(f.label);
          if (cleanLabel) {
            cleanDynamicAnswers[cleanLabel] = String(val);
          }
        }
      }

      const resolvedGrade = manualGrade.trim() || grade || dynamicAnswers["grade"] || dynamicAnswers["steelGrade"] || dynamicAnswers["Steel Grade / Standard"] || "";
      const resolvedDimensions = manualDimensions.trim() || dimensions || dynamicAnswers["dimensions"] || dynamicAnswers["Section Designation & Dimensions"] || "Standard";
      const resolvedLength = manualLength.trim() || length || dynamicAnswers["length"] || dynamicAnswers["Standard Section Length"] || "Standard";

      const fullSpecs: Record<string, string> = {
        "Material category": schema.title,
        "Section / Profile": chosenSection,
        ...(resolvedGrade ? { "Grade / Standard": resolvedGrade } : {}),
        ...(resolvedDimensions ? { "Dimensions": resolvedDimensions } : {}),
        ...(resolvedLength ? { "Length": resolvedLength } : {}),
        ...cleanDynamicAnswers,
      };

      const recordInput = buildPassportRecord({
        projectId: targetProject?.id || selectedProjectId,
        materialType: normType as MaterialTypeKey,
        name: isCustomCategory && customMaterialName.trim() ? customMaterialName.trim() : schema.title,
        quantityT: qtyNum,
        originalQuantity: qtyNum,
        originalUnit: unit.toLowerCase(),
        condition: resolvedCondition.toLowerCase().includes("good") ? "good" : "fair",
        grade: "A",
        sectionType: chosenSection,
        dimensions: resolvedDimensions,
        pricePerT: askingPrice,
        availableFrom,
        evidence: photos.filter((photo) => Boolean(photo.ref && (uploadedEvidenceRefs.size === 0 || uploadedEvidenceRefs.has(photo.ref)))),
        geo: projectGeo || targetProject?.geo,
        allowNegotiation: publishingMode === "negotiate",
        isQuickPublished: publishingMode === "quick",
        listingStatus: "published",
        surveyNotes: additionalNotes || undefined,
        specifications: fullSpecs,
        specificationBadges: [schema.title, chosenSection, resolvedCondition],
      });

      const analysisPhotos = analysisFiles.filter((file) => file.kind === "site-photo").slice(0, 3);
      const analysisDocuments = analysisFiles
        .filter((file) => file.kind === "survey-sheet")
        .slice(0, Math.max(0, 3 - analysisPhotos.length));

      const response = await api<PassportCreateResponse>("/passport", "POST", {
        passport: {
          ...recordInput,
        },
        providerAnswers: {
          materialType: normType,
          category: schema.title,
          sectionType: chosenSection,
          dimensions: resolvedDimensions,
          length: resolvedLength,
          ...(resolvedGrade ? { grade: resolvedGrade } : {}),
          quantityT: qtyNum,
          unit,
          condition: resolvedCondition.toLowerCase().includes("good") ? "good" : "fair",
          conditionDescription: resolvedCondition,
          surveyNotes: additionalNotes || "",
          ...cleanDynamicAnswers,
        },
        photos: analysisPhotos.map((file) => ({ ref: file.dataUrl })),
        documents: analysisDocuments.map((file) => ({ ref: file.dataUrl })),
      });

      setCreatedPassport(response.passport);

      // Auto-publish to selected commercial mode immediately
      try {
        await api(`/passport/${encodeURIComponent(response.passport.id)}/publish`, "POST", {
          mode: publishingMode,
        });
        setHasPublished(true);
        setCreatedPassport((prev) => (prev ? {
          ...prev,
          listingStatus: "published",
          allowNegotiation: publishingMode === "negotiate",
          isQuickPublished: publishingMode === "quick",
        } : prev));
      } catch (pubErr) {
        console.warn("Auto-publish failed, fallback to manual in step 7:", pubErr);
      }

      if (respondToRequestId) {
        try {
          await shareMaterialRequestPassportAction(respondToRequestId, response.passport.id);
        } catch {}
      }

      setCurrentStage(7);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 409 && error.body && typeof error.body === "object") {
        const conflicts = "conflicts" in error.body && Array.isArray(error.body.conflicts)
          ? error.body.conflicts.filter(isPassportFieldConflict)
          : [];
        setPassportConflicts(conflicts);
        setPassportSubmissionError(conflicts.length
          ? "Some passport answers conflict with verified information. Review the fields below before retrying."
          : error.message);
      } else {
        setPassportSubmissionError(error instanceof Error ? error.message : "The passport could not be saved.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasLivePricing = pricingResult?.marketData?.status === "external_quotes" || pricingResult?.marketBenchmark?.status === "external_quotes";

  return (
    <div className="min-h-screen pb-24">
      <PageMeta
        title="Add Material | GreenLoop Material Passport"
        description="Create a certified digital Material Passport for your circular reusable construction assets."
      />

      {/* Material Request Context Banner (when responding to a receiver request) */}
      {respondingToRequest && (
        <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-20 pb-4">
          <div className="overflow-hidden rounded-3xl border border-emerald-300/80 bg-gradient-to-br from-[#edf7ef] via-[#f4faf5] to-[#edf7ef] p-5 shadow-xs dark:border-emerald-800/80 dark:from-[#13271a] dark:via-[#162c1e] dark:to-[#13271a] sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#164b2d] px-3 py-1 text-xs font-bold text-white shadow-xs">
                    <span>📦</span> Material Request #{respondingToRequest.id}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {respondingToRequest.status}
                  </span>
                </div>
                <h2 className="font-archivo text-lg font-bold text-[#14261a] dark:text-white sm:text-xl">
                  Requested Material: {respondingToRequest.materialSearchQuery || (MATERIAL_CATEGORIES.find((item) => item.key === respondingToRequest.materialType)?.title ?? respondingToRequest.materialType)}
                </h2>
                <p className="text-xs text-[#4c6352] dark:text-gray-300">
                  📍 Delivery Location: <strong className="text-[#14261a] dark:text-white">{respondingToRequest.location}</strong>
                  {respondingToRequest.notes ? ` · Note: ${respondingToRequest.notes}` : ""}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          METHOD 2: Conversational AI Material Assistant Mode
          ========================================================================= */}
      {method === "chatbot" && (
        <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-20">
          <MaterialPassportChatbot
            onPassportCreated={(passport) => {
              setCreatedPassport(passport);
              setCurrentStage(7);
              setMethod("guided");
            }}
            onSwitchToGuided={() => {
              setMethod("guided");
              setCurrentStage(2);
            }}
          />
        </div>
      )}

      {/* =========================================================================
          STEPPER BAR (Visible in Guided Stages > 6; Stages 2, 3, 4, 5 & 6 have Hero-embedded Steppers)
          ========================================================================= */}
      {method === "guided" && currentStage > 6 && (
        <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-24 sm:pt-28 mb-6 sm:mb-8">
          <div className="flex items-center justify-between">
            {stepperSteps.map((stepItem, idx) => {
              const status = getStepStatus(stepItem.num);
              const isNextLineActive = status === "active" || status === "completed";
              return (
                <div key={stepItem.num} className="flex flex-1 items-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (stepItem.stageTarget < currentStage) {
                        setCurrentStage(stepItem.stageTarget);
                      }
                    }}
                    className={`group flex items-center transition ${
                      stepItem.stageTarget < currentStage ? "cursor-pointer" : "cursor-default"
                    }`}
                  >
                    {status === "active" ? (
                      // Active step capsule pill (matches reference Image 2)
                      <div className="inline-flex items-center gap-2.5 rounded-full bg-[#144a2b] py-1.5 pl-1.5 pr-4 text-white shadow-sm ring-4 ring-[#144a2b]/15">
                        <div className="flex size-6 items-center justify-center rounded-full bg-[#0d341e] text-xs font-bold text-white">
                          {stepItem.num}
                        </div>
                        <span className="text-xs font-bold tracking-wide text-white">
                          {stepItem.label}
                        </span>
                      </div>
                    ) : (
                      // Inactive or completed step
                      <div className="flex flex-col items-center">
                        <div
                          className={`flex size-7 items-center justify-center rounded-full text-xs font-bold transition ${
                            status === "completed"
                              ? "bg-[#144a2b] text-white"
                              : "border border-steel-300 bg-white text-steel-500 shadow-2xs dark:border-steel-700 dark:bg-steel-800 dark:text-steel-400"
                          }`}
                        >
                          {status === "completed" ? "✓" : stepItem.num}
                        </div>
                        <span
                          className={`mt-1.5 text-xs transition ${
                            status === "completed"
                              ? "font-semibold text-steel-700 dark:text-steel-300"
                              : "font-medium text-steel-500 dark:text-steel-400"
                          }`}
                        >
                          {stepItem.label}
                        </span>
                      </div>
                    )}
                  </button>

                  {idx < stepperSteps.length - 1 && (
                    <div
                      className={`h-0.5 flex-1 mx-3 sm:mx-4 transition-colors ${
                        isNextLineActive
                          ? "bg-[#144a2b]"
                          : "bg-steel-200 dark:bg-steel-800"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          SCREEN 2: Select Material (Category Grid) - Touching corners & 75% Box Sizes
          ========================================================================= */}
      {method === "guided" && currentStage === 2 && (
        <motion.div
          key="stage-2"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-0"
        >
          {/* Top Hero Banner - Touching corners with overlay header */}
          <div className="relative overflow-hidden border-b border-steel-800 bg-[#07160d] pt-24 sm:pt-28 pb-16 sm:pb-20 px-4 sm:px-8 xl:px-12 shadow-xl w-full">
            {/* Background Construction Crane Hoisting Steel Beams */}
            <div
              className="absolute inset-0 bg-cover bg-right md:bg-right-top opacity-55 mix-blend-luminosity"
              style={{ backgroundImage: "url('/landing/assets/hero-v2.webp')" }}
            />
            {/* Ambient Dark Green Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#06150c] via-[#091f13]/90 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06150c] via-transparent to-[#06150c]/40" />

            {/* Stepper Bar & Title Container */}
            <div className="relative z-10 mx-auto max-w-6xl">
              <div className="mb-8 sm:mb-10">
                <div className="flex items-center justify-between max-w-3xl">
                  {stepperSteps.map((stepItem, idx) => {
                    const status = getStepStatus(stepItem.num);
                    const isNextLineActive = status === "active" || status === "completed";
                    return (
                      <div key={stepItem.num} className="flex flex-1 items-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (stepItem.stageTarget < currentStage) {
                              setCurrentStage(stepItem.stageTarget);
                            }
                          }}
                          className={`group flex items-center transition ${
                            stepItem.stageTarget < currentStage ? "cursor-pointer" : "cursor-default"
                          }`}
                        >
                          {status === "active" ? (
                            // Active Capsule Pill
                            <div className="inline-flex items-center gap-2 rounded-full bg-[#16733d] py-1.5 pl-1.5 pr-4 text-white shadow-md ring-2 ring-emerald-400/30">
                              <div className="flex size-6 items-center justify-center rounded-full bg-[#0a3a1d] text-xs font-bold text-white">
                                {stepItem.num}
                              </div>
                              <span className="text-xs font-bold tracking-wide text-white">
                                {stepItem.label}
                              </span>
                            </div>
                          ) : (
                            // Inactive Step
                            <div className="flex items-center gap-2">
                              <div
                                className={`flex size-6 sm:size-7 items-center justify-center rounded-full text-xs font-bold transition ${
                                  status === "completed"
                                    ? "bg-[#16733d] text-white"
                                    : "border border-white/30 bg-white/10 text-white/90"
                                }`}
                              >
                                {status === "completed" ? "✓" : stepItem.num}
                              </div>
                              <span
                                className={`text-xs hidden sm:inline transition ${
                                  status === "completed"
                                    ? "font-semibold text-white"
                                    : "font-medium text-white/70"
                                }`}
                              >
                                {stepItem.label}
                              </span>
                            </div>
                          )}
                        </button>

                        {idx < stepperSteps.length - 1 && (
                          <div
                            className={`h-0.5 flex-1 mx-2 sm:mx-4 transition-colors ${
                              isNextLineActive
                                ? "bg-emerald-500/80"
                                : "bg-white/20"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hero Title & Subtitle */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-emerald-400">
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polygon points="12 2 2 7 12 12 22 7 12 2" />
                    <polyline points="2 17 12 22 22 17" />
                    <polyline points="2 12 12 17 22 12" />
                  </svg>
                  <span>LIST YOUR MATERIAL</span>
                </div>

                <h1 className="font-archivo text-3xl sm:text-4xl lg:text-[40px] font-extrabold text-white tracking-tight leading-tight">
                  What are you listing today?
                </h1>

                <p className="text-xs sm:text-sm text-emerald-100/75 max-w-2xl font-normal leading-relaxed">
                  Select the material or building asset category that best describes your inventory.
                </p>
              </div>
            </div>
          </div>

          {/* Body Content - Category Boxes scaled to ~75% */}
          <div className="-mt-10 sm:-mt-12 relative z-20 mx-auto max-w-4xl px-4 sm:px-6 space-y-6">
            {/* Grid of 8 Category Cards (Scaled down ~75% in length & breadth) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {DISPLAY_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.key && !isCustomCategory;
                return (
                  <div
                    key={cat.key}
                    onClick={() => handleSelectCategory(cat.key)}
                    role="button"
                    tabIndex={0}
                    className={`group relative flex cursor-pointer flex-row items-center overflow-hidden rounded-2xl border transition-all duration-200 p-2.5 sm:p-3 bg-white dark:bg-[#15231a] ${
                      isSelected
                        ? "border-[#144a2b] ring-2 ring-[#144a2b]/25 shadow-md dark:border-emerald-500"
                        : "border-[#e3ebe4] hover:border-[#144a2b]/60 hover:shadow-md dark:border-steel-800 dark:hover:border-steel-700"
                    }`}
                  >
                    {/* Left: Material Photo - 75% length & breadth */}
                    <div className="relative w-28 sm:w-34 h-24 sm:h-26 shrink-0 overflow-hidden rounded-xl bg-steel-100 dark:bg-steel-800">
                      <img
                        src={cat.imageSrc}
                        alt={cat.title}
                        onError={(e) => {
                          if (cat.fallbackSrc && e.currentTarget.src !== cat.fallbackSrc) {
                            e.currentTarget.src = cat.fallbackSrc;
                          }
                        }}
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {isSelected && (
                        <div className="absolute top-2 right-2 flex size-5.5 items-center justify-center rounded-full bg-[#144a2b] text-white shadow-md ring-2 ring-white">
                          <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Right: Card Body */}
                    <div className="flex-1 flex flex-col justify-between pl-3 sm:pl-3.5 pr-1 min-w-0 py-0.5">
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          {/* Category Icon Badge in Rounded Mint Box */}
                          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#eef7f0] text-[#16733d] dark:bg-[#1b3523] dark:text-emerald-400">
                            {cat.icon}
                          </div>
                          {/* Action > Button */}
                          <div
                            className={`flex size-6.5 shrink-0 items-center justify-center rounded-full transition-all ${
                              isSelected
                                ? "bg-[#144a2b] text-white"
                                : "bg-steel-100 text-steel-400 group-hover:bg-[#144a2b] group-hover:text-white dark:bg-steel-800 dark:text-steel-300"
                            }`}
                          >
                            <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                              <path d="m9 18 6-6-6-6" />
                            </svg>
                          </div>
                        </div>

                        <h3 className="font-archivo text-sm sm:text-base font-bold text-[#1a2e22] dark:text-white mt-1.5 leading-snug">
                          {cat.title}
                        </h3>

                        <p className="text-[11px] sm:text-xs text-steel-600 dark:text-steel-400 mt-0.5 line-clamp-2 leading-relaxed">
                          {cat.subtitle}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Slot 8: Other / Custom Reusable Asset Card */}
              <div
                onClick={() => setIsCustomCategory(true)}
                role="button"
                tabIndex={0}
                className={`group relative flex cursor-pointer flex-col justify-center overflow-hidden rounded-2xl border-2 transition-all duration-200 p-3 sm:p-3.5 ${
                  isCustomCategory
                    ? "border-[#144a2b] bg-[#edf7f0] ring-2 ring-[#144a2b]/25 shadow-md dark:border-emerald-500 dark:bg-[#16271c]"
                    : "border-dashed border-[#b6d7bf] bg-[#f7faf8] hover:border-[#144a2b]/60 hover:shadow-md dark:border-steel-700 dark:bg-[#15231a]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#ddf2e3] text-[#144a2b] font-bold text-lg dark:bg-[#1a3825] dark:text-emerald-300">
                    +
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-archivo text-sm sm:text-base font-bold text-[#192f23] dark:text-white leading-snug">
                      Other / Custom Reusable Asset
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#5a7061] dark:text-steel-400 mt-0.5 leading-relaxed truncate">
                      Solar PV panels, Copper busbars, Reclaimed marble, Industrial tanks, etc.
                    </p>
                  </div>
                </div>

                {isCustomCategory && (
                  <div className="mt-3 pt-2.5 border-t border-[#b6d7bf]/50 space-y-1">
                    <input
                      type="text"
                      value={customMaterialName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomMaterialName(val);
                        const schema = getMaterialSchema(val);
                        if (schema && schema.category !== "steel") {
                          setSelectedCategory(schema.category);
                        }
                      }}
                      placeholder="Enter custom material name (e.g. Plastic Water Storage Tank, 540W Solar Modules)..."
                      className={`w-full rounded-xl border px-3 py-1.5 text-xs text-gray-800 dark:bg-[#131f17] dark:text-white ${
                        !customMaterialName.trim() ? "border-red-400 ring-2 ring-red-400/20 bg-red-50/30" : "border-[#c9d9cb] bg-white"
                      }`}
                      autoFocus
                    />
                    {!customMaterialName.trim() && (
                      <p className="text-[10px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-1">
                        <span>⚠️</span> Material name is required. Suggestion: Enter a descriptive name like "540W Solar Modules" or "Heavy Industrial Tank".
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Navigation Bar */}
            <div className="flex items-center justify-between pt-6 border-t border-steel-200 dark:border-steel-800">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-bold text-[#1e3024] hover:bg-steel-50 transition shadow-2xs dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
              >
                ‹ Back
              </button>
              <button
                type="button"
                disabled={isCustomCategory && !customMaterialName.trim()}
                onClick={() => setCurrentStage(3)}
                className="rounded-xl bg-[#144a2b] hover:bg-[#103a22] px-6 py-2.5 text-xs font-bold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-2"
              >
                <span>Continue to Location</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SCREEN 3: Enter Location (Project & Map) - Touching corners
          ========================================================================= */}
      {method === "guided" && currentStage === 3 && (
        <motion.div
          key="stage-3"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-0"
        >
          {/* Top Hero Banner - Touching corners with overlay header */}
          <div className="relative overflow-hidden border-b border-steel-800 bg-[#07160d] pt-24 sm:pt-28 pb-16 sm:pb-20 px-4 sm:px-8 xl:px-12 shadow-xl w-full">
            {/* Background Construction Framework / Scaffolding */}
            <div
              className="absolute inset-0 bg-cover bg-right md:bg-right-top opacity-55 mix-blend-luminosity"
              style={{ backgroundImage: "url('/landing/assets/hero-v2.webp')" }}
            />
            {/* Ambient Dark Green Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#06150c] via-[#091f13]/90 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06150c] via-transparent to-[#06150c]/40" />

            {/* Stepper Bar & Title Container */}
            <div className="relative z-10 mx-auto max-w-6xl">
              <div className="mb-8 sm:mb-10">
                <div className="flex items-center justify-between max-w-3xl">
                  {stepperSteps.map((stepItem, idx) => {
                    const status = getStepStatus(stepItem.num);
                    return (
                      <div key={stepItem.num} className="flex flex-1 items-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (stepItem.stageTarget < currentStage) {
                              setCurrentStage(stepItem.stageTarget);
                            }
                          }}
                          className={`group flex items-center transition ${
                            stepItem.stageTarget < currentStage ? "cursor-pointer" : "cursor-default"
                          }`}
                        >
                          {status === "active" ? (
                            // Active Capsule Pill (Step 2 Location)
                            <div className="inline-flex items-center gap-2 rounded-full bg-[#34d399] py-1.5 pl-1.5 pr-4 text-[#062413] shadow-md ring-2 ring-emerald-300/40">
                              <div className="flex size-6 items-center justify-center rounded-full bg-[#0a3a1d] text-xs font-bold text-white">
                                {stepItem.num}
                              </div>
                              <span className="text-xs font-extrabold tracking-wide text-[#062413]">
                                {stepItem.label}
                              </span>
                            </div>
                          ) : (
                            // Inactive or Completed Step
                            <div className="flex items-center gap-2">
                              <div
                                className={`flex size-6 sm:size-7 items-center justify-center rounded-full text-xs font-bold transition ${
                                  status === "completed"
                                    ? "bg-[#16733d] text-white"
                                    : "border border-white/30 bg-white/10 text-white/90"
                                }`}
                              >
                                {status === "completed" ? "✓" : stepItem.num}
                              </div>
                              <span
                                className={`text-xs hidden sm:inline transition ${
                                  status === "completed"
                                    ? "font-semibold text-white"
                                    : "font-medium text-white/70"
                                }`}
                              >
                                {stepItem.label}
                              </span>
                            </div>
                          )}
                        </button>

                        {idx < stepperSteps.length - 1 && (
                          <div
                            className={`h-0.5 flex-1 mx-2 sm:mx-4 transition-colors ${
                              idx === 0
                                ? "bg-emerald-500/80"
                                : "bg-white/20"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hero Title & Subtitle (Matches Image 3) */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-emerald-400">
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <span>MATERIAL LOCATION</span>
                </div>

                <h1 className="font-archivo text-3xl sm:text-4xl lg:text-[40px] font-extrabold text-white tracking-tight leading-tight">
                  Where is this material <span className="text-emerald-400">located?</span>
                </h1>

                <p className="text-xs sm:text-sm text-emerald-100/75 max-w-2xl font-normal leading-relaxed">
                  Choose the project and mark the exact location of the material.
                </p>
              </div>
            </div>
          </div>

          {/* Body Content */}
          <div className="-mt-10 sm:-mt-12 relative z-20 mx-auto max-w-6xl px-4 sm:px-6 space-y-6">
            {/* Main Unified Location Card (matches Image 3) */}
            <div className="rounded-3xl border border-[#e2ece5] bg-white p-5 sm:p-7 shadow-xs dark:border-steel-800 dark:bg-[#15231a]">
            {/* Top 2-Column Section: Project & Location Controls on Left, Map on Right */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (5 Cols) */}
              <div className="lg:col-span-5 space-y-6">
                {/* 1. Project Section */}
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ea] text-[#144a2b] shadow-2xs dark:bg-[#1a3824] dark:text-emerald-300">
                        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="12 2 2 7 12 12 22 7 12 2" />
                          <polyline points="2 17 12 22 22 17" />
                          <polyline points="2 12 12 17 22 12" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="font-archivo text-base font-bold text-[#192f23] dark:text-white leading-tight">
                          Project
                        </h3>
                        <p className="text-xs text-[#5a7061] dark:text-steel-400 mt-0.5">
                          Select the project for this listing.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowNewProjectModal(true)}
                      className="rounded-xl border border-steel-300 bg-white px-3 py-1.5 text-xs font-bold text-[#144a2b] hover:bg-steel-50 transition shadow-2xs dark:border-steel-700 dark:bg-[#1b2d20] dark:text-emerald-400"
                    >
                      + New Project
                    </button>
                  </div>

                  {/* Project Dropdown */}
                  <div className="relative mt-3">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-steel-400 dark:text-steel-500">
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
                        <line x1="9" y1="22" x2="9" y2="22.01" />
                        <line x1="15" y1="22" x2="15" y2="22.01" />
                        <line x1="9" y1="6" x2="9" y2="6.01" />
                        <line x1="15" y1="6" x2="15" y2="6.01" />
                        <line x1="9" y1="10" x2="9" y2="10.01" />
                        <line x1="15" y1="10" x2="15" y2="10.01" />
                        <line x1="9" y1="14" x2="9" y2="14.01" />
                        <line x1="15" y1="14" x2="15" y2="14.01" />
                        <line x1="9" y1="18" x2="9" y2="18.01" />
                        <line x1="15" y1="18" x2="15" y2="18.01" />
                      </svg>
                    </div>
                    <select
                      value={selectedProjectId}
                      onChange={(e) => {
                        setSelectedProjectId(e.target.value);
                        const p = dataset.projects.find((proj) => proj.id === e.target.value);
                        if (p) {
                          setLocationAddress(p.location);
                          if (p.geo) setProjectGeo(p.geo);
                        }
                      }}
                      className="w-full appearance-none rounded-xl border border-[#c9d9cb] bg-white py-2.5 pl-10 pr-9 text-xs font-semibold text-gray-800 focus:border-[#144a2b] focus:outline-none dark:border-steel-700 dark:bg-[#15231a] dark:text-white"
                    >
                      {ownedProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {p.location}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-steel-400">
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* 2. Material Location Section */}
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ea] text-[#144a2b] shadow-2xs dark:bg-[#1a3824] dark:text-emerald-300">
                      <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                    </div>
                    <div>
                      <h3 className="font-archivo text-base font-bold text-[#192f23] dark:text-white leading-tight">
                        Material Location
                      </h3>
                      <p className="text-xs text-[#5a7061] dark:text-steel-400 mt-0.5">
                        Mark the exact location of the material.
                      </p>
                    </div>
                  </div>

                  {/* Toggle Pill Buttons: Pick on Map & Current Location */}
                  <div className="flex items-center gap-3 mt-4">
                    <button
                      type="button"
                      className="inline-flex items-center gap-2 rounded-xl bg-[#144a2b] px-4 py-2.5 text-xs font-bold text-white shadow-sm ring-2 ring-[#144a2b]/20 transition"
                    >
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                        <line x1="9" y1="3" x2="9" y2="18" />
                        <line x1="15" y1="6" x2="15" y2="21" />
                      </svg>
                      <span>Pick on Map</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={isDetectingCurrentLocation}
                      className="inline-flex items-center gap-2 rounded-xl border border-steel-300 bg-white px-4 py-2.5 text-xs font-semibold text-steel-700 hover:bg-[#edf5ec] hover:text-[#144a2b] hover:border-[#8cb998] transition shadow-2xs disabled:opacity-60 dark:border-steel-700 dark:bg-[#1b2d20] dark:text-steel-300"
                    >
                      {isDetectingCurrentLocation ? (
                        <svg className="size-4 animate-spin text-[#144a2b] dark:text-emerald-400" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4 text-[#144a2b] dark:text-emerald-400">
                          <circle cx="12" cy="12" r="7" />
                          <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                          <line x1="12" y1="2" x2="12" y2="5" />
                          <line x1="12" y1="19" x2="12" y2="22" />
                          <line x1="2" y1="12" x2="5" y2="12" />
                          <line x1="19" y1="12" x2="22" y2="12" />
                        </svg>
                      )}
                      <span>{isDetectingCurrentLocation ? "Locating…" : "Current Location"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column (7 Cols): Map */}
              <div className="lg:col-span-7">
                <div className="overflow-hidden rounded-2xl border border-[#dfe5dc] bg-steel-100 dark:border-steel-800 dark:bg-steel-900 shadow-inner">
                  <InteractiveLocationMap
                    geo={projectGeo}
                    address={locationAddress}
                    height="290px"
                    hideHeader={true}
                    hideFooter={true}
                    onLocationChange={(newGeo, newAddress) => {
                      setProjectGeo(newGeo);
                      if (newAddress) setLocationAddress(newAddress);
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Bottom Full-Width Row: SELECTED LOCATION Banner (matching Image 3) */}
            <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-[#dcebe0] bg-[#f4f9f5] p-4 dark:border-steel-800 dark:bg-[#16271c]">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#dff0e4] text-[#144a2b] dark:bg-[#1e3c27] dark:text-emerald-300">
                  <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#5a7061] dark:text-steel-400">
                    SELECTED LOCATION
                  </p>
                  <p className="font-archivo text-sm font-bold text-[#192f23] dark:text-white truncate mt-0.5">
                    {locationAddress || "Anand Singh Rawat Marg, Rohini, Delhi, Delhi"}
                  </p>
                  <p className="text-xs text-steel-500 dark:text-steel-400 font-mono mt-0.5">
                    Coordinates: {projectGeo?.lat ? projectGeo.lat.toFixed(5) : "28.70410"}, {projectGeo?.lng ? projectGeo.lng.toFixed(5) : "77.10250"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const input = prompt("Refine or enter new address:", locationAddress);
                  if (input) setLocationAddress(input);
                }}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl border border-steel-300 bg-white px-4 py-2 text-xs font-semibold text-[#192f23] hover:bg-steel-50 transition shadow-2xs dark:border-steel-700 dark:bg-[#1b2d20] dark:text-white"
              >
                <svg className="size-3.5 text-steel-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
                <span>Change Location</span>
              </button>
            </div>
          </div>

          {/* Navigation Bar */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setCurrentStage(2)}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition shadow-2xs dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ‹ Back
            </button>
            <div className="flex items-center gap-2">
              {(!locationAddress.trim() || locationAddress.trim().length < 3) && (
                <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  ⚠️ Site address required
                </span>
              )}
              <button
                type="button"
                disabled={!locationAddress.trim() || locationAddress.trim().length < 3}
                onClick={() => setCurrentStage(4)}
                className="rounded-xl bg-[#144a2b] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1c623a] disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-2"
              >
                <span>Continue to Photos</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
      )}

      {/* =========================================================================
          SCREEN 4: Upload Photos (Photos & Documents) - Touching corners
          ========================================================================= */}
      {method === "guided" && currentStage === 4 && (
        <motion.div
          key="stage-4"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-0"
        >
          {/* Top Hero Banner - Touching corners with overlay header */}
          <div className="relative overflow-hidden border-b border-steel-800 bg-[#07160d] pt-24 sm:pt-28 pb-16 sm:pb-20 px-4 sm:px-8 xl:px-12 shadow-xl w-full">
            {/* Background Construction Framework / Scaffolding */}
            <div
              className="absolute inset-0 bg-cover bg-right md:bg-right-top opacity-55 mix-blend-luminosity"
              style={{ backgroundImage: "url('/landing/assets/hero-v2.webp')" }}
            />
            {/* Ambient Dark Green Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#06150c] via-[#091f13]/90 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06150c] via-transparent to-[#06150c]/40" />

            {/* Stepper Bar & Title Container */}
            <div className="relative z-10 mx-auto max-w-6xl">
              <div className="mb-8 sm:mb-10">
                <div className="flex items-center justify-between max-w-3xl">
                  {stepperSteps.map((stepItem, idx) => {
                    const status = getStepStatus(stepItem.num);
                    return (
                      <div key={stepItem.num} className="flex flex-1 items-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (stepItem.stageTarget < currentStage) {
                              setCurrentStage(stepItem.stageTarget);
                            }
                          }}
                          className={`group flex items-center transition ${
                            stepItem.stageTarget < currentStage ? "cursor-pointer" : "cursor-default"
                          }`}
                        >
                          {status === "active" ? (
                            // Active Capsule Pill (Step 3 Photos)
                            <div className="inline-flex items-center gap-2 rounded-full bg-[#34d399] py-1.5 pl-1.5 pr-4 text-[#062413] shadow-md ring-2 ring-emerald-300/40">
                              <div className="flex size-6 items-center justify-center rounded-full bg-[#0a3a1d] text-xs font-bold text-white">
                                {stepItem.num}
                              </div>
                              <span className="text-xs font-extrabold tracking-wide text-[#062413]">
                                {stepItem.label}
                              </span>
                            </div>
                          ) : (
                            // Inactive or Completed Step
                            <div className="flex items-center gap-2">
                              <div
                                className={`flex size-6 sm:size-7 items-center justify-center rounded-full text-xs font-bold transition ${
                                  status === "completed"
                                    ? "bg-[#16733d] text-white"
                                    : "border border-white/30 bg-white/10 text-white/90"
                                }`}
                              >
                                {status === "completed" ? "✓" : stepItem.num}
                              </div>
                              <span
                                className={`text-xs hidden sm:inline transition ${
                                  status === "completed"
                                    ? "font-semibold text-white"
                                    : "font-medium text-white/70"
                                }`}
                              >
                                {stepItem.label}
                              </span>
                            </div>
                          )}
                        </button>

                        {idx < stepperSteps.length - 1 && (
                          <div
                            className={`h-0.5 flex-1 mx-2 sm:mx-4 transition-colors ${
                              idx < 2
                                ? "bg-emerald-500/80"
                                : "bg-white/20"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hero Title & Subtitle */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-emerald-400">
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                    <circle cx="12" cy="13" r="3" />
                  </svg>
                  <span>MATERIAL LISTING</span>
                </div>

                <h1 className="font-archivo text-3xl sm:text-4xl lg:text-[40px] font-extrabold text-white tracking-tight leading-tight">
                  Add Material Photos &amp; <span className="text-emerald-400">Documents</span>
                </h1>

                <p className="text-xs sm:text-sm text-emerald-100/75 max-w-2xl font-normal leading-relaxed">
                  Upload clear photos and relevant documents to help with verification and faster matching.
                </p>
              </div>
            </div>
          </div>

          {/* Body Content */}
          <div className="-mt-10 sm:-mt-12 relative z-20 mx-auto max-w-6xl px-4 sm:px-6 space-y-6">

          {/* AI Photo Validation Alerts & Feedback */}
          {isAnalyzingPhoto && (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-3.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
              <svg className="size-4 animate-spin text-[#164b2d] dark:text-emerald-400" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              <span>Analyzing uploaded photograph...</span>
            </div>
          )}

          {photoValidationStatus === "mismatch" && (
            <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <span className="text-xl shrink-0">⚠️</span>
                <div className="flex-1 space-y-1">
                  <p className="font-bold text-sm text-red-800 dark:text-red-300">
                    Photograph Validation Issue Detected
                  </p>
                  <p className="text-red-700 dark:text-red-200 leading-relaxed font-medium">
                    {photoMismatchWarning}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1 pl-7">
                {detectedPhotoCategory && detectedPhotoCategory !== selectedCategory && detectedPhotoCategory !== "invalid" && (
                  <button
                    type="button"
                    onClick={() => handleSwitchCategoryToDetected(detectedPhotoCategory)}
                    className="rounded-xl bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-800 transition"
                  >
                    Switch category to {detectedPhotoMaterial || detectedPhotoCategory}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearPhotos}
                  className="rounded-xl border border-red-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 dark:border-red-700 dark:bg-[#1f1616] dark:text-red-200"
                >
                  Remove photo & upload correct one
                </button>
              </div>
            </div>
          )}

          {photoValidationStatus === "unavailable" && (
            <div role="status" className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold text-sm">Photo not verified</p>
                <p className="mt-1 leading-relaxed">{photoMismatchWarning}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void validatePhotosWithAI(analysisFiles)}
                  disabled={isAnalyzingPhoto || analysisFiles.length === 0}
                  className="rounded-xl border border-amber-400 bg-white px-3.5 py-2 font-bold text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-700 dark:bg-[#211b10] dark:text-amber-100"
                >
                  {isAnalyzingPhoto ? "Analyzing…" : "Retry photo analysis"}
                </button>
                <button
                  type="button"
                  onClick={handleContinueWithManualReview}
                  disabled={uploading || photos.length === 0}
                  className="rounded-xl bg-[#144a2b] px-3.5 py-2 font-bold text-white transition hover:bg-[#103a22] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Continue with manual review
                </button>
              </div>
            </div>
          )}

          {photoValidationStatus === "valid" && passportAnalysis?.vision && (
            <div className="rounded-2xl border border-emerald-300 bg-[#f4faf5] p-3.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-[#13281c] dark:text-emerald-200">
              <div className="flex items-center gap-2 font-bold text-sm text-[#144a2b] dark:text-emerald-300">
                <span>✓ Verified Photograph:</span>
                <span>{passportAnalysis.vision.detectedType}</span>
              </div>
              {passportAnalysis.vision.visualObservations?.length > 0 && (
                <p className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-300 pl-4">
                  AI Visual Findings: {passportAnalysis.vision.visualObservations.join(" · ")}
                </p>
              )}
            </div>
          )}

          {/* Main 2-Column Section (Matches Image 3) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Main Card (8 cols) */}
            <div className="lg:col-span-8 rounded-3xl border border-[#e2ece5] bg-white p-5 sm:p-7 shadow-xs dark:border-steel-800 dark:bg-[#15231a] space-y-6">
              {/* Media Tabs: Photos vs Documents */}
              <div className="flex items-center gap-2 border-b border-steel-100 pb-4 dark:border-steel-800">
                <button
                  type="button"
                  onClick={() => setMediaTab("photos")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    mediaTab === "photos"
                      ? "bg-[#e6f4ea] text-[#144a2b] ring-1 ring-emerald-500/20 shadow-2xs dark:bg-[#1a3824] dark:text-emerald-300"
                      : "text-steel-600 hover:text-steel-900 hover:bg-steel-50 dark:text-steel-400 dark:hover:text-white dark:hover:bg-steel-800"
                  }`}
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                    <circle cx="12" cy="13" r="3" />
                  </svg>
                  <span>Photos</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMediaTab("documents")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    mediaTab === "documents"
                      ? "bg-[#e6f4ea] text-[#144a2b] ring-1 ring-emerald-500/20 shadow-2xs dark:bg-[#1a3824] dark:text-emerald-300"
                      : "text-steel-600 hover:text-steel-900 hover:bg-steel-50 dark:text-steel-400 dark:hover:text-white dark:hover:bg-steel-800"
                  }`}
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                  <span>Documents</span>
                </button>
              </div>

              {/* Hidden File Inputs */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files, "site-photo")}
              />
              <input
                type="file"
                ref={docInputRef}
                accept=".pdf,.doc,.docx,image/*"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files, "survey-sheet")}
              />

              {/* Drag & Drop Upload Dropzone (Matches Image 3) */}
              <div
                onClick={() => {
                  if (mediaTab === "photos") {
                    fileInputRef.current?.click();
                  } else {
                    docInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleFileUpload(e.dataTransfer.files, mediaTab === "photos" ? "site-photo" : "survey-sheet");
                  }
                }}
                className="group cursor-pointer rounded-2xl border-2 border-dashed border-[#b6d7bf] bg-[#f9fbf9] p-8 text-center transition hover:border-[#144a2b] hover:bg-[#edf5ee] dark:border-steel-700 dark:bg-[#132218] dark:hover:border-emerald-500"
              >
                <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-[#e6f4ea] text-[#16733d] transition group-hover:scale-105 dark:bg-[#1a3824] dark:text-emerald-300">
                  <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
                    <path d="M12 12v9" />
                    <path d="m16 16-4-4-4 4" />
                  </svg>
                </div>

                <p className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                  Drag & drop {mediaTab === "photos" ? "photos" : "documents"} here, or{" "}
                  <span className="text-[#16733d] underline dark:text-emerald-400">browse</span>
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-steel-400">
                  {mediaTab === "photos"
                    ? "JPG, PNG, WebP • Up to 10 MB each"
                    : "PDF, DOC, DOCX, Images • Up to 25 MB each"}
                </p>
              </div>

              {/* Uploaded Photos Section (Matches Image 3) */}
              {mediaTab === "photos" && (
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                      Uploaded Photos ({photos.filter(p => p.kind === "site-photo").length})
                    </h3>
                    <div className="flex items-center gap-3">
                      {photos.filter(p => p.kind === "site-photo").length === 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const sampleList: Evidence[] = [
                              { kind: "site-photo", label: "structural-steel-beams.jpg", ref: "/images/site/steel-beams.jpg", recordedAt: new Date().toISOString() },
                              { kind: "site-photo", label: "structural-steel-lot.jpg", ref: "/images/materials/structural-steel-lot.jpg", recordedAt: new Date().toISOString() },
                              { kind: "site-photo", label: "reclaimed-steel-plates.webp", ref: "/landing/assets/beam-product.webp", recordedAt: new Date().toISOString() },
                            ];
                            setPhotos(sampleList);
                            setPhotoValidationStatus("valid");
                          }}
                          className="text-xs font-semibold text-[#16733d] hover:underline dark:text-emerald-400"
                        >
                          + Load sample photos
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-bold text-[#16733d] hover:underline cursor-pointer dark:text-emerald-400"
                      >
                        + Add More
                      </button>
                    </div>
                  </div>

                  {photos.filter(p => p.kind === "site-photo").length === 0 ? (
                    <div className="rounded-xl border border-dashed border-steel-200 p-6 text-center text-xs text-gray-500 dark:border-steel-800 dark:text-steel-400">
                      No photos uploaded yet. Drop photos above or click browse to add.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      {photos.filter(p => p.kind === "site-photo").map((item, idx) => (
                        <div
                          key={idx}
                          className="group relative h-28 sm:h-32 overflow-hidden rounded-2xl border border-steel-200 bg-steel-100 shadow-2xs dark:border-steel-700 dark:bg-steel-800"
                        >
                          <img src={item.ref} alt={item.label} className="size-full object-cover" />
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-white text-gray-700 shadow-md transition hover:bg-red-600 hover:text-white"
                            title="Remove photo"
                          >
                            <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                              <line x1="18" y1="6" x2="6" y2="18" />
                              <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>
                          {idx === 0 && (
                            <span className="absolute bottom-2 left-2 rounded-md bg-[#164b2d]/90 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                              Main photo
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Uploaded Documents Section */}
              {mediaTab === "documents" && (
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                      Uploaded Documents ({photos.filter(p => p.kind === "survey-sheet").length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => docInputRef.current?.click()}
                      className="text-xs font-bold text-[#16733d] hover:underline cursor-pointer dark:text-emerald-400"
                    >
                      + Add More
                    </button>
                  </div>

                  {photos.filter(p => p.kind === "survey-sheet").length === 0 ? (
                    <div className="rounded-xl border border-dashed border-steel-200 p-6 text-center text-xs text-gray-500 dark:border-steel-800 dark:text-steel-400">
                      No documents uploaded yet (optional test certificates, invoices, bill of lading).
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {photos.filter(p => p.kind === "survey-sheet").map((doc, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-xl border border-steel-200 bg-[#f9fbf9] p-3 text-xs dark:border-steel-700 dark:bg-[#132218]"
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <span className="text-lg">📄</span>
                            <span className="font-semibold text-gray-800 dark:text-white truncate">{doc.label}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            className="text-red-600 hover:text-red-800 text-xs font-bold px-2 py-1"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Column / Sidebar (4 cols) (Matches Image 3) */}
            <div className="lg:col-span-4 space-y-5">
              {/* Card 1: Tips for better results */}
              <div className="rounded-3xl border border-[#e2ece5] bg-white p-5 sm:p-6 shadow-xs dark:border-steel-800 dark:bg-[#15231a]">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ea] text-[#144a2b] dark:bg-[#1a3824] dark:text-emerald-300">
                    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2v2" />
                      <path d="M12 20v2" />
                      <path d="m4.93 4.93 1.41 1.41" />
                      <path d="m17.66 17.66 1.41 1.41" />
                      <path d="M2 12h2" />
                      <path d="M20 12h2" />
                      <path d="m6.34 17.66-1.41 1.41" />
                      <path d="m19.07 4.93-1.41 1.41" />
                      <circle cx="12" cy="12" r="4" />
                    </svg>
                  </div>
                  <h3 className="font-archivo text-sm font-bold text-[#192f23] dark:text-white">
                    Tips for better results
                  </h3>
                </div>

                <ul className="mt-4 space-y-2.5 text-xs text-gray-700 dark:text-steel-300">
                  <li className="flex items-start gap-2.5">
                    <span className="font-bold text-[#16733d] dark:text-emerald-400">✓</span>
                    <span>Upload clear, well-lit photos</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-bold text-[#16733d] dark:text-emerald-400">✓</span>
                    <span>Show labels, markings or dimensions (if available)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-bold text-[#16733d] dark:text-emerald-400">✓</span>
                    <span>Capture material from multiple angles</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-bold text-[#16733d] dark:text-emerald-400">✓</span>
                    <span>Add relevant documents (test reports, invoices, etc.)</span>
                  </li>
                </ul>
              </div>

              {/* Card 2: Accepted File Types */}
              <div className="rounded-3xl border border-[#e2ece5] bg-white p-5 sm:p-6 shadow-xs dark:border-steel-800 dark:bg-[#15231a]">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ea] text-[#144a2b] dark:bg-[#1a3824] dark:text-emerald-300">
                    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <h3 className="font-archivo text-sm font-bold text-[#192f23] dark:text-white">
                    Accepted File Types
                  </h3>
                </div>

                <div className="mt-4 flex flex-col gap-2.5">
                  <div className="flex items-center gap-2.5 rounded-xl border border-steel-200 bg-[#f9fbf9] px-3.5 py-2.5 text-xs text-gray-700 dark:border-steel-700 dark:bg-[#132218] dark:text-steel-300">
                    <svg className="size-4 text-steel-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <span><strong className="font-semibold text-gray-900 dark:text-white">Photos:</strong> JPG, PNG, WebP</span>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-steel-200 bg-[#f9fbf9] px-3.5 py-2.5 text-xs text-gray-700 dark:border-steel-700 dark:bg-[#132218] dark:text-steel-300">
                    <svg className="size-4 text-steel-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                      <polyline points="10 9 9 9 8 9" />
                    </svg>
                    <span><strong className="font-semibold text-gray-900 dark:text-white">Documents:</strong> PDF, DOC, DOCX, Images</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Bar (Matches Image 3) */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-6 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => setCurrentStage(3)}
              className="w-full sm:w-auto rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition shadow-2xs dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ← Back
            </button>
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              {photos.length === 0 && (
                <span className="text-xs text-[#c05621] dark:text-amber-400 font-semibold">
                  Upload at least 1 photo to continue
                </span>
              )}
              {photoValidationStatus === "mismatch" && (
                <span className="text-xs text-red-600 dark:text-red-400 font-bold">
                  Resolve photograph mismatch before proceeding
                </span>
              )}
              <button
                type="button"
                disabled={photos.length === 0 || photoValidationStatus === "mismatch" || isAnalyzingPhoto || uploading}
                onClick={handlePassportAnalyze}
                className="w-full sm:w-auto rounded-xl bg-[#144a2b] hover:bg-[#103a22] px-6 py-2.5 text-xs font-bold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
              >
                <span>{isAnalyzingPhoto ? "Analyzing photo..." : "Continue to Details"}</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
      )}

      {/* =========================================================================
          SCREEN 5: AI Material-Specific Questions - Touching corners
          ========================================================================= */}
      {method === "guided" && currentStage === 5 && (
        <motion.div
          key="stage-5"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-0"
        >
          {/* Top Hero Banner - Touching corners with overlay header */}
          <div className="relative overflow-hidden border-b border-steel-800 bg-[#07160d] pt-24 sm:pt-28 pb-16 sm:pb-20 px-4 sm:px-8 xl:px-12 shadow-xl w-full">
            {/* Background Construction Framework / Scaffolding */}
            <div
              className="absolute inset-0 bg-cover bg-right md:bg-right-top opacity-55 mix-blend-luminosity"
              style={{ backgroundImage: "url('/landing/assets/hero-v2.webp')" }}
            />
            {/* Ambient Dark Green Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#06150c] via-[#091f13]/90 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06150c] via-transparent to-[#06150c]/40" />

            {/* Stepper Bar & Title Container */}
            <div className="relative z-10 mx-auto max-w-6xl">
              <div className="mb-8 sm:mb-10">
                <div className="flex items-center justify-between max-w-3xl">
                  {stepperSteps.map((stepItem, idx) => {
                    const status = getStepStatus(stepItem.num);
                    return (
                      <div key={stepItem.num} className="flex flex-1 items-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (stepItem.stageTarget < currentStage) {
                              setCurrentStage(stepItem.stageTarget);
                            }
                          }}
                          className={`group flex items-center transition ${
                            stepItem.stageTarget < currentStage ? "cursor-pointer" : "cursor-default"
                          }`}
                        >
                          {status === "active" ? (
                            // Active Capsule Pill (Step 4 Details)
                            <div className="inline-flex items-center gap-2 rounded-full bg-[#34d399] py-1.5 pl-1.5 pr-4 text-[#062413] shadow-md ring-2 ring-emerald-300/40">
                              <div className="flex size-6 items-center justify-center rounded-full bg-[#0a3a1d] text-xs font-bold text-white">
                                {stepItem.num}
                              </div>
                              <span className="text-xs font-extrabold tracking-wide text-[#062413]">
                                {stepItem.label}
                              </span>
                            </div>
                          ) : (
                            // Inactive or Completed Step
                            <div className="flex items-center gap-2">
                              <div
                                className={`flex size-6 sm:size-7 items-center justify-center rounded-full text-xs font-bold transition ${
                                  status === "completed"
                                    ? "bg-[#16733d] text-white"
                                    : "border border-white/30 bg-white/10 text-white/90"
                                }`}
                              >
                                {status === "completed" ? "✓" : stepItem.num}
                              </div>
                              <span
                                className={`text-xs hidden sm:inline transition ${
                                  status === "completed"
                                    ? "font-semibold text-white"
                                    : "font-medium text-white/70"
                                }`}
                              >
                                {stepItem.label}
                              </span>
                            </div>
                          )}
                        </button>

                        {idx < stepperSteps.length - 1 && (
                          <div
                            className={`h-0.5 flex-1 mx-2 sm:mx-4 transition-colors ${
                              idx < 3
                                ? "bg-emerald-500/80"
                                : "bg-white/20"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hero Title & Subtitle (Matches target design) */}
              <div className="space-y-2">
                <h1 className="font-archivo text-2xl sm:text-3xl lg:text-[36px] font-extrabold text-white tracking-tight leading-tight">
                  <span className="text-[#34d399]">AI</span> Material-Specific Questions
                </h1>

                <p className="text-xs sm:text-sm text-white/80 max-w-2xl font-normal leading-relaxed">
                  Answer a few targeted questions based on your selected material. AI suggestions are pre-filled from your photos.
                </p>
              </div>
            </div>
          </div>

          {/* Body Content */}
          <div className="-mt-10 sm:-mt-12 relative z-20 mx-auto max-w-6xl px-4 sm:px-6 space-y-6">

          {/* 2-Column Questionnaire Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Selected Material & Sub-step Navigation (4 Cols) */}
            <div className="lg:col-span-4 space-y-4">
              {/* Card 1: Selected Material */}
              <div className="rounded-3xl border border-[#e2ece5] bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#15231a] space-y-4">
                {/* Header with Icon, Title and Edit link */}
                <div className="flex items-center justify-between pb-3 border-b border-steel-100 dark:border-steel-800">
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-[#e6f7ee] text-[#144a2b] text-xs">
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="12 2 2 7 12 12 22 7 12 2" />
                        <polyline points="2 17 12 22 22 17" />
                        <polyline points="2 12 12 17 22 12" />
                      </svg>
                    </span>
                    <span className="font-archivo text-xs font-bold text-gray-900 dark:text-white">
                      Selected Material
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentStage(2)}
                    className="flex items-center gap-1 text-xs font-semibold text-[#16733d] hover:underline dark:text-emerald-400"
                  >
                    <span>✏️</span>
                    <span>Edit</span>
                  </button>
                </div>

                {/* Material Thumbnail + Title */}
                <div className="flex items-center gap-3">
                  <img
                    src={
                      photos[0]?.ref ||
                      (DISPLAY_CATEGORIES.find((c) => c.key === selectedCategory)?.imageSrc) ||
                      LOCAL_CATEGORY_FALLBACKS[selectedCategory] ||
                      "/landing/assets/beam-product.webp"
                    }
                    alt={effectiveSchema.title}
                    className="w-20 h-16 rounded-xl object-cover border border-steel-200 shrink-0 dark:border-steel-700"
                  />
                  <div className="min-w-0 flex-1">
                    <h4 className="font-archivo text-sm font-bold text-gray-950 dark:text-white truncate">
                      {effectiveSchema.title}
                    </h4>
                    <p className="text-[11px] text-gray-500 dark:text-steel-400 mt-0.5 line-clamp-2">
                      {DISPLAY_CATEGORIES.find((c) => c.key === selectedCategory)?.subtitle || "Certified circular building inventory"}
                    </p>
                  </div>
                </div>

                {/* Sub-step Navigation List */}
                <div className="space-y-1 pt-3 border-t border-steel-100 dark:border-steel-800">
                  {[
                    {
                      id: "specs",
                      label: "Material Specifications",
                      badge: `${questionsToRender.length || 6} questions`,
                      isComplete: missingEssentialSpecs.length === 0,
                    },
                    {
                      id: "quantity",
                      label: "Quantity & Volume",
                      badge: "3 questions",
                      isComplete: Boolean(quantity && Number(quantity) > 0),
                    },
                    {
                      id: "condition",
                      label: "Physical Condition",
                      badge: "4 questions",
                      isComplete: Boolean(condition || manualCondition),
                    },
                    {
                      id: "additional",
                      label: "Availability & Notes",
                      badge: "2 questions",
                      isComplete: Boolean(availableFrom),
                    },
                  ].map((sub) => {
                    const isActive =
                      activeQuestionSubStep === sub.id ||
                      (activeQuestionSubStep === "basic" && sub.id === "specs");
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          if (sub.id !== "specs" && missingEssentialSpecs.length > 0) {
                            setActiveQuestionSubStep("specs");
                            return;
                          }
                          if ((sub.id === "condition" || sub.id === "additional") && (!quantity || Number(quantity) <= 0)) {
                            setActiveQuestionSubStep("quantity");
                            return;
                          }
                          setActiveQuestionSubStep(sub.id as any);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs transition ${
                          isActive
                            ? "bg-[#e6f7ee] font-bold text-[#144a2b] shadow-2xs dark:bg-[#1a3824] dark:text-emerald-300"
                            : "text-steel-600 hover:bg-steel-50 dark:text-steel-400 dark:hover:bg-steel-800 font-medium"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`size-2 rounded-full shrink-0 ${isActive ? "bg-[#144a2b] dark:bg-emerald-400" : "bg-steel-300 dark:bg-steel-600"}`} />
                          <span className="truncate">{sub.label}</span>
                        </div>
                        <span className={`text-[11px] font-semibold shrink-0 ${isActive ? "text-[#16733d] dark:text-emerald-400" : "text-steel-400 dark:text-steel-500"}`}>
                          {sub.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Questionnaire Content (8 Cols) */}
            <div className="lg:col-span-8 space-y-4">
              {/* Sub-step 1: Dynamic Material Specifications (AI MCQ Questions) */}
              {(activeQuestionSubStep === "specs" || activeQuestionSubStep === "basic") && (
                <div className="rounded-3xl border border-[#e2ece5] bg-white p-6 shadow-xs dark:border-steel-800 dark:bg-[#15231a] space-y-6">
                  {/* Card Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-steel-100 dark:border-steel-800">
                    <div className="flex items-center gap-2.5">
                      <span className="text-lg">📄</span>
                      <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                        {effectiveSchema.title} Specifications & Characteristics
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                      <span>{questionsToRender.length || 6} Questions</span>
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="18 15 12 9 6 15" />
                      </svg>
                    </div>
                  </div>

                  {questionsToRender.map((q, idx) => {
                    const currentVal =
                      dynamicAnswers[q.field] ||
                      (q.fieldName ? dynamicAnswers[q.fieldName] : "") ||
                      (q.fieldLabel ? dynamicAnswers[q.fieldLabel] : "") ||
                      dynamicAnswers[q.id] ||
                      (idx === 0 ? sectionType : "");
                    const isCustomActive = customInputsActive[q.field] || (currentVal && !q.options.includes(currentVal));

                    const isEssential = Boolean(
                      q.isEssential ||
                      essentialFields.some((f) => f.name === q.fieldName || f.label === q.field || f.label === q.title)
                    );
                    const isMissing = isEssential && (
                      !currentVal ||
                      !currentVal.trim() ||
                      currentVal === "Not specified" ||
                      currentVal === "Unknown / Unmarked"
                    );

                    return (
                      <div
                        key={q.id || idx}
                        className={`space-y-2 pt-5 border-t border-steel-100 dark:border-steel-800 first:border-0 first:pt-0 transition ${
                          isMissing ? "rounded-2xl border border-red-300 bg-red-50/20 p-4 dark:border-red-900/60 dark:bg-red-950/20" : ""
                        }`}
                      >
                        {/* Question Header Row with Q badge and AI suggested pill */}
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[#e6f7ee] text-[#144a2b] font-bold text-xs dark:bg-[#1b3824] dark:text-emerald-300">
                              Q{idx + 1}
                            </div>
                            <h4 className="font-bold text-xs sm:text-sm text-gray-950 dark:text-white leading-snug">
                              {q.title}
                            </h4>
                            {isEssential && (
                              isMissing ? (
                                <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950 dark:text-red-300 border border-red-300 dark:border-red-800">
                                  * Required
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200">
                                  ✓ Done
                                </span>
                              )
                            )}
                          </div>

                          {q.aiSuggestedOption && (
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#86efac] bg-[#f0fdf4] px-3 py-0.5 text-[11px] font-semibold text-[#15803d] shrink-0 dark:border-emerald-800 dark:bg-[#1b3824] dark:text-emerald-300">
                              <span>{passportAnalysis?.vision ? "AI Suggested:" : "Suggested:"}</span>
                              <span className="font-bold">{q.aiSuggestedOption}</span>
                            </div>
                          )}
                        </div>

                        {q.description && (
                          <p className="text-[11px] text-gray-500 dark:text-steel-400 pl-0 sm:pl-8.5 leading-relaxed">
                            {q.description}
                          </p>
                        )}

                        {/* Multiple Choice Options Grid (4-column responsive grid matching target design) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pl-0 sm:pl-8.5 mt-2.5">
                          {q.options.map((opt) => {
                            const isSelected = currentVal === opt && !isCustomActive;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  handleAnswerChange(q, opt, idx);
                                  setCustomInputsActive((prev) => ({ ...prev, [q.field]: false }));
                                }}
                                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs text-left transition ${
                                  isSelected
                                    ? "border-[#164b2d] bg-[#f0fbf4] ring-1 ring-[#164b2d] text-[#144a2b] font-semibold dark:border-emerald-500 dark:bg-[#1a3322] dark:text-white"
                                    : "border-steel-200 bg-white text-gray-800 hover:border-steel-400 hover:bg-steel-50/50 dark:border-steel-700 dark:bg-[#131f17] dark:text-gray-200"
                                }`}
                              >
                                <div
                                  className={`flex size-4 shrink-0 mt-0.5 items-center justify-center rounded-full transition ${
                                    isSelected
                                      ? "border-2 border-[#164b2d] bg-white text-[#164b2d]"
                                      : "border border-steel-300 dark:border-steel-600"
                                  }`}
                                >
                                  {isSelected ? (
                                    <div className="size-2 rounded-full bg-[#164b2d]" />
                                  ) : null}
                                </div>
                                <span className="leading-snug">{opt}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Customized Answer Option */}
                        <div className="pl-0 sm:pl-8.5 mt-1.5">
                          {!isCustomActive ? (
                            <button
                              type="button"
                              onClick={() => setCustomInputsActive((prev) => ({ ...prev, [q.field]: true }))}
                              className="text-xs font-semibold text-[#16733d] hover:underline dark:text-emerald-400 flex items-center gap-1.5"
                            >
                              <span>✏️</span>
                              <span>Other / Custom Answer</span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-2 mt-2">
                              <input
                                type="text"
                                placeholder={`Type your custom answer for ${q.title.toLowerCase()}...`}
                                value={currentVal && !q.options.includes(currentVal) ? currentVal : ""}
                                onChange={(e) => {
                                  handleAnswerChange(q, e.target.value, idx);
                                }}
                                className="flex-1 rounded-xl border border-[#144a2b] bg-white px-3 py-2 text-xs font-semibold text-gray-900 dark:border-emerald-500 dark:bg-[#131f17] dark:text-white shadow-2xs"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => setCustomInputsActive((prev) => ({ ...prev, [q.field]: false }))}
                                className="text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 shrink-0"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                    {/* Warning alert if required specifications are missing */}
                    {missingEssentialSpecs.length > 0 && (
                      <div className="rounded-xl border border-red-300 bg-red-50/90 p-4 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
                        <div className="flex items-center gap-2 font-bold text-sm text-red-800 dark:text-red-300">
                          <span>⚠️</span>
                          <span>Required Information Missing ({missingEssentialSpecs.length}):</span>
                        </div>
                        <p className="mt-1 text-xs text-red-800 dark:text-red-300">
                          GreenLoop requires technical specifications before listing:
                        </p>
                        <ul className="mt-1.5 list-disc list-inside space-y-0.5 text-[11px] font-semibold text-red-900 dark:text-red-200">
                          {missingEssentialSpecs.map((f) => (
                            <li key={f.name}>
                              {f.label}: <span className="font-normal">{f.description}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-[10px] text-red-700 dark:text-red-400">
                          Please select or enter the required answers above to continue to Quantity & Volume.
                        </p>
                      </div>
                    )}
                  </div>
              )}

              {/* Sub-step 2: Quantity & Dimensions (Matches Image 3) */}
              {activeQuestionSubStep === "quantity" && (
                <div className="rounded-3xl border border-[#e2ece5] bg-white p-6 shadow-xs dark:border-steel-800 dark:bg-[#15231a] space-y-6">
                  {/* Card Header with Mint Icon & AI Suggestion Badge */}
                  <div className="flex items-center justify-between pb-4 border-b border-steel-100 dark:border-steel-800">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ea] text-[#144a2b] dark:bg-[#1a3824] dark:text-emerald-300">
                        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <polygon points="12 2 2 7 12 12 22 7 12 2" />
                          <polyline points="2 17 12 22 22 17" />
                          <polyline points="2 12 12 17 22 12" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white leading-tight">
                          Quantity & Available Units
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Specify available volume for this {effectiveSchema.title}.
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#dff3e5] px-3.5 py-1 text-xs font-semibold text-[#144a2b] dark:bg-[#1a3824] dark:text-emerald-300 shrink-0">
                      <span>✨</span>
                      <span>AI Suggestion</span>
                    </div>
                  </div>

                  {/* Available Quantity & Unit (Row 1) */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-bold text-gray-900 dark:text-white mb-1.5">
                        Available Quantity *
                      </label>
                      <input
                        type="number"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className={`w-full rounded-xl border p-3 text-xs font-bold text-gray-900 dark:bg-[#131f17] dark:text-white ${
                          !quantity || Number(quantity) <= 0
                            ? "border-red-400 ring-2 ring-red-400/20 bg-red-50/20"
                            : "border-steel-300 bg-white dark:border-steel-700"
                        }`}
                      />
                      {(!quantity || Number(quantity) <= 0) && (
                        <p className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                          ⚠️ Quantity must be greater than 0. Suggestion: Enter the salvage volume (e.g. 10).
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-5">
                      <label className="block text-xs font-bold text-gray-900 dark:text-white mb-1.5">
                        Unit *
                      </label>
                      <div className="relative">
                        <select
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          className="w-full appearance-none rounded-xl border border-steel-300 bg-white p-3 pr-8 text-xs font-semibold text-gray-900 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                        >
                          {activeSchema.allowedUnits.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-steel-400">
                          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="6 9 12 15 18 9" />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Dimensions & Example Callout (Row 2) */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                    <div className="sm:col-span-8">
                      <label className="block text-xs font-bold text-gray-900 dark:text-white mb-1.5">
                        Dimensions / Typical Size
                      </label>
                      <input
                        type="text"
                        value={manualDimensions || dimensions}
                        onChange={(e) => {
                          setDimensions(e.target.value);
                          setManualDimensions(e.target.value);
                        }}
                        placeholder={
                          selectedCategory === "solar"
                            ? "e.g. 2.0 m × 1.0 m × 40 mm"
                            : selectedCategory === "timber"
                            ? "e.g. 150mm × 150mm × 3.5m"
                            : selectedCategory === "glass"
                            ? "e.g. 12mm thick, 2400mm × 1200mm"
                            : selectedCategory === "steel"
                            ? "e.g. ISMB 300, 6m - 12m length"
                            : "e.g. Standard dimensions"
                        }
                        className="w-full rounded-xl border border-steel-300 bg-white p-3 text-xs font-medium text-gray-800 placeholder:text-steel-400 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                      />
                    </div>

                    <div className="sm:col-span-4 rounded-2xl border border-emerald-200 bg-[#eef8f1] p-3.5 text-xs dark:border-emerald-900/60 dark:bg-[#13261a] space-y-1 mt-6 sm:mt-0">
                      <div className="flex items-center gap-1.5 font-bold text-[#144a2b] dark:text-emerald-300">
                        <span>💡</span>
                        <span>Example</span>
                      </div>
                      <p className="font-semibold text-gray-800 dark:text-gray-200 text-xs">
                        {selectedCategory === "solar"
                          ? "2.0 m × 1.0 m × 40 mm"
                          : selectedCategory === "steel"
                          ? "ISMB 300, 12m length"
                          : selectedCategory === "timber"
                          ? "150mm × 150mm × 3.5m"
                          : "2.4m × 1.2m panels"}
                      </p>
                      <p className="text-[11px] text-steel-500 dark:text-steel-400">
                        {selectedCategory === "solar"
                          ? "(standard panel size)"
                          : "(standard lot dimensions)"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-step 3: Condition (Matches Photo 3) */}
              {activeQuestionSubStep === "condition" && (
                <div className="rounded-3xl border border-[#e2ece5] bg-white p-6 shadow-xs dark:border-steel-800 dark:bg-[#15231a] space-y-4">
                  {/* Card Header with Mint Shield Icon & AI Guidance Badge */}
                  <div className="flex items-center justify-between pb-4 border-b border-steel-100 dark:border-steel-800">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f4ea] text-[#144a2b] dark:bg-[#1a3824] dark:text-emerald-300">
                        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white leading-tight">
                          Physical Surface Condition *
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Determines direct circular reuse eligibility.
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#dff3e5] px-3.5 py-1 text-xs font-semibold text-[#144a2b] dark:bg-[#1a3824] dark:text-emerald-300 shrink-0">
                      <span>✨</span>
                      <span>AI Guidance</span>
                    </div>
                  </div>

                  {/* Condition Options List */}
                  <div className="space-y-3">
                    {[
                      {
                        label: "Good (clean, reusable)",
                        desc: "Immediate circular reuse with clean surfaces and intact structural integrity.",
                      },
                      {
                        label: "Fair (needs surface cleaning)",
                        desc: "Sound material requiring light cleaning, de-nailing, or surface prep.",
                      },
                      {
                        label: "Scrap / Recycling Only",
                        desc: "Material damaged or cut; intended for melting, re-crushing or downcycling.",
                      },
                    ].map((c) => {
                      const isSelected = condition === c.label && !manualCondition;
                      return (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => {
                            setCondition(c.label);
                            setManualCondition("");
                            setShowCustomConditionInput(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-2xl p-4 text-left transition ${
                            isSelected
                              ? "border-2 border-[#164b2d] bg-[#f0f9f3] dark:border-emerald-500 dark:bg-[#1a3322] shadow-xs"
                              : "border border-steel-200 bg-white hover:border-steel-300 hover:bg-steel-50/50 dark:border-steel-700 dark:bg-[#131f17]"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">
                              {c.label}
                            </p>
                            <p className={`text-xs mt-0.5 ${isSelected ? "text-gray-600 dark:text-steel-300" : "text-gray-500 dark:text-steel-400"}`}>
                              {c.desc}
                            </p>
                          </div>
                          {isSelected && (
                            <div className="ml-3 shrink-0 text-[#164b2d] font-bold text-base dark:text-emerald-400">
                              ✓
                            </div>
                          )}
                        </button>
                      );
                    })}

                    {/* Other (specify custom condition) */}
                    <div className="rounded-2xl border border-steel-200 bg-white overflow-hidden transition dark:border-steel-700 dark:bg-[#131f17]">
                      <button
                        type="button"
                        onClick={() => setShowCustomConditionInput(!showCustomConditionInput)}
                        className="flex w-full items-center justify-between p-3.5 text-left text-xs font-medium text-steel-700 hover:bg-steel-50 transition dark:text-steel-200 dark:hover:bg-steel-800/40"
                      >
                        <div className="flex items-center gap-2">
                          <span>✏️</span>
                          <span className="font-semibold">Other (specify custom condition)</span>
                          {manualCondition && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              : {manualCondition}
                            </span>
                          )}
                        </div>
                        <svg
                          className={`size-4 text-steel-400 transition-transform ${showCustomConditionInput ? "rotate-180" : ""}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>

                      {showCustomConditionInput && (
                        <div className="p-3.5 pt-0 border-t border-steel-100 dark:border-steel-800 space-y-2 mt-2">
                          <input
                            type="text"
                            value={manualCondition}
                            onChange={(e) => {
                              setManualCondition(e.target.value);
                              if (e.target.value) setCondition(e.target.value);
                            }}
                            placeholder="Type specific physical condition or defect notes..."
                            className="w-full rounded-xl border border-emerald-500 bg-white p-2.5 text-xs font-medium text-gray-900 focus:outline-none dark:bg-[#121f17] dark:text-white"
                            autoFocus
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-step 4: Additional Information */}
              {activeQuestionSubStep === "additional" && (
                <div className="rounded-2xl border border-[#dfe8d9] bg-white p-5 shadow-sm dark:border-steel-800 dark:bg-[#16251b] space-y-4">
                  <div>
                    <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                      Material Availability & Site Notes
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">When is this material available for collection?</p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                      Available From Date *
                    </label>
                    <input
                      type="date"
                      value={availableFrom}
                      onChange={(e) => setAvailableFrom(e.target.value)}
                      className="w-full rounded-xl border border-steel-300 bg-white p-2.5 text-xs text-gray-800 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                      Site Storage & Provenance Notes
                    </label>
                    <textarea
                      rows={3}
                      value={additionalNotes}
                      onChange={(e) => setAdditionalNotes(e.target.value)}
                      placeholder="e.g. Salvaged from commercial building deconstruction. Stored in dry indoor bay."
                      className="w-full rounded-xl border border-steel-300 bg-white p-2.5 text-xs text-gray-800 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Bar (Matches Image 4) */}
          <div className="flex items-center justify-between pt-6 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => {
                if (activeQuestionSubStep === "specs" || activeQuestionSubStep === "basic") setCurrentStage(4);
                else if (activeQuestionSubStep === "quantity") setActiveQuestionSubStep("specs");
                else if (activeQuestionSubStep === "condition") setActiveQuestionSubStep("quantity");
                else setActiveQuestionSubStep("condition");
              }}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition shadow-2xs dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ← Back
            </button>
            <button
              type="button"
              disabled={
                ((activeQuestionSubStep === "specs" || activeQuestionSubStep === "basic") && missingEssentialSpecs.length > 0) ||
                (activeQuestionSubStep === "quantity" && (!quantity || Number(quantity) <= 0)) ||
                (activeQuestionSubStep === "condition" && !condition && !manualCondition) ||
                (activeQuestionSubStep === "additional" && (missingEssentialSpecs.length > 0 || !quantity || Number(quantity) <= 0))
              }
              onClick={() => {
                if (activeQuestionSubStep === "specs" || activeQuestionSubStep === "basic") {
                  if (missingEssentialSpecs.length > 0) return;
                  setActiveQuestionSubStep("quantity");
                } else if (activeQuestionSubStep === "quantity") {
                  if (!quantity || Number(quantity) <= 0) return;
                  setActiveQuestionSubStep("condition");
                } else if (activeQuestionSubStep === "condition") {
                  if (!condition && !manualCondition) setCondition("Good (clean, reusable)");
                  setActiveQuestionSubStep("additional");
                } else {
                  if (missingEssentialSpecs.length > 0) {
                    setActiveQuestionSubStep("specs");
                    return;
                  }
                  if (!quantity || Number(quantity) <= 0) {
                    setActiveQuestionSubStep("quantity");
                    return;
                  }
                  setCurrentStage(6); // To Review!
                }
              }}
              className="rounded-xl bg-[#144a2b] hover:bg-[#103a22] px-6 py-2.5 text-xs font-bold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-2"
            >
              {(activeQuestionSubStep === "specs" || activeQuestionSubStep === "basic") && missingEssentialSpecs.length > 0 ? (
                <span>Complete {missingEssentialSpecs.length} Required Question{missingEssentialSpecs.length > 1 ? "s" : ""} to Continue</span>
              ) : activeQuestionSubStep === "quantity" && (!quantity || Number(quantity) <= 0) ? (
                <span>Enter Available Quantity to Continue</span>
              ) : activeQuestionSubStep === "additional" ? (
                <>
                  <span>Continue to Review & Create Passport</span>
                  <span>→</span>
                </>
              ) : (
                <>
                  <span>Save & Continue</span>
                  <span>→</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
      )}

      {/* =========================================================================
          SCREEN 6: Review & Create Passport - Touching corners
          ========================================================================= */}
      {method === "guided" && currentStage === 6 && (
        <motion.div
          key="stage-6"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-0"
        >
          {/* Top Hero Banner - Touching corners with overlay header */}
          <div className="relative overflow-hidden border-b border-steel-800 bg-[#07160d] pt-24 sm:pt-28 pb-16 sm:pb-20 px-4 sm:px-8 xl:px-12 shadow-xl w-full">
            {/* Background Construction Framework / Scaffolding */}
            <div
              className="absolute inset-0 bg-cover bg-right md:bg-right-top opacity-55 mix-blend-luminosity"
              style={{ backgroundImage: "url('/landing/assets/hero-v2.webp')" }}
            />
            {/* Ambient Dark Green Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#06150c] via-[#091f13]/90 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06150c] via-transparent to-[#06150c]/40" />

            {/* Stepper Bar & Title Container */}
            <div className="relative z-10 mx-auto max-w-6xl">
              <div className="mb-8 sm:mb-10">
                <div className="flex items-center justify-between max-w-3xl">
                  {stepperSteps.map((stepItem, idx) => {
                    const status = getStepStatus(stepItem.num);
                    return (
                      <div key={stepItem.num} className="flex flex-1 items-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (stepItem.stageTarget < currentStage) {
                              setCurrentStage(stepItem.stageTarget);
                            }
                          }}
                          className={`group flex items-center transition ${
                            stepItem.stageTarget < currentStage ? "cursor-pointer" : "cursor-default"
                          }`}
                        >
                          {status === "active" ? (
                            // Active Capsule Pill (Step 5 Review)
                            <div className="inline-flex items-center gap-2 rounded-full bg-[#34d399] py-1.5 pl-1.5 pr-4 text-[#062413] shadow-md ring-2 ring-emerald-300/40">
                              <div className="flex size-6 items-center justify-center rounded-full bg-[#0a3a1d] text-xs font-bold text-white">
                                {stepItem.num}
                              </div>
                              <span className="text-xs font-extrabold tracking-wide text-[#062413]">
                                {stepItem.label}
                              </span>
                            </div>
                          ) : (
                            // Inactive or Completed Step
                            <div className="flex items-center gap-2">
                              <div
                                className={`flex size-6 sm:size-7 items-center justify-center rounded-full text-xs font-bold transition ${
                                  status === "completed"
                                    ? "bg-[#16733d] text-white"
                                    : "border border-white/30 bg-white/10 text-white/90"
                                }`}
                              >
                                {status === "completed" ? "✓" : stepItem.num}
                              </div>
                              <span
                                className={`text-xs hidden sm:inline transition ${
                                  status === "completed"
                                    ? "font-semibold text-white"
                                    : "font-medium text-white/70"
                                }`}
                              >
                                {stepItem.label}
                              </span>
                            </div>
                          )}
                        </button>

                        {idx < stepperSteps.length - 1 && (
                          <div
                            className={`h-0.5 flex-1 mx-2 sm:mx-4 transition-colors ${
                              idx < 4
                                ? "bg-emerald-500/80"
                                : "bg-white/20"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hero Content Row: Title on Left, Action Buttons on Right */}
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
                <div>
                  <h1 className="font-archivo text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                    Review &amp; Create Passport
                  </h1>
                  <p className="mt-2 text-sm sm:text-base text-white/80 max-w-xl font-medium">
                    Check all details before creating your Material Passport.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentStage(5);
                      setActiveQuestionSubStep("specs");
                    }}
                    className="rounded-xl border border-steel-300 bg-white px-4 py-2 text-xs font-bold text-gray-900 shadow-sm hover:bg-gray-50 transition flex items-center gap-1.5"
                  >
                    <span>✏️</span>
                    <span>Edit Details</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      isSubmitting ||
                      missingEssentialSpecs.length > 0 ||
                      (publishingMode === "quick" && (!customAskingPrice || Number(customAskingPrice) <= 0)) ||
                      photos.length === 0 ||
                      photoValidationStatus === "mismatch" ||
                      !quantity || Number(quantity) <= 0
                    }
                    onClick={handleCreatePassport}
                    className="rounded-xl bg-[#144a2b] hover:bg-[#103a22] px-5 py-2.5 text-xs font-bold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-1.5"
                  >
                    {isSubmitting ? (
                      <span>Publishing...</span>
                    ) : publishingMode === "quick" && (!customAskingPrice || Number(customAskingPrice) <= 0) ? (
                      <span>Enter Asking Price to Publish</span>
                    ) : missingEssentialSpecs.length > 0 ? (
                      <span>Incomplete Specs ({missingEssentialSpecs.length})</span>
                    ) : (
                      <>
                        <span>Create &amp; Publish Material Passport</span>
                        <span>→</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Body Content */}
          <div className="-mt-10 sm:-mt-12 relative z-20 mx-auto max-w-6xl px-4 sm:px-6 space-y-6">

          {(passportSubmissionError || passportConflicts.length > 0) && (
            <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              {passportSubmissionError && <p>{passportSubmissionError}</p>}
              {passportConflicts.map((conflict) => (
                <p key={conflict.field} className="mt-1">
                  {conflict.field}: existing {JSON.stringify(conflict.current.value)} ({conflict.current.status}) conflicts with submitted {JSON.stringify(conflict.incoming.value)}.
                </p>
              ))}
            </div>
          )}

          {missingEssentialSpecs.length > 0 && (
            <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="font-bold text-sm text-red-800 dark:text-red-300 flex items-center gap-1.5">
                    <span>⚠️</span>
                    <span>Required Material Specifications Missing ({missingEssentialSpecs.length})</span>
                  </p>
                  <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                    The passport cannot be published without completing:{" "}
                    <strong>{missingEssentialSpecs.map((m) => m.label).join(", ")}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentStage(5);
                    setActiveQuestionSubStep("specs");
                  }}
                  className="rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white hover:bg-red-800 transition shadow-xs self-start sm:self-auto shrink-0"
                >
                  Complete in Stage 5 →
                </button>
              </div>
            </div>
          )}

          {/* Main 2-Column Responsive Layout (Matches Image 4) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Photos Card (lg:col-span-4) */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-3xl border border-[#e2ece5] bg-white p-4 shadow-xs dark:border-steel-800 dark:bg-[#15231a] space-y-3">
                {/* Main Large Image */}
                <div className="relative h-64 sm:h-72 overflow-hidden rounded-2xl bg-steel-100 dark:bg-steel-800">
                  <img
                    src={photos[selectedPhotoIndex]?.ref || LOCAL_CATEGORY_FALLBACKS[selectedCategory] || "/images/site/sorting-facility.jpg"}
                    alt="Material Review"
                    className="size-full object-cover"
                  />
                  {/* Top Right Expand Icon */}
                  <div className="absolute top-3 right-3 rounded-xl bg-black/40 p-2 text-white backdrop-blur-xs hover:bg-black/60 transition cursor-pointer">
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                    </svg>
                  </div>
                  {/* Bottom Left Photo Count Badge */}
                  <div className="absolute bottom-3 left-3 rounded-xl bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs flex items-center gap-1.5">
                    <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span>{photos.length || 1} Photo{photos.length === 1 ? "" : "s"}</span>
                  </div>
                </div>

                {/* Thumbnails Row */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {photos.map((p, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedPhotoIndex(i)}
                      className={`size-14 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                        selectedPhotoIndex === i
                          ? "border-[#16733d] ring-1 ring-[#16733d]/30"
                          : "border-steel-200 opacity-60 hover:opacity-100"
                      }`}
                    >
                      <img src={p.ref} alt="Thumb" className="size-full object-cover" />
                    </button>
                  ))}
                  {/* Add more photos button */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex size-14 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-steel-300 text-lg font-bold text-steel-400 hover:border-emerald-500 hover:text-emerald-600 dark:border-steel-700 transition"
                    title="Add another photo"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Commercial Mode, Details, Specs, Dynamic Pricing (lg:col-span-8) */}
            <div className="lg:col-span-8 space-y-4">
              {/* Card 1: Commercial Publishing Mode Selection (Matches Image 4) */}
              <div className="rounded-3xl border border-[#e2ece5] bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#15231a] space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-steel-100 dark:border-steel-800">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                      Commercial Publishing Mode
                    </h3>
                    <span className="text-gray-400 text-xs">ℹ️</span>
                  </div>
                  <span className="text-xs text-gray-500">Choose how buyers will purchase</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* Quick Publish Option */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setPublishingMode("quick")}
                    className={`cursor-pointer rounded-2xl p-4 transition-all ${
                      publishingMode === "quick"
                        ? "border-2 border-[#16733d] bg-[#f0f9f3] shadow-xs dark:border-emerald-500 dark:bg-[#1a3322]"
                        : "border border-steel-200 bg-white hover:border-steel-300 dark:border-steel-700 dark:bg-[#131f17]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-amber-500">⚡</span>
                        <h4 className="font-bold text-xs text-gray-900 dark:text-white">
                          Quick Publish
                        </h4>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                          Price Mandatory
                        </span>
                      </div>
                      <div className="shrink-0">
                        {publishingMode === "quick" ? (
                          <div className="flex size-5 items-center justify-center rounded-full border-2 border-[#16733d] dark:border-emerald-400">
                            <div className="size-2.5 rounded-full bg-[#16733d] dark:bg-emerald-400" />
                          </div>
                        ) : (
                          <div className="size-5 rounded-full border-2 border-steel-300 dark:border-steel-600" />
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                      Fixed non-negotiable price for rapid checkout.
                    </p>
                  </div>

                  {/* Open to Negotiation Option */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setPublishingMode("negotiate")}
                    className={`cursor-pointer rounded-2xl p-4 transition-all ${
                      publishingMode === "negotiate"
                        ? "border-2 border-[#16733d] bg-[#f0f9f3] shadow-xs dark:border-emerald-500 dark:bg-[#1a3322]"
                        : "border border-steel-200 bg-white hover:border-steel-300 dark:border-steel-700 dark:bg-[#131f17]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span>🤝</span>
                        <h4 className="font-bold text-xs text-gray-900 dark:text-white">
                          Open to Negotiation
                        </h4>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                          Price Optional
                        </span>
                      </div>
                      <div className="shrink-0">
                        {publishingMode === "negotiate" ? (
                          <div className="flex size-5 items-center justify-center rounded-full border-2 border-[#16733d] dark:border-emerald-400">
                            <div className="size-2.5 rounded-full bg-[#16733d] dark:bg-emerald-400" />
                          </div>
                        ) : (
                          <div className="size-5 rounded-full border-2 border-steel-300 dark:border-steel-600" />
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                      Flexible terms. Buyers can submit counter-offers.
                    </p>
                  </div>
                </div>
              </div>

              {/* Middle Row: Material Details & Specifications Side-by-Side (Matches Image 4) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Card 2: Material Details */}
                <div className="rounded-3xl border border-[#e2ece5] bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#15231a]">
                  <div className="flex items-center justify-between pb-3 border-b border-steel-100 dark:border-steel-800">
                    <h3 className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                      Material Details
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentStage(5);
                        setActiveQuestionSubStep("specs");
                      }}
                      className="text-xs font-bold text-[#164b2d] hover:underline dark:text-emerald-400 flex items-center gap-1"
                    >
                      <span>Edit</span>
                      <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                        <polyline points="15 3 21 3 21 9" />
                        <line x1="10" y1="14" x2="21" y2="3" />
                      </svg>
                    </button>
                  </div>

                  <div className="mt-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                        <span>Material Category</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {activeSchema.title}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polygon points="12 2 2 7 12 12 22 7 12 2" />
                          <polyline points="2 17 12 22 22 17" />
                          <polyline points="2 12 12 17 22 12" />
                        </svg>
                        <span>Profile / Subtype</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {manualSectionType || sectionType || activeSchema.subtypes[0] || "Standard"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                        </svg>
                        <span>Quantity</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {quantity} {unit}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span>Location</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white truncate max-w-[160px] text-right">
                        {locationAddress || "Okhla Phase III, New Delhi"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        </svg>
                        <span>Condition</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {manualCondition || condition || "Good (clean, reusable)"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card 3: Specifications */}
                <div className="rounded-3xl border border-[#e2ece5] bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#15231a]">
                  <div className="flex items-center justify-between pb-3 border-b border-steel-100 dark:border-steel-800">
                    <h3 className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                      Specifications
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentStage(5);
                        setActiveQuestionSubStep("specs");
                      }}
                      className="text-xs font-bold text-[#164b2d] hover:underline dark:text-emerald-400 flex items-center gap-1"
                    >
                      <span>Edit</span>
                      <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                        <polyline points="15 3 21 3 21 9" />
                        <line x1="10" y1="14" x2="21" y2="3" />
                      </svg>
                    </button>
                  </div>

                  <div className="mt-3 space-y-2.5 text-xs">
                    {/* Render specs matching Photo 4: Power Rating, Cell Technology, Operational Condition, Mounting Hardware */}
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <span className="text-gray-400">⚡</span>
                        <span>Power Rating</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {dynamicAnswers["Rated Power Capacity (Wp)"] || dynamicAnswers["ratedPowerWp"] || "350W – 500W"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect width="18" height="18" x="3" y="3" rx="2" />
                          <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
                        </svg>
                        <span>Cell Technology</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {dynamicAnswers["Photovoltaic Cell Technology Type"] || dynamicAnswers["cellTechnology"] || "Monocrystalline (PERC / TOPCon)"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="3" />
                          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                        </svg>
                        <span>Operational Condition</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {manualGrade || grade || "Grade B: Operational, 10-20% degradation"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 flex items-center gap-1.5">
                        <svg className="size-3.5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                        </svg>
                        <span>Mounting Hardware</span>
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-white text-right">
                        {dynamicAnswers["Mounting Hardware Included"] || "Panels with aluminium rails & clamps"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Real Market Pricing Intelligence - Extended Horizontally Across Full Width */}
          <div className="rounded-3xl border border-emerald-200/90 bg-[#f4faf5] p-5 sm:p-6 shadow-xs dark:border-emerald-800/80 dark:bg-[#13261a] space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="size-4 text-emerald-700 dark:text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M12 20V10" />
                  <path d="M18 20V4" />
                  <path d="M6 20v-4" />
                </svg>
                <span className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                  {hasLivePricing ? "Live Market Pricing Intelligence" : "Indicative Market Estimate"}
                </span>
              </div>
              <span className="rounded-full bg-[#dff3e5] px-3 py-0.5 text-xs font-bold text-[#144a2b] dark:bg-[#1b3824] dark:text-emerald-300">
                {pricingResult?.marketBenchmark?.confidence && hasLivePricing
                  ? `${Math.round(pricingResult.marketBenchmark.confidence * 100)}% market confidence`
                  : hasLivePricing ? "Live sources found" : "Live quotes unavailable"}
              </span>
            </div>

            {pricingError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                {pricingError}
              </div>
            )}

            {!hasLivePricing && pricingResult && (
              <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                Live market sources are unavailable. Treat this as an estimate, not a real-time quote. {pricingResult.marketData?.reason || pricingResult.marketBenchmark?.source || "The current value is an estimate."}
              </div>
            )}

            {/* 4 Spacious Columns Across Full Width (Market Benchmark, AI Price, Your Price, Commercial Rationale) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              {/* Box 1: Market Benchmark */}
              <div className="rounded-2xl border border-steel-200 bg-white p-4 dark:border-steel-700 dark:bg-[#15231a] flex flex-col justify-between shadow-2xs">
                <div>
                  <p className="text-[10px] font-bold text-steel-500 uppercase tracking-wider">{hasLivePricing ? "Market Benchmark" : "Indicative Benchmark"}</p>
                  <p className="font-archivo text-base font-bold text-gray-900 dark:text-white mt-1.5 leading-snug">
                    {pricingResult?.marketBenchmark?.min != null && pricingResult?.marketBenchmark?.max != null ? (
                      <>
                        ₹{pricingResult.marketBenchmark.min.toLocaleString("en-IN")} –<br />
                        ₹{pricingResult.marketBenchmark.max.toLocaleString("en-IN")}/tonne
                      </>
                    ) : (
                      <>
                        {pricingResult ? "Price unavailable" : "Checking regional estimate…"}
                      </>
                    )}
                  </p>
                </div>
                <p className="text-[10px] text-steel-400 mt-3 leading-normal">
                  {pricingResult?.marketBenchmark?.source || "Waiting for a pricing result."}
                </p>
                {pricingResult?.marketBenchmark?.sources?.map((source) => (
                  <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="mt-1 block text-[10px] font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900 dark:text-emerald-300">
                    {source.title}
                  </a>
                ))}
              </div>

              {/* Box 2: AI Suggested Price */}
              <div className="rounded-2xl border border-emerald-300 bg-[#eaf7ee] p-4 dark:border-emerald-800 dark:bg-[#1a3824] flex flex-col justify-between shadow-2xs">
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-[10px] font-bold text-[#164b2d] uppercase tracking-wider dark:text-emerald-300">
                      {hasLivePricing ? "AI Suggested Price" : "Indicative Asking Price"}
                    </p>
                    <span className="text-[9px] font-bold text-emerald-800 bg-emerald-200/70 rounded-full px-2 py-0.5 shrink-0">
                      {hasLivePricing ? "Recommended" : "Estimate"}
                    </span>
                  </div>
                  <p className="font-archivo text-base font-bold text-[#144a2b] dark:text-emerald-300 mt-1.5 leading-snug">
                    {pricingResult?.aiSuggestedPrice?.amount
                      ? `₹${pricingResult.aiSuggestedPrice.amount.toLocaleString("en-IN")}/tonne`
                      : "₹42,500/tonne"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomAskingPrice(String(pricingResult?.aiSuggestedPrice?.amount || 42500))}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#144a2b] underline hover:text-[#103a22] dark:text-emerald-300 text-left"
                >
                  <span>⚡</span>
                  <span>Use this price</span>
                </button>
              </div>

              {/* Box 3: Your Fixed Price */}
              <div className="rounded-2xl border border-steel-200 bg-white p-4 dark:border-steel-700 dark:bg-[#15231a] flex flex-col justify-between shadow-2xs">
                <div>
                  <p className="text-[10px] font-bold text-steel-500 uppercase tracking-wider">Your Fixed Price *</p>
                  <p className="font-archivo text-base font-bold text-gray-900 dark:text-white mt-1.5 leading-snug">
                    ₹{Number(customAskingPrice || 42500).toLocaleString("en-IN")}/tonne
                  </p>
                </div>
                <p className="text-[10px] text-steel-400 mt-3 leading-normal">
                  Non-negotiable · Per Tonne
                </p>
              </div>

              {/* Box 4: Commercial Pricing Rationale */}
              <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 text-xs dark:border-emerald-800/60 dark:bg-[#15231a] space-y-1.5 flex flex-col justify-between shadow-2xs">
                <div>
                  <p className="font-bold text-xs text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span>📋</span>
                    <span>Commercial Pricing Rationale</span>
                  </p>
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed mt-1">
                    {pricingResult?.aiSuggestedPrice?.rationale || pricingResult?.marketData?.reason || "Pricing estimate is being prepared for this material and location."}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Input & Note Row */}
            <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-emerald-200/60 dark:border-emerald-900/40">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="flex items-center gap-2.5">
                  <label className="text-xs font-bold text-gray-900 dark:text-white shrink-0">
                    Your Asking Price ({unit ? `₹/${unit}` : "₹/tonne"}) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={customAskingPrice}
                    onChange={(e) => setCustomAskingPrice(e.target.value)}
                    placeholder="42500"
                    className={`w-36 rounded-xl border p-2 text-xs font-bold text-gray-900 dark:bg-[#131f17] dark:text-white shadow-2xs ${
                      publishingMode === "quick" && (!customAskingPrice || Number(customAskingPrice) <= 0)
                        ? "border-red-400 ring-2 ring-red-400/20 bg-red-50/20"
                        : "border-steel-300 bg-white dark:border-steel-700 focus:border-emerald-500"
                    }`}
                  />
                </div>
                {publishingMode === "quick" && (!customAskingPrice || Number(customAskingPrice) <= 0) && (
                  <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                    ⚠️ Fixed asking price is mandatory for Quick Publish
                  </span>
                )}
              </div>

              <p className="text-xs text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                <span className="text-amber-500">⚡</span>
                <span><strong>Price standard:</strong> All GreenLoop listings are published and traded in <strong>₹/tonne</strong>. Your inventory is {quantity} {unit}.</span>
              </p>
            </div>
          </div>

          {/* Navigation Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => setCurrentStage(5)}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ← Back
            </button>
            <button
              type="button"
              disabled={
                isSubmitting ||
                missingEssentialSpecs.length > 0 ||
                (publishingMode === "quick" && (!customAskingPrice || Number(customAskingPrice) <= 0)) ||
                photos.length === 0 ||
                photoValidationStatus === "mismatch" ||
                !quantity || Number(quantity) <= 0
              }
              onClick={handleCreatePassport}
              className="rounded-xl bg-[#144a2b] hover:bg-[#103a22] px-6 py-2.5 text-xs font-bold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-2"
            >
              {isSubmitting ? (
                <span>Publishing Passport...</span>
              ) : missingEssentialSpecs.length > 0 ? (
                <span>Complete Specifications to Publish ({missingEssentialSpecs.length} missing)</span>
              ) : !quantity || Number(quantity) <= 0 ? (
                <span>Enter Available Quantity to Publish</span>
              ) : publishingMode === "quick" && (!customAskingPrice || Number(customAskingPrice) <= 0) ? (
                <span>Enter Asking Price to Publish</span>
              ) : (
                <>
                  <span>Create &amp; Publish Material Passport</span>
                  <span>→</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
      )}

      {/* =========================================================================
          SCREEN 7: Passport Created! (Matches Reference Image)
          ========================================================================= */}
      {currentStage === 7 && createdPassport && (
        <div className="mx-auto max-w-4xl px-4 sm:px-6 pb-16">
          <motion.div
            key="stage-7"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="rounded-[28px] border border-[#e2ece5] bg-white p-5 sm:p-7 shadow-sm dark:border-steel-800 dark:bg-[#15231a]"
          >
            {/* 1. Large Material Photograph (Whatever photo user uploaded for that material) */}
            <div className="w-full overflow-hidden rounded-2xl bg-steel-100 dark:bg-steel-800">
              <img
                src={
                  photos[0]?.ref ||
                  createdPassport.evidence?.[0]?.ref ||
                  analysisFiles[0]?.dataUrl ||
                  DISPLAY_CATEGORIES.find((c) => c.key === selectedCategory)?.imageSrc ||
                  LOCAL_CATEGORY_FALLBACKS[selectedCategory] ||
                  "/landing/assets/beam-product.webp"
                }
                alt={createdPassport.name || effectiveSchema.title}
                className="w-full h-56 sm:h-72 md:h-80 object-cover rounded-2xl"
              />
            </div>

            {/* 2. Success Checkmark Badge */}
            <div className="flex justify-center mt-6 sm:mt-7">
              <div className="flex size-10 sm:size-11 items-center justify-center rounded-full bg-[#dff3e5] text-[#144a2b] dark:bg-emerald-950/70 dark:text-emerald-400">
                <svg className="size-5 sm:size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
            </div>

            {/* 3. Title & Subtitle */}
            <div className="text-center mt-3 sm:mt-3.5 space-y-1.5">
              <h2 className="font-archivo text-2xl sm:text-3xl font-extrabold text-[#111827] dark:text-white tracking-tight">
                Material Passport Created!
              </h2>
              <p className="text-xs sm:text-sm text-[#4b5563] dark:text-gray-300 font-medium">
                Your material has been added to GreenLoop and is ready for buyers.
              </p>
            </div>

            {/* 4. Passport ID Box */}
            <div className="mx-auto mt-6 max-w-sm sm:max-w-md rounded-2xl border border-[#cde8d5] bg-[#edf8f1] px-4 sm:px-5 py-3 flex items-center justify-between dark:border-emerald-900/60 dark:bg-[#14281c]">
              <div className="flex items-center gap-3">
                <div className="flex size-9 sm:size-10 shrink-0 items-center justify-center rounded-xl bg-[#d5f0de] text-[#144a2b] dark:bg-[#1a3824] dark:text-emerald-300">
                  <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                </div>
                <div className="text-left">
                  <p className="text-[11px] font-medium text-[#4b5563] dark:text-gray-400 leading-tight">
                    Passport ID
                  </p>
                  <p className="font-archivo text-base sm:text-lg font-bold text-[#111827] dark:text-white mt-0.5 leading-snug">
                    {createdPassport.id}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdPassport.id);
                  setCopySuccess(true);
                  setTimeout(() => setCopySuccess(false), 2000);
                }}
                className="flex size-8 items-center justify-center rounded-lg text-[#4b5563] hover:text-[#144a2b] hover:bg-[#d5f0de]/50 transition dark:text-gray-400 dark:hover:text-emerald-300"
                title="Copy Passport ID"
              >
                {copySuccess ? (
                  <span className="text-xs font-bold text-[#144a2b] dark:text-emerald-400">✓</span>
                ) : (
                  <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
            </div>

            {/* 5. Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mt-6 sm:mt-7 max-w-md mx-auto">
              <button
                type="button"
                onClick={() => setCurrentStage(8)}
                className="w-full sm:w-auto flex-1 rounded-xl bg-[#144a2b] hover:bg-[#0f3821] py-3 px-6 text-xs sm:text-sm font-bold text-white shadow-sm transition flex items-center justify-center gap-2"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span>View Passport</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrentStage(2);
                  setMethod("guided");
                }}
                className="w-full sm:w-auto flex-1 rounded-xl border border-steel-300 bg-white hover:bg-steel-50 py-3 px-6 text-xs sm:text-sm font-bold text-[#111827] shadow-2xs transition flex items-center justify-center gap-2 dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Add Another Material</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}





      {/* =========================================================================
          SCREEN 8: Material Passport View (Full Digital Record)
          ========================================================================= */}
      {currentStage === 8 && createdPassport && (
        <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-20 sm:pt-24">
          <motion.div
            key="stage-8"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
          {/* Breadcrumb Back Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCurrentStage(7)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-steel-600 hover:text-ink-900 dark:text-steel-400 dark:hover:text-white transition"
            >
              <span>‹ Back to Passport Created Summary</span>
            </button>
            <Link
              to="/app/materials"
              className="rounded-xl border border-steel-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#164b2d] hover:bg-steel-50 dark:border-steel-700 dark:bg-[#15231a] dark:text-white"
            >
              Go to Inventory
            </Link>
          </div>

          {/* Unified Material Passport View matching Screen 8 */}
          <div className="overflow-hidden rounded-3xl border border-steel-200 bg-white shadow-md dark:border-steel-800 dark:bg-[#17251d]">
            <MaterialPassportView
              material={createdPassport}
              project={dataset.projects.find((p) => p.id === createdPassport.projectId)}
              layoutVariant="page"
              onClose={() => navigate("/app/materials")}
              mode="provider"
            />
          </div>
        </motion.div>
      </div>
      )}

      {/* New Project Modal */}
      {showNewProjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#1a2c20] space-y-4">
            <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
              Create New Project Site
            </h3>
            <form onSubmit={handleCreateNewProject} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="e.g. Rohini Commercial Complex Demolition"
                  className="w-full rounded-xl border border-steel-300 p-2.5 dark:bg-[#131f17] dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Site Address / Location
                </label>
                <input
                  type="text"
                  value={newProjectLocation}
                  onChange={(e) => setNewProjectLocation(e.target.value)}
                  placeholder="e.g. Anand Singh Rawat Marg, Rohini, Delhi"
                  className="w-full rounded-xl border border-steel-300 p-2.5 dark:bg-[#131f17] dark:text-white"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(false)}
                  className="rounded-xl border px-4 py-2 font-semibold text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingProject}
                  className="rounded-xl bg-[#164b2d] px-5 py-2 font-bold text-white hover:bg-[#22633e]"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
