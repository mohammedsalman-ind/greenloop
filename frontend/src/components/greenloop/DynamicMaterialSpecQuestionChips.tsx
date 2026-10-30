import React, { useEffect, useMemo, useState } from "react";
import {
  generateSpecQuestions,
  formatSelectedSpecsBadges,
  type SelectedSpecs,
  type SpecQuestionsResponse,
} from "@/utils/specQuestionGenerator";

export interface DynamicMaterialSpecQuestionChipsProps {
  materialInput: string;
  selectedSpecs?: SelectedSpecs;
  onSelectionChange?: (
    specs: SelectedSpecs,
    badges: { label: string; value: string; badgeText: string }[]
  ) => void;
  className?: string;
  showCategoryBadge?: boolean;
}

export const DynamicMaterialSpecQuestionChips: React.FC<
  DynamicMaterialSpecQuestionChipsProps
> = ({
  materialInput,
  selectedSpecs: externalSelectedSpecs,
  onSelectionChange,
  className = "",
  showCategoryBadge = true,
}) => {
  // Generate questions dynamically on-the-fly based on the material name
  const specData: SpecQuestionsResponse = useMemo(() => {
    return generateSpecQuestions(materialInput);
  }, [materialInput]);

  // Local state for selected options
  const [internalSelections, setInternalSelections] = useState<SelectedSpecs>(
    () => {
      if (externalSelectedSpecs && Object.keys(externalSelectedSpecs).length > 0) {
        return externalSelectedSpecs;
      }
      // Initialize with default suggestions for rapid 1-tap UX
      const initial: SelectedSpecs = {};
      specData.questions.forEach((q) => {
        if (q.defaultOption) {
          initial[q.id] = q.defaultOption;
        } else if (q.options.length > 0) {
          initial[q.id] = q.options[0];
        }
      });
      return initial;
    }
  );

  // Sync when materialInput changes significantly and questions change
  useEffect(() => {
    const updated: SelectedSpecs = {};
    specData.questions.forEach((q) => {
      // Retain previous answer if option still exists in new question set
      if (
        internalSelections[q.id] &&
        q.options.includes(internalSelections[q.id])
      ) {
        updated[q.id] = internalSelections[q.id];
      } else if (q.defaultOption) {
        updated[q.id] = q.defaultOption;
      } else if (q.options.length > 0) {
        updated[q.id] = q.options[0];
      }
    });
    setInternalSelections(updated);
    if (onSelectionChange) {
      const badges = formatSelectedSpecsBadges(specData.questions, updated);
      onSelectionChange(updated, badges);
    }
  }, [specData]);

  const handleSelectOption = (questionId: string, optionValue: string) => {
    const updated: SelectedSpecs = {
      ...internalSelections,
      [questionId]: optionValue,
    };
    setInternalSelections(updated);
    if (onSelectionChange) {
      const badges = formatSelectedSpecsBadges(specData.questions, updated);
      onSelectionChange(updated, badges);
    }
  };

  const activeBadges = useMemo(() => {
    return formatSelectedSpecsBadges(specData.questions, internalSelections);
  }, [specData.questions, internalSelections]);

  if (!materialInput || materialInput.trim().length === 0) {
    return null;
  }

  return (
    <div
      className={`rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm transition-all dark:border-emerald-900/60 dark:bg-emerald-950/20 ${className}`}
    >
      {/* Header with AI indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3 dark:border-emerald-900/40">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white shadow-xs">
            ✨
          </span>
          <div>
            <h4 className="text-xs font-bold text-emerald-950 dark:text-emerald-100 sm:text-sm">
              Gemini AI Dynamic Spec Clarifier (Zero Hardcoding)
            </h4>
            <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
              1,000+ materials supported. Tap the 2 critical parameters commercial buyers require:
            </p>
          </div>
        </div>

        {showCategoryBadge && (
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
            📁 {specData.category}
          </span>
        )}
      </div>

      {/* Dynamic 2-Question Chip Selection Area */}
      <div className="mt-3 space-y-3.5">
        {specData.questions.map((question, qIdx) => {
          const selectedValue = internalSelections[question.id];

          return (
            <div key={question.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-800 dark:text-slate-200">
                  <span className="mr-1.5 inline-block text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    Q{qIdx + 1}:
                  </span>
                  {question.label}
                </label>
                {question.explanation && (
                  <span className="hidden text-[10px] italic text-slate-500 sm:inline dark:text-slate-400">
                    {question.explanation}
                  </span>
                )}
              </div>

              {/* Clickable Option Chips */}
              <div className="flex flex-wrap gap-1.5">
                {question.options.map((option) => {
                  const isSelected = selectedValue === option;

                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleSelectOption(question.id, option)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                        isSelected
                          ? "border border-emerald-600 bg-emerald-600 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-600"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40"
                      }`}
                    >
                      {isSelected ? (
                        <span className="text-[10px] font-bold">✓</span>
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                      )}
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Badge Preview */}
      {activeBadges.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-emerald-100/70 pt-2.5 text-xs dark:border-emerald-900/30">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Generated Buyer Badges:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {activeBadges.map((badge, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-900 shadow-2xs dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200"
              >
                <span>🏷️</span>
                <span>{badge.badgeText}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

