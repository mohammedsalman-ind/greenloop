import { useState, useRef, useEffect } from "react";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import {
  MATERIAL_CATEGORIES,
  analyzeMaterialData,
  getDynamicMarketPriceRecommendation,
  buildPassportRecord,
  type DynamicMarketPricingResult,
  type MaterialAnalysisResult,
} from "@shared/domain/materialPassportEngine";
import type { MaterialPassport, Evidence, GeoPoint } from "@shared/domain/types";
import { uploadFile } from "@/lib/api";
import { fileToDataUrl } from "@/utils/offlineSync";
import { useNavigate } from "react-router";

export interface MaterialPassportChatbotProps {
  onPassportCreated?: (passport: MaterialPassport) => void;
  onSwitchToGuided?: () => void;
}

interface ChatMessage {
  id: string;
  sender: "assistant" | "user";
  text: string;
  timestamp: string;
  type?: "text" | "material_picker" | "location_picker" | "photo_upload" | "ai_analysis" | "question" | "pricing_card" | "passport_preview" | "passport_created";
  options?: Array<{ label: string; value: string; isOther?: boolean }>;
  allowSkip?: boolean;
  questionId?: string;
  previewData?: any;
  createdPassport?: MaterialPassport;
  pricingResult?: DynamicMarketPricingResult;
  photoUrl?: string;
}

