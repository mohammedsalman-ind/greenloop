import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import PageMeta from "@/components/common/PageMeta";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import {
  MATERIAL_CATEGORIES,
  analyzeMaterialData,
  getDynamicMarketPriceRecommendation,
  buildPassportRecord,
  type DynamicMarketPricingResult,
  type MaterialAnalysisResult,
} from "@shared/domain/materialPassportEngine";
import type { MaterialPassport, Evidence, GeoPoint, MaterialTypeKey } from "@shared/domain/types";
import { InteractiveLocationMap } from "@/components/greenloop/InteractiveLocationMap";
import MaterialPassportChatbot from "@/components/greenloop/MaterialPassportChatbot";
import MaterialPassportView from "@/components/greenloop/MaterialPassportView";
import { uploadFile } from "@/lib/api";
import { fileToDataUrl } from "@/utils/offlineSync";
import { motion } from "motion/react";

export default function NewSurvey() {
  const { dataset, addMaterialAction, addProjectAction, setMaterialListingStatusAction } = useGreenLoopStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  // Screen Stage 1 to 8:
  // 1: Add Material (Method Selector: Guided vs AI Chatbot)
  // 2: Select Material (Category grid)
  // 3: Enter Location (Project & Map)
  // 4: Upload Photos (Photos & Documents)
  // 5: AI Material-Specific Questions (Sub-steps questionnaire)
  // 6: Review & Create Passport (Details, Specs, Dynamic Pricing)
  // 7: Passport Created (Success & Publish Options)
  // 8: Material Passport View (Full digital record)
  const initialStage = Number(params.get("stage")) || (params.get("method") === "chatbot" ? 1 : 1);
  const [currentStage, setCurrentStage] = useState<number>(initialStage);
  const [method, setMethod] = useState<"guided" | "chatbot">(() => {
    return params.get("method") === "chatbot" ? "chatbot" : "guided";
  });

  // Material Selection State (Stage 2)
  const [selectedCategory, setSelectedCategory] = useState<string>("steel");
  const [customMaterialName, setCustomMaterialName] = useState<string>("");
  const [isCustomCategory, setIsCustomCategory] = useState<boolean>(false);

  // Project & Location State (Stage 3)
  const ownedProjects = useMemo(() => {
    return dataset.projects.filter((p) => p.isOwner !== false);
  }, [dataset.projects]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
    return ownedProjects[0]?.id || dataset.projects[0]?.id || "";
  });
  const [locationAddress, setLocationAddress] = useState<string>(() => {
    return ownedProjects[0]?.location || "Anand Singh Rawat Marg, Rohini, Delhi, Delhi";
  });
  const [projectGeo, setProjectGeo] = useState<GeoPoint | undefined>(() => {
    return ownedProjects[0]?.geo || { lat: 28.7041, lng: 77.1025 };
  });

  // New Project Modal / Input State
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectLocation, setNewProjectLocation] = useState("");
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  // Photos & Documents State (Stage 4)
  const [photos, setPhotos] = useState<Evidence[]>([
    {
      kind: "site-photo",
      label: "Steel I-Beams Stockpile Front",
      ref: "/images/site/steel-beams.jpg",
      recordedAt: new Date().toISOString(),
    },
    {
      kind: "site-photo",
      label: "Profile End Flanges & Web",
      ref: "/images/site/steel-beams.jpg",
      recordedAt: new Date().toISOString(),
    },
    {
      kind: "site-photo",
      label: "Stacking & Surface Inspection",
      ref: "/images/site/steel-beams.jpg",
      recordedAt: new Date().toISOString(),
    },
  ]);
  const [uploading, setUploading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // AI Understanding & Dynamic Questions State (Stage 5)
  const [activeQuestionSubStep, setActiveQuestionSubStep] = useState<
    "basic" | "specs" | "quantity" | "condition" | "additional"
  >("basic");
  const [aiAnalysis, setAiAnalysis] = useState<MaterialAnalysisResult | null>(() => {
    return analyzeMaterialData({
      materialCategory: "steel",
      photos: [
        { ref: "/images/site/steel-beams.jpg", label: "Structural Steel I-Beams" },
      ],
    });
  });

  // Questionnaire Answers
  const [sectionType, setSectionType] = useState<string>("I-Beam");
  const [manualSectionType, setManualSectionType] = useState<string>("");
  const [dimensions, setDimensions] = useState<string>("ISMB 300 x 140");
  const [manualDimensions, setManualDimensions] = useState<string>("");
  const [grade, setGrade] = useState<string>("IS 2062 Grade E250");
  const [manualGrade, setManualGrade] = useState<string>("");
  const [length, setLength] = useState<string>("6.0m - 12.0m");
  const [manualLength, setManualLength] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("10");
  const [unit, setUnit] = useState<string>("Tonnes");
  const [condition, setCondition] = useState<string>("Good (clean, reusable)");
  const [manualCondition, setManualCondition] = useState<string>("");
  const [availableFrom, setAvailableFrom] = useState<string>(() => {
    return new Date().toISOString().slice(0, 10);
  });
  const [additionalNotes, setAdditionalNotes] = useState<string>("");

  // Dynamic Market Pricing State (Stage 6)
  const [pricingResult, setPricingResult] = useState<DynamicMarketPricingResult | null>(() => {
    return getDynamicMarketPriceRecommendation({
      materialType: "steel",
      sectionType: "I-Beam",
      quantityT: 10,
      grade: "A",
      condition: "good",
      location: "Anand Singh Rawat Marg, Rohini, Delhi",
    });
  });
  const [customAskingPrice, setCustomAskingPrice] = useState<string>("");

  // Passport Created State (Stage 7 & 8)
  const [createdPassport, setCreatedPassport] = useState<MaterialPassport | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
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

    // Calculate dynamic market pricing
    const pricing = getDynamicMarketPriceRecommendation({
      materialType: analysis.detectedCategory || selectedCategory,
      sectionType,
      quantityT: Number(quantity) || 10,
      grade: grade.includes("E350") ? "A" : "A",
      condition: condition.toLowerCase().includes("good") ? "good" : "fair",
      location: locationAddress,
    });
    setPricingResult(pricing);
    if (!customAskingPrice) {
      setCustomAskingPrice(String(pricing.suggestedAskingPricePerT));
    }
  }, [selectedCategory, customMaterialName, isCustomCategory, photos, sectionType, grade, condition, quantity, locationAddress, additionalNotes, customAskingPrice]);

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

  // Upload handler for photos and docs
  const handleFileUpload = async (files: FileList | null, kind: "site-photo" | "survey-sheet") => {
    if (!files || files.length === 0 || uploading) return;
    setUploading(true);

    try {
      for (const file of Array.from(files)) {
        let refUrl = "";
        try {
          refUrl = await uploadFile(file);
        } catch {
          refUrl = await fileToDataUrl(file);
        }

        const newEvidence: Evidence = {
          kind,
          label: file.name,
          ref: refUrl,
          recordedAt: new Date().toISOString(),
        };
        setPhotos((current) => [...current, newEvidence]);
      }
    } finally {
      setUploading(false);
    }
  };

  // Delete photo
  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
    if (selectedPhotoIndex >= index && selectedPhotoIndex > 0) {
      setSelectedPhotoIndex((i) => i - 1);
    }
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
    try {
      const targetProject = dataset.projects.find((p) => p.id === selectedProjectId) || dataset.projects[0];
      const normType = isCustomCategory && customMaterialName ? customMaterialName : selectedCategory;
      const resolvedSection = manualSectionType.trim() || sectionType || "Structural Steel";
      const resolvedGrade = manualGrade.trim() || grade || "Not specified";
      const resolvedDimensions = manualDimensions.trim() || dimensions || "Not specified";
      const resolvedLength = manualLength.trim() || length || "Not specified";
      const resolvedCondition = manualCondition.trim() || condition || "Good (clean, reusable)";
      const askingPrice = customAskingPrice ? Number(customAskingPrice) : pricingResult?.suggestedAskingPricePerT ?? 42500;

      const recordInput = buildPassportRecord({
        projectId: targetProject?.id || selectedProjectId,
        materialType: normType as MaterialTypeKey,
        name: normType === "steel" ? "Structural Steel" : normType,
        quantityT: Number(quantity) || 10,
        originalQuantity: Number(quantity) || 10,
        originalUnit: unit.toLowerCase(),
        condition: resolvedCondition.toLowerCase().includes("good") ? "good" : "fair",
        grade: "A",
        sectionType: resolvedSection,
        dimensions: resolvedDimensions,
        pricePerT: askingPrice,
        availableFrom,
        evidence: photos,
        geo: projectGeo || targetProject?.geo,
        allowNegotiation: true,
        isQuickPublished: false,
        listingStatus: "published",
        surveyNotes: additionalNotes || undefined,
        specifications: {
          "Material type": normType === "steel" ? "Structural Steel" : normType,
          "Section type": resolvedSection,
          "Grade": resolvedGrade,
          "Dimensions": resolvedDimensions,
          "Length": resolvedLength,
          "Chemical grade": "Not specified",
        },
        specificationBadges: [resolvedSection, resolvedGrade, resolvedCondition],
      });

      const passport = await addMaterialAction(recordInput);
      if (passport && typeof passport === "object" && "id" in passport) {
        setCreatedPassport(passport as MaterialPassport);
        setCurrentStage(7); // Advance to Stage 7 (Passport Created!)
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Post-Creation Listing Choice (Quick Publish vs Open to Negotiation)
  const handleSelectCommercialOption = async (option: "quick" | "negotiate") => {
    if (!createdPassport) return;
    const isQuick = option === "quick";
    await setMaterialListingStatusAction(createdPassport.id, "published");
    setCreatedPassport((prev) => (prev ? { ...prev, allowNegotiation: !isQuick, isQuickPublished: isQuick } : prev));
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 pb-24">
      <PageMeta
        title="Add Material | GreenLoop Material Passport"
        description="Create a certified digital Material Passport for your circular reusable construction assets."
      />

      {/* =========================================================================
          SCREEN 1: Add Material (Method Selection)
          ========================================================================= */}
      {currentStage === 1 && method === "guided" && (
        <motion.div
          key="stage-1"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-6"
        >
          {/* Header */}
          <div>
            <h1 className="font-archivo text-2xl sm:text-3xl font-bold tracking-tight text-[#1e3024] dark:text-white">
              Add Material
            </h1>
            <p className="mt-1 text-sm text-[#5f7063] dark:text-gray-300">
              Create a digital Material Passport for your reusable assets.
            </p>
          </div>

          {/* Creation Method Cards */}
          <div className="grid grid-cols-1 gap-4">
            {/* 1. Guided Submission (Recommended) */}
            <div
              onClick={() => {
                setMethod("guided");
                setCurrentStage(2);
              }}
              role="button"
              tabIndex={0}
              className="group flex cursor-pointer items-center justify-between rounded-2xl border-2 border-[#164b2d] bg-[#f8fbf8] p-5 sm:p-6 shadow-sm transition hover:bg-[#edf5ee] dark:border-emerald-600 dark:bg-[#16271c] dark:hover:bg-[#1b3224]"
            >
              <div className="flex items-start gap-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#e2f1e4] text-[#164b2d] dark:bg-[#1f3f2a] dark:text-[#52c974]">
                  <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-archivo text-base sm:text-lg font-bold text-[#1e3024] dark:text-white">
                      Guided Submission
                    </h3>
                    <span className="rounded-full bg-[#dff2e1] px-2.5 py-0.5 text-xs font-bold text-[#218247] dark:bg-[#1e4428] dark:text-[#6ee584]">
                      Recommended
                    </span>
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
                    Select material, add location and photos, then answer AI-generated questions.
                  </p>
                </div>
              </div>
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#164b2d] text-white transition group-hover:translate-x-0.5">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </div>
            </div>

            {/* 2. AI Material Assistant */}
            <div
              onClick={() => {
                setMethod("chatbot");
              }}
              role="button"
              tabIndex={0}
              className="group flex cursor-pointer items-center justify-between rounded-2xl border border-[#dfe8d9] bg-white p-5 sm:p-6 shadow-sm transition hover:border-[#164b2d] hover:bg-[#f8fbf8] dark:border-steel-800 dark:bg-[#142218] dark:hover:border-emerald-600 dark:hover:bg-[#182a1d]"
            >
              <div className="flex items-start gap-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#eef4ee] text-[#164b2d] dark:bg-[#1f3524] dark:text-[#52c974]">
                  <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="11" width="18" height="10" rx="2" />
                    <circle cx="12" cy="2" r="2" />
                    <path d="M12 7v4" />
                    <line x1="8" y1="16" x2="8" y2="16" />
                    <line x1="16" y1="16" x2="16" y2="16" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-archivo text-base sm:text-lg font-bold text-[#1e3024] dark:text-white">
                    AI Material Assistant
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
                    Describe your material naturally. AI guides you through the same Passport creation process.
                  </p>
                </div>
              </div>
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-steel-300 bg-steel-50 text-steel-700 transition group-hover:bg-[#164b2d] group-hover:text-white dark:border-steel-700 dark:bg-steel-800 dark:text-white">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </div>
            </div>
          </div>

          {/* Bottom Promotional Card */}
          <div className="relative overflow-hidden rounded-2xl border border-[#d6e4d6] bg-gradient-to-r from-[#eef5ee] via-[#f7faf7] to-[#e4f0e5] p-5 sm:p-6 dark:border-steel-800 dark:from-[#142318] dark:to-[#1a2c1f]">
            <div className="flex items-start gap-3.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#164b2d] text-white">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                  <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                </svg>
              </div>
              <div>
                <h4 className="font-archivo text-sm font-bold text-[#1e3024] dark:text-white">
                  One Material Passport. Multiple opportunities.
                </h4>
                <p className="text-xs text-[#5f7063] dark:text-gray-300 mt-0.5">
                  Reuse, Save cost, Reduce carbon. Certified for structural and commercial secondary placement.
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          METHOD 2: Conversational AI Material Assistant Mode
          ========================================================================= */}
      {method === "chatbot" && (
        <MaterialPassportChatbot
          onPassportCreated={(passport) => {
            setCreatedPassport(passport);
            setCurrentStage(7);
            setMethod("guided");
          }}
          onSwitchToGuided={() => {
            setMethod("guided");
            setCurrentStage(1);
          }}
        />
      )}

      {/* =========================================================================
          STEPPER BAR (Visible in Guided Stages 2, 3, 4, 5, 6)
          ========================================================================= */}
      {method === "guided" && currentStage >= 2 && currentStage <= 6 && (
        <div className="mb-6">
          <div className="flex items-center justify-between">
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
                    className={`flex flex-col items-center group ${
                      stepItem.stageTarget < currentStage ? "cursor-pointer" : "cursor-default"
                    }`}
                  >
                    <div
                      className={`flex size-8 items-center justify-center rounded-full text-xs font-bold transition ${
                        status === "active"
                          ? "bg-[#164b2d] text-white shadow-sm ring-4 ring-[#164b2d]/15"
                          : status === "completed"
                          ? "bg-[#164b2d] text-white"
                          : "border border-steel-300 bg-steel-100 text-steel-500 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-400"
                      }`}
                    >
                      {status === "completed" ? "✓" : stepItem.num}
                    </div>
                    <span
                      className={`mt-1.5 text-xs transition ${
                        status === "active"
                          ? "font-bold text-[#164b2d] dark:text-emerald-400"
                          : status === "completed"
                          ? "font-semibold text-steel-700 dark:text-steel-300"
                          : "text-steel-400 dark:text-steel-500"
                      }`}
                    >
                      {stepItem.label}
                    </span>
                  </button>

                  {idx < stepperSteps.length - 1 && (
                    <div
                      className={`h-0.5 flex-1 mx-2 transition ${
                        getStepStatus(stepItem.num) === "completed"
                          ? "bg-[#164b2d]"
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
          SCREEN 2: Select Material (Category Grid)
          ========================================================================= */}
      {method === "guided" && currentStage === 2 && (
        <motion.div
          key="stage-2"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6"
        >
          <div>
            <h2 className="font-archivo text-xl sm:text-2xl font-bold text-[#1e3024] dark:text-white">
              What material do you have?
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
              Choose the material that best matches what you want to list.
            </p>
          </div>

          {/* Grid matching Screen 2 in Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {MATERIAL_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.key && !isCustomCategory;
              return (
                <div
                  key={cat.key}
                  onClick={() => {
                    setSelectedCategory(cat.key);
                    setIsCustomCategory(false);
                  }}
                  role="button"
                  tabIndex={0}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border-2 transition shadow-xs ${
                    isSelected
                      ? "border-[#164b2d] bg-[#f5faf6] ring-2 ring-[#164b2d]/20 dark:border-emerald-500 dark:bg-[#16271c]"
                      : "border-[#dfe8d9] bg-white hover:border-[#b8c9b9] hover:bg-[#fafcfa] dark:border-steel-800 dark:bg-[#15231a] dark:hover:border-steel-700"
                  }`}
                >
                  {/* Photo Banner */}
                  <div className="relative h-32 w-full overflow-hidden bg-steel-100 dark:bg-steel-800">
                    <img src={cat.imageSrc} alt={cat.title} className="size-full object-cover transition duration-300 group-hover:scale-105" />
                    {isSelected && (
                      <div className="absolute top-3 right-3 flex size-6 items-center justify-center rounded-full bg-[#164b2d] text-white shadow-md">
                        <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="flex items-center justify-between p-4">
                    <div>
                      <h3 className="font-archivo text-base font-bold text-[#1e3024] dark:text-white">
                        {cat.title}
                      </h3>
                      <p className="text-xs text-[#5f7063] dark:text-gray-300 mt-0.5">
                        {cat.subtitle}
                      </p>
                    </div>
                    <div
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full transition ${
                        isSelected
                          ? "bg-[#164b2d] text-white"
                          : "bg-steel-100 text-steel-500 group-hover:bg-[#164b2d] group-hover:text-white dark:bg-steel-800 dark:text-steel-300"
                      }`}
                    >
                      <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Custom Material Option */}
          <div
            onClick={() => setIsCustomCategory(true)}
            className={`cursor-pointer rounded-2xl border-2 p-4 transition ${
              isCustomCategory
                ? "border-[#164b2d] bg-[#f5faf6] dark:border-emerald-500 dark:bg-[#16271c]"
                : "border-dashed border-steel-300 bg-white hover:border-steel-400 dark:border-steel-700 dark:bg-[#15231a]"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-steel-100 text-steel-600 dark:bg-steel-800 dark:text-steel-300">
                +
              </div>
              <div className="flex-1">
                <p className="font-archivo text-sm font-bold text-gray-800 dark:text-white">
                  Other / Custom Reusable Asset
                </p>
                <p className="text-xs text-gray-500">
                  Solar PV panels, Copper busbars, Reclaimed marble, Industrial tanks, etc.
                </p>
              </div>
            </div>
            {isCustomCategory && (
              <div className="mt-3">
                <input
                  type="text"
                  value={customMaterialName}
                  onChange={(e) => setCustomMaterialName(e.target.value)}
                  placeholder="Enter custom material name (e.g. 540W Commercial Solar PV Modules)..."
                  className="w-full rounded-xl border border-[#c9d9cb] bg-white px-3.5 py-2 text-xs text-gray-800 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                  autoFocus
                />
              </div>
            )}
          </div>

          {/* Navigation Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => setCurrentStage(1)}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ‹ Back
            </button>
            <button
              type="button"
              onClick={() => setCurrentStage(3)}
              className="rounded-xl bg-[#164b2d] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#22633e] transition flex items-center gap-2"
            >
              <span>Continue to Location</span>
              <span>→</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SCREEN 3: Enter Location (Project & Map)
          ========================================================================= */}
      {method === "guided" && currentStage === 3 && (
        <motion.div
          key="stage-3"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6"
        >
          <div>
            <h2 className="font-archivo text-xl sm:text-2xl font-bold text-[#1e3024] dark:text-white">
              Enter Location
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
              Select project and material location.
            </p>
          </div>

          {/* 1. Project Selector Field */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#1e3024] dark:text-gray-300">
              Project
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-steel-400">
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
                  className="w-full appearance-none rounded-xl border border-[#c9d9cb] bg-white py-2.5 pl-10 pr-9 text-xs font-semibold text-gray-800 dark:border-steel-700 dark:bg-[#15231a] dark:text-white"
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

              <button
                type="button"
                onClick={() => setShowNewProjectModal(true)}
                className="rounded-xl border border-steel-300 bg-white px-3 py-2.5 text-xs font-bold text-[#164b2d] hover:bg-steel-50 dark:border-steel-700 dark:bg-[#15231a] dark:text-white"
              >
                + New Project
              </button>
            </div>
          </div>

          {/* 2. Material Location Field with Map */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#1e3024] dark:text-gray-300">
              Material Location
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-steel-400">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
              <input
                type="text"
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                placeholder="Search address, landmark or city..."
                className="w-full rounded-xl border border-[#c9d9cb] bg-white py-2.5 pl-10 pr-4 text-xs font-medium text-gray-800 dark:border-steel-700 dark:bg-[#15231a] dark:text-white"
              />
            </div>

            {/* Interactive Map Visual */}
            <div className="overflow-hidden rounded-2xl border border-[#c9d9cb] bg-steel-100 dark:border-steel-800 dark:bg-steel-900 shadow-inner">
              <InteractiveLocationMap
                geo={projectGeo}
                address={locationAddress}
                height="280px"
                onLocationChange={(newGeo, newAddress) => {
                  setProjectGeo(newGeo);
                  if (newAddress) setLocationAddress(newAddress);
                }}
              />
            </div>

            {/* Selected Location Card matching Reference Screen 3 */}
            <div className="flex items-center justify-between rounded-xl border border-[#dfe8d9] bg-[#f8fbf8] p-3.5 dark:border-steel-800 dark:bg-[#16271c]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#164b2d] dark:text-emerald-400">
                  Selected Location
                </p>
                <p className="font-archivo text-xs font-bold text-gray-900 dark:text-white mt-0.5">
                  {locationAddress || "Anand Singh Rawat Marg, Rohini, Delhi, Delhi"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const input = prompt("Refine or enter new address:", locationAddress);
                  if (input) setLocationAddress(input);
                }}
                className="rounded-lg border border-steel-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-steel-700 dark:bg-[#1b2d20] dark:text-white"
              >
                Change
              </button>
            </div>
          </div>

          {/* Navigation Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => setCurrentStage(2)}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ‹ Back
            </button>
            <button
              type="button"
              onClick={() => setCurrentStage(4)}
              className="rounded-xl bg-[#164b2d] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#22633e] transition flex items-center gap-2"
            >
              <span>Continue to Photos</span>
              <span>→</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SCREEN 4: Upload Photos (Photos & Documents)
          ========================================================================= */}
      {method === "guided" && currentStage === 4 && (
        <motion.div
          key="stage-4"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6"
        >
          <div>
            <h2 className="font-archivo text-xl sm:text-2xl font-bold text-[#1e3024] dark:text-white">
              Material Photos
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
              Upload multiple photos from different angles. You can also add documents like test reports, invoices or site photos.
            </p>
          </div>

          {/* Uploaded Thumbnails Grid matching Screen 4 */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {photos.map((item, idx) => (
              <div
                key={idx}
                className="group relative h-36 overflow-hidden rounded-xl border border-[#c9d9cb] bg-steel-100 dark:border-steel-800 dark:bg-steel-800 shadow-2xs"
              >
                <img src={item.ref} alt={item.label} className="size-full object-cover" />
                {idx === 0 && (
                  <span className="absolute top-2 left-2 rounded-md bg-[#164b2d]/90 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                    Main photo
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(idx)}
                  className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 hover:bg-red-600"
                  title="Remove photo"
                >
                  ✕
                </button>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-2 text-[10px] text-white truncate">
                  {item.label}
                </div>
              </div>
            ))}
          </div>

          {/* Add Photos & Add Document Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files, "site-photo")}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#164b2d] bg-[#f8fbf8] p-5 text-center hover:bg-[#edf5ee] transition dark:border-emerald-600 dark:bg-[#16271c] dark:hover:bg-[#1a3123]"
            >
              <div className="flex size-10 items-center justify-center rounded-xl bg-[#e2f1e4] text-[#164b2d] mb-1.5 dark:bg-[#1f3f2a] dark:text-[#52c974]">
                +
              </div>
              <p className="font-archivo text-xs font-bold text-[#164b2d] dark:text-emerald-400">
                Add more photos
              </p>
              <p className="text-[10px] text-gray-500">(JPG, PNG, WebP)</p>
            </button>

            <input
              type="file"
              ref={docInputRef}
              accept=".pdf,.doc,.docx,image/*"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files, "survey-sheet")}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => docInputRef.current?.click()}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-steel-300 bg-white p-5 text-center hover:border-steel-400 hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#15231a]"
            >
              <div className="flex size-10 items-center justify-center rounded-xl bg-steel-100 text-steel-600 mb-1.5 dark:bg-steel-800 dark:text-steel-300">
                📄
              </div>
              <p className="font-archivo text-xs font-bold text-gray-800 dark:text-white">
                Add document
              </p>
              <p className="text-[10px] text-gray-500">(PDF, DOC, Images)</p>
            </button>
          </div>

          {/* Tips for better results Callout Box matching Reference Screen 4 */}
          <div className="rounded-2xl border border-[#cbe1ce] bg-[#f3faf4] p-4 text-xs text-[#294a33] dark:border-emerald-800/80 dark:bg-[#14261b] dark:text-emerald-200">
            <div className="flex items-start gap-3">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#164b2d] text-white text-[11px] font-bold">
                i
              </span>
              <div>
                <p className="font-bold">Tips for better results:</p>
                <ul className="mt-1 space-y-0.5 list-disc list-inside text-[11px] text-[#40684c] dark:text-emerald-300">
                  <li>Include clear, well-lit photos</li>
                  <li>Show labels, markings and dimensions if available</li>
                  <li>Upload site or storage photos</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Navigation Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => setCurrentStage(3)}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ‹ Back
            </button>
            <button
              type="button"
              onClick={() => setCurrentStage(5)}
              className="rounded-xl bg-[#164b2d] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#22633e] transition flex items-center gap-2"
            >
              <span>Continue to Details</span>
              <span>→</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SCREEN 5: AI Material-Specific Questions
          ========================================================================= */}
      {method === "guided" && currentStage === 5 && (
        <motion.div
          key="stage-5"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6"
        >
          <div>
            <h2 className="font-archivo text-xl sm:text-2xl font-bold text-[#1e3024] dark:text-white">
              AI Material-Specific Questions
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
              Answer questions based on your selected material.
            </p>
          </div>

          {/* 2-Column Questionnaire Layout matching Reference Screen 5 */}
          <div className="grid grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)] gap-6">
            {/* Left Column: Sub-step Navigation */}
            <div className="space-y-1 rounded-2xl border border-[#dfe8d9] bg-white p-3 dark:border-steel-800 dark:bg-[#15231a] self-start">
              {[
                { id: "basic", label: "Basic Details" },
                { id: "specs", label: "Material Specifications" },
                { id: "quantity", label: "Quantity & Dimensions" },
                { id: "condition", label: "Condition" },
                { id: "additional", label: "Additional Information" },
              ].map((sub) => {
                const isActive = activeQuestionSubStep === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveQuestionSubStep(sub.id as any)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition ${
                      isActive
                        ? "bg-[#eef6ef] font-bold text-[#164b2d] dark:bg-[#1a3322] dark:text-emerald-400"
                        : "text-steel-600 hover:bg-steel-50 dark:text-steel-400 dark:hover:bg-steel-800"
                    }`}
                  >
                    <span
                      className={`size-2 rounded-full ${
                        isActive ? "bg-[#164b2d] ring-2 ring-[#164b2d]/30" : "bg-steel-300 dark:bg-steel-600"
                      }`}
                    />
                    <span>{sub.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right Column: AI Bubble & Question Card */}
            <div className="space-y-4">
              {/* AI Understanding Speech Bubble */}
              <div className="flex items-start gap-3 rounded-2xl border border-[#d6e3d6] bg-[#f8fbf8] p-4 shadow-xs dark:border-steel-800 dark:bg-[#16271c]">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#164b2d] text-white text-xs font-bold">
                  GL
                </div>
                <div>
                  <p className="text-xs text-[#1e3024] dark:text-gray-200 leading-relaxed font-medium">
                    {aiAnalysis?.aiObservationBubble ||
                      "Based on your photos, this appears to be structural steel. Let's confirm some details."}
                  </p>
                  {aiAnalysis?.ocrDetectedText && aiAnalysis.ocrDetectedText.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <span className="text-[10px] text-gray-500 font-mono">OCR Markings:</span>
                      {aiAnalysis.ocrDetectedText.map((t, i) => (
                        <span key={i} className="rounded bg-white px-1.5 py-0.2 text-[9px] font-mono text-gray-700 border dark:bg-black/30 dark:text-gray-300">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Sub-step 1: Basic Details Question Card */}
              {activeQuestionSubStep === "basic" && (
                <div className="rounded-2xl border border-[#dfe8d9] bg-white p-5 shadow-sm dark:border-steel-800 dark:bg-[#16251b] space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                        What type of steel section is it?
                      </h3>
                      <p className="text-xs text-gray-500 mt-0.5">Select the most accurate option.</p>
                    </div>
                    <img
                      src={photos[0]?.ref || "/images/site/steel-beams.jpg"}
                      alt="Thumbnail"
                      className="size-16 rounded-xl object-cover border"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-2 gap-2.5">
                    {["I-Beam", "H-Beam", "Channel", "Angle"].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setSectionType(opt);
                          setManualSectionType("");
                        }}
                        className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                          sectionType === opt && !manualSectionType
                            ? "border-[#164b2d] bg-[#f0f7f1] text-[#164b2d] dark:border-emerald-500 dark:bg-[#1e3825] dark:text-white"
                            : "border-steel-200 bg-white text-gray-800 hover:bg-steel-50 dark:border-steel-700 dark:bg-[#131f17] dark:text-gray-200"
                        }`}
                      >
                        <span
                          className={`flex size-4 items-center justify-center rounded-full border ${
                            sectionType === opt && !manualSectionType
                              ? "border-[#164b2d] bg-[#164b2d] text-white"
                              : "border-gray-400"
                          }`}
                        >
                          {sectionType === opt && !manualSectionType ? "✓" : ""}
                        </span>
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const val = prompt("Enter specific steel section or profile:", manualSectionType);
                        if (val !== null) setManualSectionType(val);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-xs font-semibold ${
                        manualSectionType
                          ? "border-[#164b2d] bg-[#f0f7f1] text-[#164b2d]"
                          : "border-steel-200 text-gray-600 hover:bg-steel-50 dark:border-steel-700 dark:text-gray-300"
                      }`}
                    >
                      <span>Other (specify): {manualSectionType || "Enter manually"}</span>
                      <span>✏️</span>
                    </button>
                  </div>

                  {/* Skip banner */}
                  <div className="flex items-center justify-between rounded-xl bg-[#f8fbf8] p-3 text-xs dark:bg-[#142318]">
                    <span className="text-gray-500">Not sure? You can select "Other" or skip this question.</span>
                    <button
                      type="button"
                      onClick={() => setActiveQuestionSubStep("specs")}
                      className="rounded-lg bg-steel-200 px-3 py-1 text-xs font-bold text-steel-700 hover:bg-steel-300 dark:bg-steel-700 dark:text-white"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-step 2: Material Specifications */}
              {activeQuestionSubStep === "specs" && (
                <div className="rounded-2xl border border-[#dfe8d9] bg-white p-5 shadow-sm dark:border-steel-800 dark:bg-[#16251b] space-y-4">
                  <div>
                    <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                      Section Dimensions & Profile Depth
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">Select standard IS profile if known.</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {["ISMB 150–200", "ISMB 250–300", "ISMB 400+", "Not specified"].map((dim) => (
                      <button
                        key={dim}
                        type="button"
                        onClick={() => {
                          setDimensions(dim);
                          setManualDimensions("");
                        }}
                        className={`rounded-xl border p-2.5 text-xs font-semibold transition ${
                          dimensions === dim && !manualDimensions
                            ? "border-[#164b2d] bg-[#f0f7f1] text-[#164b2d]"
                            : "border-steel-200 bg-white text-gray-800 hover:bg-steel-50 dark:border-steel-700 dark:bg-[#131f17] dark:text-gray-200"
                        }`}
                      >
                        {dim}
                      </button>
                    ))}
                  </div>

                  <div className="pt-2">
                    <label className="block text-xs font-bold text-gray-800 dark:text-white mb-1.5">
                      Material Grade / Standard
                    </label>
                    <select
                      value={manualGrade ? "__other__" : grade}
                      onChange={(e) => {
                        if (e.target.value === "__other__") {
                          const val = prompt("Enter specific steel grade (e.g. IS 2062 Grade E410):", manualGrade);
                          if (val !== null) setManualGrade(val);
                        } else {
                          setGrade(e.target.value);
                          setManualGrade("");
                        }
                      }}
                      className="w-full rounded-xl border border-steel-300 bg-white p-2.5 text-xs text-gray-800 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                    >
                      <option value="IS 2062 Grade E250">IS 2062 Grade E250 (Standard Structural)</option>
                      <option value="IS 2062 Grade E350">IS 2062 Grade E350 (High Tensile)</option>
                      <option value="Commercial Mild Steel">Commercial Mild Steel</option>
                      <option value="Not specified">Not specified / Unknown</option>
                      <option value="__other__">{manualGrade ? `Custom: ${manualGrade}` : "Other / Enter manually..."}</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Sub-step 3: Quantity & Dimensions */}
              {activeQuestionSubStep === "quantity" && (
                <div className="rounded-2xl border border-[#dfe8d9] bg-white p-5 shadow-sm dark:border-steel-800 dark:bg-[#16251b] space-y-4">
                  <div>
                    <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                      Quantity & Piece Length
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">Specify available tonnage and span.</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                        Quantity
                      </label>
                      <input
                        type="number"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="w-full rounded-xl border border-steel-300 bg-white p-2.5 text-xs font-bold text-gray-900 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                        Unit
                      </label>
                      <select
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        className="w-full rounded-xl border border-steel-300 bg-white p-2.5 text-xs font-semibold text-gray-900 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                      >
                        <option value="Tonnes">Tonnes</option>
                        <option value="Pieces">Pieces</option>
                        <option value="Meters">Meters</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                      Section Length Range
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {["6.0m - 12.0m", "3.0m - 6.0m", "< 3.0m Off-cuts", "Not specified"].map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => {
                            setLength(l);
                            setManualLength("");
                          }}
                          className={`rounded-xl border p-2 text-xs font-semibold transition ${
                            length === l && !manualLength
                              ? "border-[#164b2d] bg-[#f0f7f1] text-[#164b2d]"
                              : "border-steel-200 bg-white text-gray-800 hover:bg-steel-50 dark:border-steel-700 dark:bg-[#131f17] dark:text-gray-200"
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-step 4: Condition */}
              {activeQuestionSubStep === "condition" && (
                <div className="rounded-2xl border border-[#dfe8d9] bg-white p-5 shadow-sm dark:border-steel-800 dark:bg-[#16251b] space-y-4">
                  <div>
                    <h3 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                      Physical Surface Condition
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">Determines direct reuse eligibility.</p>
                  </div>

                  <div className="space-y-2">
                    {[
                      "Good (clean, reusable)",
                      "Light Surface Rust (Structural sound)",
                      "Bolted with Baseplates / Pre-drilled",
                      "Fair (needs surface cleaning)",
                      "Scrap Melting Only",
                    ].map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => {
                          setCondition(cond);
                          setManualCondition("");
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border p-3 text-xs font-semibold transition ${
                          condition === cond && !manualCondition
                            ? "border-[#164b2d] bg-[#f0f7f1] text-[#164b2d]"
                            : "border-steel-200 bg-white text-gray-800 hover:bg-steel-50 dark:border-steel-700 dark:bg-[#131f17] dark:text-gray-200"
                        }`}
                      >
                        <span>{cond}</span>
                        {condition === cond && !manualCondition && <span>✓</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Sub-step 5: Additional Information */}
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
                      Available From Date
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
                      placeholder="e.g. Salvaged from Rohini commercial building demolition. Stacked on level concrete platform."
                      className="w-full rounded-xl border border-steel-300 bg-white p-2.5 text-xs text-gray-800 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => {
                if (activeQuestionSubStep === "basic") setCurrentStage(4);
                else if (activeQuestionSubStep === "specs") setActiveQuestionSubStep("basic");
                else if (activeQuestionSubStep === "quantity") setActiveQuestionSubStep("specs");
                else if (activeQuestionSubStep === "condition") setActiveQuestionSubStep("quantity");
                else setActiveQuestionSubStep("condition");
              }}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ‹ Back
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeQuestionSubStep === "basic") setActiveQuestionSubStep("specs");
                else if (activeQuestionSubStep === "specs") setActiveQuestionSubStep("quantity");
                else if (activeQuestionSubStep === "quantity") setActiveQuestionSubStep("condition");
                else if (activeQuestionSubStep === "condition") setActiveQuestionSubStep("additional");
                else setCurrentStage(6); // To Review!
              }}
              className="rounded-xl bg-[#164b2d] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#22633e] transition flex items-center gap-2"
            >
              <span>{activeQuestionSubStep === "additional" ? "Continue to Review" : "Save & Continue"}</span>
              <span>→</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SCREEN 6: Review & Create Passport
          ========================================================================= */}
      {method === "guided" && currentStage === 6 && (
        <motion.div
          key="stage-6"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="space-y-6"
        >
          <div>
            <h2 className="font-archivo text-xl sm:text-2xl font-bold text-[#1e3024] dark:text-white">
              Review & Create Passport
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
              Check all details before creating your Material Passport.
            </p>
          </div>

          {/* 2-Column Desktop Layout matching Reference Screen 6 */}
          <div className="grid grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] gap-6">
            {/* Left Column: Photo Preview */}
            <div className="space-y-3">
              <div className="relative h-64 overflow-hidden rounded-2xl border border-steel-200 bg-steel-100 dark:border-steel-800 dark:bg-steel-800 shadow-sm">
                <img
                  src={photos[selectedPhotoIndex]?.ref || "/images/site/steel-beams.jpg"}
                  alt="Material Review"
                  className="size-full object-cover"
                />
                <div className="absolute bottom-3 left-3 rounded-xl bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs">
                  View all photos ({photos.length})
                </div>
              </div>

              {/* Thumbnails row */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {photos.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedPhotoIndex(i)}
                    className={`size-14 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                      selectedPhotoIndex === i ? "border-[#164b2d]" : "border-steel-200 opacity-60"
                    }`}
                  >
                    <img src={p.ref} alt="Thumb" className="size-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            {/* Right Column: Material Details, Specs, Dynamic Pricing */}
            <div className="space-y-4">
              {/* Card 1: Material Details */}
              <div className="rounded-2xl border border-[#dfe8d9] bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#16251b]">
                <div className="flex items-center justify-between pb-3 border-b border-steel-100 dark:border-steel-800">
                  <h3 className="font-archivo text-sm font-bold text-gray-900 dark:text-white">
                    Material Details
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentStage(5);
                      setActiveQuestionSubStep("basic");
                    }}
                    className="text-xs font-bold text-[#164b2d] hover:underline dark:text-emerald-400"
                  >
                    Edit
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
                  <span className="text-gray-500">Material type</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {selectedCategory === "steel" ? "Structural Steel" : selectedCategory}
                  </span>

                  <span className="text-gray-500">Section type</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {manualSectionType || sectionType || "I-Beam"}
                  </span>

                  <span className="text-gray-500">Grade</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {manualGrade || grade || "Not specified"}
                  </span>

                  <span className="text-gray-500">Quantity</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {quantity} {unit}
                  </span>

                  <span className="text-gray-500">Location</span>
                  <span className="font-semibold text-gray-900 dark:text-white truncate">
                    {locationAddress}
                  </span>

                  <span className="text-gray-500">Condition</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {manualCondition || condition || "Good (clean, reusable)"}
                  </span>
                </div>
              </div>

              {/* Card 2: Specifications */}
              <div className="rounded-2xl border border-[#dfe8d9] bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#16251b]">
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
                    className="text-xs font-bold text-[#164b2d] hover:underline dark:text-emerald-400"
                  >
                    Edit
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
                  <span className="text-gray-500">Dimensions</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {manualDimensions || dimensions || "Not specified"}
                  </span>

                  <span className="text-gray-500">Length</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {manualLength || length || "Not specified"}
                  </span>

                  <span className="text-gray-500">Chemical grade</span>
                  <span className="font-semibold text-gray-900 dark:text-white">Not specified</span>
                </div>
              </div>

              {/* Card 3: Dynamic Market Pricing Card (Requirement 4) */}
              {pricingResult && (
                <div className="rounded-2xl border border-[#b8dbc0] bg-gradient-to-br from-[#f2faf3] to-[#e7f5e9] p-5 shadow-sm dark:border-emerald-800 dark:from-[#13281c] dark:to-[#173223] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1e5835] dark:text-emerald-300">
                      Live Market Benchmark & Pricing
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                      {pricingResult.confidencePercent}% Confidence
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="rounded-xl bg-white/80 p-3 dark:bg-black/20">
                      <p className="text-[10px] text-gray-500 uppercase tracking-wide">Mandi Scrap Benchmark</p>
                      <p className="text-base font-bold text-gray-800 dark:text-white">
                        ₹{pricingResult.benchmarkPricePerT.toLocaleString("en-IN")}/t
                      </p>
                      <p className="text-[10px] text-gray-400">Scrap melting floor</p>
                    </div>

                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/40 p-3">
                      <p className="text-[10px] text-[#164b2d] font-semibold uppercase tracking-wide dark:text-emerald-300">Suggested Asking Price</p>
                      <p className="text-base font-bold text-[#164b2d] dark:text-emerald-400">
                        ₹{pricingResult.suggestedAskingPricePerT.toLocaleString("en-IN")}/t
                      </p>
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-300">
                        Saves buyer {pricingResult.buyerSavingsPercent}% vs new
                      </p>
                    </div>
                  </div>

                  <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                    {pricingResult.explanation}
                  </p>

                  <div className="pt-2 flex items-center gap-3">
                    <label className="text-xs font-bold text-gray-800 dark:text-white shrink-0">
                      Your Asking Price (₹/t):
                    </label>
                    <input
                      type="number"
                      value={customAskingPrice}
                      onChange={(e) => setCustomAskingPrice(e.target.value)}
                      className="w-36 rounded-xl border border-emerald-400 bg-white px-3 py-1.5 text-xs font-bold text-[#164b2d] dark:bg-[#131f17] dark:text-white"
                    />
                  </div>

                  <p className="text-[10px] text-gray-400 italic">
                    Source: {pricingResult.source} · Updated: {pricingResult.lastUpdatedDate}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Bar */}
          <div className="flex items-center justify-between pt-4 border-t border-steel-200 dark:border-steel-800">
            <button
              type="button"
              onClick={() => setCurrentStage(5)}
              className="rounded-xl border border-steel-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1e3024] hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
            >
              ‹ Back
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleCreatePassport}
              className="rounded-xl bg-[#164b2d] px-7 py-3 text-sm font-bold text-white shadow-md hover:bg-[#22633e] disabled:opacity-50 transition flex items-center gap-2"
            >
              {isSubmitting ? (
                <span>Issuing Passport...</span>
              ) : (
                <>
                  <span>Create Material Passport</span>
                  <span>→</span>
                </>
              )}
            </button>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SCREEN 7: Passport Created!
          ========================================================================= */}
      {currentStage === 7 && createdPassport && (
        <motion.div
          key="stage-7"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="rounded-3xl border border-[#dfe8d9] bg-white p-6 sm:p-10 shadow-lg dark:border-steel-800 dark:bg-[#16251b] space-y-7"
        >
          {/* Success Checkmark & Title */}
          <div className="text-center space-y-2">
            <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-[#e2f1e4] text-[#164b2d] dark:bg-emerald-950/60 dark:text-emerald-400 shadow-sm">
              <svg className="size-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h2 className="font-archivo text-2xl sm:text-3xl font-bold text-[#1e3024] dark:text-white">
              Material Passport Created!
            </h2>
            <p className="max-w-md mx-auto text-xs sm:text-sm text-[#5f7063] dark:text-gray-300">
              Your material has been added to GreenLoop's inventory and is now ready for verification and matching.
            </p>
          </div>

          {/* Passport ID Capsule matching Reference Screen 7 */}
          <div className="mx-auto max-w-sm rounded-2xl border border-[#c9d9cb] bg-[#f8fbf8] p-4 text-center dark:border-steel-700 dark:bg-[#132217]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
              Passport ID
            </p>
            <div className="mt-1 flex items-center justify-center gap-2 font-archivo text-xl font-bold text-[#164b2d] dark:text-emerald-400">
              <span>{createdPassport.id}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdPassport.id);
                  setCopySuccess(true);
                  setTimeout(() => setCopySuccess(false), 2000);
                }}
                className="text-gray-400 hover:text-gray-700 dark:hover:text-white"
                title="Copy Passport ID"
              >
                {copySuccess ? "✓" : "📋"}
              </button>
            </div>
          </div>

          {/* Post-Creation Options: Quick Publish vs Open to Negotiation (Requirement 5) */}
          <div className="mx-auto max-w-lg space-y-2">
            <p className="text-xs font-bold text-center text-gray-700 dark:text-gray-300 uppercase tracking-wider">
              Choose Commercial Terms
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSelectCommercialOption("quick")}
                className={`rounded-2xl border p-4 text-left transition ${
                  createdPassport.isQuickPublished
                    ? "border-amber-500 bg-amber-50 ring-2 ring-amber-400/30 dark:bg-amber-950/30"
                    : "border-steel-200 bg-white hover:border-amber-300 dark:border-steel-700 dark:bg-[#15231a]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">⚡</span>
                  <h4 className="font-archivo text-xs font-bold text-amber-900 dark:text-amber-300">
                    Quick Publish
                  </h4>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                  Fixed non-negotiable price for rapid instant checkout by verified buyers.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectCommercialOption("negotiate")}
                className={`rounded-2xl border p-4 text-left transition ${
                  createdPassport.allowNegotiation && !createdPassport.isQuickPublished
                    ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/30 dark:bg-emerald-950/30"
                    : "border-steel-200 bg-white hover:border-emerald-400 dark:border-steel-700 dark:bg-[#15231a]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">🤝</span>
                  <h4 className="font-archivo text-xs font-bold text-emerald-900 dark:text-emerald-300">
                    Open to Negotiation
                  </h4>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                  Flexible terms; receive counter-offers and negotiate delivery allocations.
                </p>
              </button>
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="mx-auto max-w-sm space-y-2.5">
            <button
              type="button"
              onClick={() => setCurrentStage(8)}
              className="w-full rounded-xl bg-[#164b2d] py-3 text-sm font-bold text-white shadow-md hover:bg-[#22633e] transition"
            >
              View Passport
            </button>
            <button
              type="button"
              onClick={() => {
                setCurrentStage(1);
                setMethod("guided");
              }}
              className="w-full rounded-xl border border-steel-300 bg-white py-2.5 text-xs font-semibold text-gray-800 hover:bg-steel-50 transition dark:border-steel-700 dark:bg-[#15231a] dark:text-white"
            >
              Add Another Material
            </button>
          </div>

          {/* Next Steps cards matching Reference Screen 7 */}
          <div className="mx-auto max-w-lg rounded-2xl border border-[#dfe8d9] bg-[#fafcfa] p-5 dark:border-steel-800 dark:bg-[#142217] space-y-4">
            <h4 className="font-archivo text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
              Next Steps
            </h4>

            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[#164b2d] text-xs">
                  🛡️
                </span>
                <div>
                  <p className="font-bold text-gray-900 dark:text-white">Verification</p>
                  <p className="text-gray-500">Our team will review the details and photos.</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[#164b2d] text-xs">
                  🎯
                </span>
                <div>
                  <p className="font-bold text-gray-900 dark:text-white">Matching</p>
                  <p className="text-gray-500">We'll notify you when there are buyer interests.</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[#164b2d] text-xs">
                  📊
                </span>
                <div>
                  <p className="font-bold text-gray-900 dark:text-white">Manage</p>
                  <p className="text-gray-500">You can track status in your provider dashboard.</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* =========================================================================
          SCREEN 8: Material Passport View (Full Digital Record)
          ========================================================================= */}
      {currentStage === 8 && createdPassport && (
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