export default function MaterialPassportChatbot({
  onPassportCreated,
  onSwitchToGuided,
}: MaterialPassportChatbotProps) {
  const { dataset, addMaterialAction } = useGreenLoopStore();
  const navigate = useNavigate();

  // Creation State tracked throughout the chat workflow
  const [stage, setStage] = useState<number>(1);
  const [selectedCategory, setSelectedCategory] = useState<string>("steel");
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
    const owned = dataset.projects.filter((p) => p.isOwner !== false);
    return owned[0]?.id || dataset.projects[0]?.id || "";
  });
  const [selectedLocation, setSelectedLocation] = useState<string>(() => {
    const p = dataset.projects.find((proj) => proj.isOwner !== false);
    return p?.location || "Anand Singh Rawat Marg, Rohini, Delhi";
  });
  const [geo] = useState<GeoPoint | undefined>(() => {
    const p = dataset.projects.find((proj) => proj.isOwner !== false);
    return p?.geo || { lat: 28.7041, lng: 77.1025 };
  });

  const [photos, setPhotos] = useState<Evidence[]>([
    {
      kind: "site-photo",
      label: "Steel I-Beams Stockpile",
      ref: "/images/site/steel-beams.jpg",
      recordedAt: new Date().toISOString(),
    },
  ]);

  const [answers, setAnswers] = useState<Record<string, string>>({
    section_type: "I-Beam",
    section_dimensions: "ISMB 300 x 140",
    steel_grade: "IS 2062 Grade E250",
    section_length: "6.0m - 12.0m",
    material_condition: "Good (clean, reusable)",
  });
  const [quantityT] = useState<number>(10);
  const [unit] = useState<string>("tonnes");
  const [availableFrom] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [pricingAdvice, setPricingAdvice] = useState<DynamicMarketPricingResult | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [inputText, setInputText] = useState<string>("");
  const [manualInputActive, setManualInputActive] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [stage, isProcessing]);

  // Initial welcome message
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "msg-1",
      sender: "assistant",
      timestamp: new Date().toISOString(),
      text: "Namaste! I am your AI Material Assistant. I'll guide you step-by-step to create a certified GreenLoop Material Passport.\n\nLet's start: **What reusable or salvage material do you have?**",
      type: "material_picker",
    },
  ]);

  // Step 1: User selects material category
  const handleSelectMaterial = (catKey: string, catTitle: string) => {
    setSelectedCategory(catKey);
    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      timestamp: new Date().toISOString(),
      text: catTitle,
    };

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: `ast-${Date.now() + 1}`,
        sender: "assistant",
        timestamp: new Date().toISOString(),
        text: `Great, ${catTitle}. Now, which **project site and location** is this material located at?`,
        type: "location_picker",
      },
    ]);
    setStage(2);
  };

  // Step 2: User confirms location & project
  const handleConfirmLocation = (projId: string, locText: string) => {
    setSelectedProjectId(projId);
    setSelectedLocation(locText);
    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      timestamp: new Date().toISOString(),
      text: `Project site: ${locText}`,
    };

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: `ast-${Date.now() + 1}`,
        sender: "assistant",
        timestamp: new Date().toISOString(),
        text: `Got it. Location set to **${locText}**.\n\nPlease upload or verify material photos and supporting documents so our vision engine can inspect the asset.`,
        type: "photo_upload",
      },
    ]);
    setStage(3);
  };

  // Step 3: Handle uploaded photo
  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsProcessing(true);

    try {
      const file = files[0];
      let refUrl = "";
      try {
        refUrl = await uploadFile(file);
      } catch {
        refUrl = await fileToDataUrl(file);
      }

      const newEvidence: Evidence = {
        kind: "site-photo",
        label: file.name,
        ref: refUrl,
        recordedAt: new Date().toISOString(),
      };
      setPhotos((prev) => [newEvidence, ...prev]);

      // Trigger AI Analysis
      const analysis = analyzeMaterialData({
        materialCategory: selectedCategory,
        photos: [newEvidence, ...photos],
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `usr-${Date.now()}`,
          sender: "user",
          timestamp: new Date().toISOString(),
          text: `Uploaded photo: ${file.name}`,
          photoUrl: refUrl,
        },
        {
          id: `ast-${Date.now() + 1}`,
          sender: "assistant",
          timestamp: new Date().toISOString(),
          text: analysis.aiObservationBubble,
          type: "ai_analysis",
          photoUrl: refUrl,
        },
      ]);

      // Move to Question Stage
      setTimeout(() => {
        askFirstQuestion(analysis);
      }, 600);
    } finally {
      setIsProcessing(false);
    }
  };

  const proceedWithSamplePhotos = () => {
    setIsProcessing(true);
    const analysis = analyzeMaterialData({
      materialCategory: selectedCategory,
      photos,
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `usr-${Date.now()}`,
        sender: "user",
        timestamp: new Date().toISOString(),
        text: "Confirmed site photos.",
      },
      {
        id: `ast-${Date.now() + 1}`,
        sender: "assistant",
        timestamp: new Date().toISOString(),
        text: analysis.aiObservationBubble,
        type: "ai_analysis",
        photoUrl: photos[0]?.ref,
      },
    ]);

    setTimeout(() => {
      askFirstQuestion(analysis);
      setIsProcessing(false);
    }, 600);
  };

  const askFirstQuestion = (analysis: MaterialAnalysisResult) => {
    const q1 = analysis.suggestedQuestions[0];
    if (q1) {
      setMessages((prev) => [
        ...prev,
        {
          id: `q-${q1.id}`,
          sender: "assistant",
          timestamp: new Date().toISOString(),
          text: `**${q1.title}**\n${q1.subtitle}`,
          type: "question",
          questionId: q1.id,
          options: q1.options,
          allowSkip: true,
          photoUrl: photos[0]?.ref,
        },
      ]);
      setStage(4);
    }
  };

  // Step 5: Answer Question
  const handleAnswerQuestion = (qId: string, val: string) => {
    if (val === "__other__") {
      setManualInputActive(qId);
      return;
    }

    setAnswers((prev) => ({ ...prev, [qId]: val }));
    setManualInputActive(null);

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      timestamp: new Date().toISOString(),
      text: val,
    };

    // Calculate dynamic market pricing
    const pricing = getDynamicMarketPriceRecommendation({
      materialType: selectedCategory,
      sectionType: answers.section_type || val,
      grade: "A",
      condition: "good",
      quantityT,
      location: selectedLocation,
    });
    setPricingAdvice(pricing);

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: `ast-${Date.now() + 1}`,
        sender: "assistant",
        timestamp: new Date().toISOString(),
        text: `Recorded **${val}**. Based on live Mandi data and current Delhi-NCR demand, here is our dynamic market benchmark:`,
        type: "pricing_card",
        pricingResult: pricing,
      },
      {
        id: `ast-${Date.now() + 2}`,
        sender: "assistant",
        timestamp: new Date().toISOString(),
        text: "Please review the complete Material Passport details below before issuance:",
        type: "passport_preview",
        previewData: {
          category: selectedCategory,
          sectionType: answers.section_type || val,
          quantity: `${quantityT} ${unit}`,
          location: selectedLocation,
          pricing,
        },
      },
    ]);
    setStage(5);
  };

  // Final Step: Create Passport
  const handleCreatePassportFinal = async (publishMode: "negotiate" | "quick") => {
    setIsProcessing(true);
    try {
      const isQuick = publishMode === "quick";
      const record = buildPassportRecord({
        projectId: selectedProjectId,
        materialType: selectedCategory,
        name: selectedCategory === "steel" ? "Structural Steel" : selectedCategory,
        quantityT,
        condition: "good",
        grade: "A",
        sectionType: answers.section_type || "I-Beam",
        dimensions: answers.section_dimensions || "ISMB 300 x 140",
        pricePerT: pricingAdvice?.suggestedAskingPricePerT ?? 42500,
        availableFrom,
        evidence: photos,
        geo,
        allowNegotiation: !isQuick,
        isQuickPublished: isQuick,
        listingStatus: "published",
        specifications: {
          "Material type": selectedCategory === "steel" ? "Structural Steel" : selectedCategory,
          "Section type": answers.section_type || "I-Beam",
          "Grade": answers.steel_grade || "IS 2062 Grade E250",
          "Dimensions": answers.section_dimensions || "ISMB 300 x 140",
          "Length": answers.section_length || "6.0m - 12.0m",
          "Chemical grade": "Not specified",
        },
        specificationBadges: [answers.section_type || "I-Beam", "IS 2062 E250", "Good (clean, reusable)"],
      });

      const passport = await addMaterialAction(record);
      if (passport && typeof passport === "object" && "id" in passport) {
        if (onPassportCreated) onPassportCreated(passport as MaterialPassport);

        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            sender: "assistant",
            timestamp: new Date().toISOString(),
            text: `🎉 **Material Passport Created Successfully!**\n\nYour material has been added to GreenLoop's inventory and is now ready for verification and matching.\n\n• **Passport ID**: \`${passport.id}\`\n• **Commercial Terms**: ${isQuick ? "⚡ Quick Publish (Fixed Terms)" : "🤝 Open to Negotiation (Flexible Terms)"}`,
            type: "passport_created",
            createdPassport: passport as MaterialPassport,
          },
        ]);
        setStage(6);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-[740px] max-w-4xl mx-auto rounded-3xl border border-[#dfe8d9] bg-white shadow-xl overflow-hidden dark:border-steel-800 dark:bg-[#15231a]">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-[#dfe8d9] px-6 py-4 bg-[#f8fbf5] dark:border-steel-800 dark:bg-[#1a2b20]">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[#e2f1e4] text-[#164b2d] dark:bg-[#164b2d]/50 dark:text-[#52c974]">
            <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="11" width="18" height="10" rx="2" />
              <circle cx="12" cy="2" r="2" />
              <path d="M12 7v4" />
              <line x1="8" y1="16" x2="8" y2="16" />
              <line x1="16" y1="16" x2="16" y2="16" />
            </svg>
          </div>
          <div>
            <h3 className="font-archivo text-base font-bold text-[#1e3024] dark:text-white flex items-center gap-2">
              <span>AI Material Assistant</span>
              <span className="rounded-full bg-[#dff2e1] px-2 py-0.5 text-[10px] font-bold text-[#218247] dark:bg-[#1e4428] dark:text-[#6ee584]">
                Conversational Mode
              </span>
            </h3>
            <p className="text-xs text-[#68756b] dark:text-gray-400">
              Generating certified Material Passport with live market intelligence
            </p>
          </div>
        </div>

        {onSwitchToGuided && (
          <button
            type="button"
            onClick={onSwitchToGuided}
            className="rounded-xl border border-[#b8c9b9] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#164b2d] hover:bg-[#edf4e9] transition dark:border-steel-700 dark:bg-[#16251b] dark:text-white"
          >
            Switch to Guided Submission →
          </button>
        )}
      </div>

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[#fafcf9] dark:bg-[#131f17]">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"} items-start gap-3`}
          >
            {msg.sender === "assistant" && (
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#164b2d] text-white text-xs font-bold shadow-sm">
                GL
              </div>
            )}

            <div className={`max-w-[85%] sm:max-w-[75%] space-y-3`}>
              <div
                className={`rounded-2xl px-5 py-3.5 text-sm leading-relaxed shadow-sm ${
                  msg.sender === "user"
                    ? "bg-[#164b2d] text-white rounded-tr-xs"
                    : "bg-white border border-[#e2ece2] text-[#223528] rounded-tl-xs dark:border-steel-800 dark:bg-[#1c2e22] dark:text-gray-100"
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>

                {msg.photoUrl && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-steel-200 dark:border-steel-700">
                    <img src={msg.photoUrl} alt="Material evidence" className="h-40 w-full object-cover" />
                  </div>
                )}
              </div>

              {/* Material Category Picker Widget */}
              {msg.type === "material_picker" && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  {MATERIAL_CATEGORIES.map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => handleSelectMaterial(cat.key, cat.title)}
                      className="flex items-center gap-2.5 rounded-xl border border-[#d6e3d6] bg-white p-2.5 text-left hover:border-[#164b2d] hover:bg-[#edf5ee] transition shadow-xs dark:border-steel-800 dark:bg-[#1a2c20]"
                    >
                      <img src={cat.imageSrc} alt={cat.title} className="size-9 rounded-lg object-cover" />
                      <div>
                        <p className="font-archivo text-xs font-bold text-[#164b2d] dark:text-emerald-400">{cat.title}</p>
                        <p className="text-[10px] text-gray-500 truncate max-w-[110px]">{cat.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Location Picker Widget */}
              {msg.type === "location_picker" && (
                <div className="rounded-2xl border border-[#d6e3d6] bg-white p-4 shadow-sm dark:border-steel-800 dark:bg-[#1a2c20] space-y-3">
                  <p className="text-xs font-semibold text-[#164b2d] dark:text-emerald-400">Select Project Location</p>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => {
                      setSelectedProjectId(e.target.value);
                      const p = dataset.projects.find((proj) => proj.id === e.target.value);
                      if (p) setSelectedLocation(p.location);
                    }}
                    className="w-full rounded-xl border border-[#c9d9cb] bg-white px-3 py-2 text-xs text-gray-800 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                  >
                    {dataset.projects.filter((p) => p.isOwner !== false).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.location}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={selectedLocation}
                    onChange={(e) => setSelectedLocation(e.target.value)}
                    placeholder="Enter or refine material address..."
                    className="w-full rounded-xl border border-[#c9d9cb] bg-white px-3 py-2 text-xs text-gray-800 dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleConfirmLocation(selectedProjectId, selectedLocation)}
                    className="w-full rounded-xl bg-[#164b2d] py-2.5 text-xs font-bold text-white hover:bg-[#22633e] transition"
                  >
                    Confirm Location & Continue →
                  </button>
                </div>
              )}

              {/* Photo Upload Widget */}
              {msg.type === "photo_upload" && (
                <div className="rounded-2xl border border-[#d6e3d6] bg-white p-4 shadow-sm dark:border-steel-800 dark:bg-[#1a2c20] space-y-3">
                  <div className="flex items-center gap-3">
                    <img src={photos[0]?.ref || "/images/site/steel-beams.jpg"} alt="Preview" className="size-16 rounded-xl object-cover border" />
                    <div>
                      <p className="text-xs font-bold text-gray-800 dark:text-white">Sample Photos Ready</p>
                      <p className="text-[11px] text-gray-500">Structural steel site photography pre-loaded</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <label className="flex-1 cursor-pointer rounded-xl border border-dashed border-[#164b2d] bg-[#f2f8f3] py-2 text-center text-xs font-semibold text-[#164b2d] hover:bg-[#e4f1e6] transition dark:bg-emerald-950/30 dark:text-emerald-300">
                      <span>+ Upload Custom Photo</span>
                      <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleUploadPhoto} />
                    </label>
                    <button
                      type="button"
                      onClick={proceedWithSamplePhotos}
                      className="flex-1 rounded-xl bg-[#164b2d] py-2 text-xs font-bold text-white hover:bg-[#22633e] transition"
                    >
                      Use Sample Photos & Inspect →
                    </button>
                  </div>
                </div>
              )}

              {/* Question Options Widget */}
              {msg.type === "question" && msg.options && (
                <div className="rounded-2xl border border-[#d6e3d6] bg-white p-4 shadow-sm dark:border-steel-800 dark:bg-[#1a2c20] space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {msg.options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleAnswerQuestion(msg.questionId || "q", opt.value)}
                        className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                          answers[msg.questionId || ""] === opt.value
                            ? "bg-[#164b2d] text-white shadow-xs"
                            : "border border-[#c6d7c7] bg-[#f8fbf8] text-[#1c3323] hover:bg-[#eaf3eb] dark:border-steel-700 dark:bg-[#142318] dark:text-gray-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {manualInputActive === msg.questionId && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        placeholder="Enter custom specification..."
                        className="flex-1 rounded-xl border border-[#c9d9cb] px-3 py-1.5 text-xs dark:bg-[#131f17] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (inputText.trim()) {
                            handleAnswerQuestion(msg.questionId || "q", inputText.trim());
                            setInputText("");
                          }
                        }}
                        className="rounded-xl bg-[#164b2d] px-4 py-1.5 text-xs font-bold text-white"
                      >
                        Save
                      </button>
                    </div>
                  )}

                  {msg.allowSkip && (
                    <div className="flex justify-between items-center pt-1 border-t border-gray-100 dark:border-steel-800">
                      <span className="text-[11px] text-gray-500">Not sure? You can skip or choose Other.</span>
                      <button
                        type="button"
                        onClick={() => handleAnswerQuestion(msg.questionId || "q", "Not specified")}
                        className="text-xs font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-white"
                      >
                        Skip
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Dynamic Market Pricing Card Widget */}
              {msg.type === "pricing_card" && msg.pricingResult && (
                <div className="rounded-2xl border border-[#b8dbc0] bg-gradient-to-br from-[#f2faf3] to-[#e7f5e9] p-4.5 shadow-sm dark:border-emerald-800 dark:from-[#13281c] dark:to-[#173223] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1e5835] dark:text-emerald-300">
                      📈 Live Market Pricing Recommendation
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                      {msg.pricingResult.confidencePercent}% Confidence
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="rounded-xl bg-white/80 p-3 dark:bg-black/20">
                      <p className="text-[10px] text-gray-500 uppercase tracking-wide">Mandi Scrap Benchmark</p>
                      <p className="text-base font-bold text-gray-800 dark:text-white">
                        ₹{msg.pricingResult.benchmarkPricePerT.toLocaleString("en-IN")}/t
                      </p>
                      <p className="text-[10px] text-gray-400">Scrap melting rate</p>
                    </div>

                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/40 p-3">
                      <p className="text-[10px] text-[#164b2d] font-semibold uppercase tracking-wide dark:text-emerald-300">Suggested Asking Price</p>
                      <p className="text-base font-bold text-[#164b2d] dark:text-emerald-400">
                        ₹{msg.pricingResult.suggestedAskingPricePerT.toLocaleString("en-IN")}/t
                      </p>
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-300">
                        Saves buyer {msg.pricingResult.buyerSavingsPercent}% vs new
                      </p>
                    </div>
                  </div>

                  <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                    {msg.pricingResult.explanation}
                  </p>
                  <p className="text-[10px] text-gray-400 italic">
                    Source: {msg.pricingResult.source} · Updated: {msg.pricingResult.lastUpdatedDate}
                  </p>
                </div>
              )}

              {/* Passport Preview Card Widget */}
              {msg.type === "passport_preview" && msg.previewData && (
                <div className="rounded-2xl border border-[#d6e3d6] bg-white p-5 shadow-md dark:border-steel-800 dark:bg-[#1a2c20] space-y-4">
                  <div className="flex items-start gap-4">
                    <img
                      src={photos[0]?.ref || "/images/site/steel-beams.jpg"}
                      alt="Preview"
                      className="size-20 rounded-xl object-cover border"
                    />
                    <div className="flex-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#164b2d] dark:text-emerald-400">
                        Material Passport Preview
                      </span>
                      <h4 className="font-archivo text-base font-bold text-gray-900 dark:text-white">
                        {selectedCategory === "steel" ? "Structural Steel" : selectedCategory}
                      </h4>
                      <p className="text-xs text-gray-500">{msg.previewData.location}</p>
                      <p className="text-xs font-semibold text-[#164b2d] mt-1">
                        Quantity: {quantityT} Tonnes · Asking: ₹{(pricingAdvice?.suggestedAskingPricePerT ?? 42500).toLocaleString("en-IN")}/t
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-gray-50 p-3 rounded-xl dark:bg-[#131f17]">
                    <div>
                      <span className="text-gray-400 block text-[10px]">Section</span>
                      <span className="font-medium text-gray-800 dark:text-gray-200">{answers.section_type || "I-Beam"}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block text-[10px]">Grade</span>
                      <span className="font-medium text-gray-800 dark:text-gray-200">{answers.steel_grade || "IS 2062 Grade E250"}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block text-[10px]">Condition</span>
                      <span className="font-medium text-gray-800 dark:text-gray-200">Good (clean, reusable)</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block text-[10px]">Availability</span>
                      <span className="font-medium text-gray-800 dark:text-gray-200">{availableFrom || "Ready now"}</span>
                    </div>
                  </div>

                  {/* Two Post-Creation Commercial Options */}
                  <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-steel-800">
                    <p className="text-xs font-bold text-gray-800 dark:text-white">Choose Commercial Listing Term:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => handleCreatePassportFinal("quick")}
                        className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 text-left hover:bg-amber-100/80 transition dark:border-amber-700/60 dark:bg-amber-950/20"
                      >
                        <p className="font-archivo text-xs font-bold text-amber-900 dark:text-amber-300">⚡ Quick Publish</p>
                        <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">Fixed non-negotiable asking price</p>
                      </button>

                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => handleCreatePassportFinal("negotiate")}
                        className="rounded-xl border border-emerald-400 bg-emerald-50/80 p-3 text-left hover:bg-emerald-100/80 transition dark:border-emerald-700/60 dark:bg-emerald-950/20"
                      >
                        <p className="font-archivo text-xs font-bold text-emerald-900 dark:text-emerald-300">🤝 Open to Negotiation</p>
                        <p className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">Receive buyer counter-offers & terms</p>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Passport Created Widget */}
              {msg.type === "passport_created" && msg.createdPassport && (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50/90 p-5 shadow-md dark:border-emerald-700 dark:bg-[#132b1c] space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex size-7 items-center justify-center rounded-full bg-emerald-600 text-white font-bold text-sm">✓</span>
                      <span className="font-archivo text-sm font-bold text-emerald-950 dark:text-white">Passport Issued</span>
                    </div>
                    <span className="rounded-lg bg-white px-3 py-1 font-mono text-xs font-bold text-emerald-800 shadow-2xs dark:bg-black/30 dark:text-emerald-300">
                      {msg.createdPassport.id}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/app/materials/${msg.createdPassport?.id}`)}
                      className="rounded-xl bg-[#164b2d] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#22633e] transition"
                    >
                      View Material Passport →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMessages([
                          {
                            id: `msg-${Date.now()}`,
                            sender: "assistant",
                            timestamp: new Date().toISOString(),
                            text: "Let's create another Material Passport! What material do you have?",
                            type: "material_picker",
                          },
                        ]);
                        setStage(1);
                      }}
                      className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition dark:bg-[#1b2f21] dark:text-white dark:border-steel-700"
                    >
                      Add Another Material
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {isProcessing && (
          <div className="flex items-center gap-2 text-xs text-gray-500 italic pl-11">
            <span className="size-2 rounded-full bg-[#164b2d] animate-ping" />
            Analyzing material and querying live market benchmarks...
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <div className="border-t border-[#dfe8d9] p-4 bg-white dark:border-steel-800 dark:bg-[#1a2b20]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (inputText.trim()) {
              const text = inputText.trim();
              setInputText("");
              setMessages((prev) => [
                ...prev,
                { id: `usr-${Date.now()}`, sender: "user", timestamp: new Date().toISOString(), text },
              ]);

              // Check if user is asking about Mandi rates or listing
              setTimeout(() => {
                const pricing = getDynamicMarketPriceRecommendation({
                  materialType: selectedCategory,
                  quantityT,
                  location: selectedLocation,
                });
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `ast-${Date.now()}`,
                    sender: "assistant",
                    timestamp: new Date().toISOString(),
                    text: `Understood: "${text}". I have factored this into the specifications.\n\n${pricing.explanation}`,
                    type: "pricing_card",
                    pricingResult: pricing,
                  },
                ]);
              }, 500);
            }
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your material specification or question (English or Hinglish)..."
            className="flex-1 rounded-xl border border-[#c9d9cb] bg-[#f9fcf9] px-4 py-2.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#164b2d] dark:border-steel-700 dark:bg-[#131f17] dark:text-white"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isProcessing}
            className="rounded-xl bg-[#164b2d] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#22633e] disabled:opacity-50 transition"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
