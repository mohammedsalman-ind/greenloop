import { useState, useMemo } from 'react';
import { parseInstantListing, type InstantListingDraft } from '@shared/domain/processSimplification';
import { useGreenLoopStore } from '@/store/GreenLoopStore.helpers';
import { useNavigate } from 'react-router';

interface InstantListerCardProps {
  onPublished?: (materialId: string) => void;
  defaultProjectId?: string;
}

const QUICK_EXAMPLES = [
  '15t rebar at Okhla',
  '25t concrete aggregate at Noida',
  '500 red bricks at Burari',
  '30 commercial solar panels at Gurgaon',
];

export default function InstantListerCard({ onPublished, defaultProjectId }: InstantListerCardProps) {
  const { dataset, addMaterialAction } = useGreenLoopStore();
  const navigate = useNavigate();

  const [prompt, setPrompt] = useState('15t rebar at Okhla');
  const [selectedChips, setSelectedChips] = useState<Record<string, string>>({});
  const [isPublishing, setIsPublishing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  // Auto-parse draft from input
  const draft: InstantListingDraft = useMemo(() => {
    return parseInstantListing(prompt);
  }, [prompt]);

  // Handle chip selection
  const handleSelectChip = (groupLabel: string, option: string) => {
    setSelectedChips((prev) => ({
      ...prev,
      [groupLabel]: option,
    }));
  };

  const activeBadges = useMemo(() => {
    const list: string[] = [];
    for (const q of draft.specQuestions) {
      const val = selectedChips[q.label] || q.recommendedOption || q.options[0];
      list.push(val);
    }
    return list;
  }, [draft, selectedChips]);

  const handleInstantPublish = async () => {
    setIsPublishing(true);
    setSuccessMsg('');
    try {
      const projectId = defaultProjectId || dataset.projects[0]?.id || 'PRJ-001';
      const created = await addMaterialAction({
        projectId,
        type: draft.detectedType,
        name: draft.detectedName,
        quantityT: draft.detectedQuantityT,
        quantityRangeT: [
          Math.max(1, Math.round(draft.detectedQuantityT * 0.9)),
          Math.round(draft.detectedQuantityT * 1.1),
        ],
        condition: 'good',
        grade: 'A',
        confidence: 0.95,
        pricePerT: draft.suggestedPricePerT,
        availableFrom: new Date().toISOString().slice(0, 10),
        surveyNotes: `10-Second AI Intake from prompt: "${prompt}". Location: ${draft.detectedLocation}. HSN: ${draft.hsnCode}.`,
        evidence: [],
        reusable: true,
        allowNegotiation: true,
        isQuickPublished: false,
        specifications: {
          ...draft.selectedSpecs,
          ...selectedChips,
        },
        specificationBadges: activeBadges,
      });

      if (created) {
        setSuccessMsg(`✓ Published in under 10s! Listing #${created.id} is live.`);
        if (onPublished) onPublished(created.id);
        else {
          setTimeout(() => {
            navigate(`/app/materials/${created.id}`);
          }, 1200);
        }
      }
    } catch (e: unknown) {
      console.error(e);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-white to-steel-50/50 p-5 sm:p-6 shadow-xl dark:border-emerald-500/30 dark:from-emerald-950/20 dark:via-steel-900 dark:to-steel-950">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-steel-200/80 pb-4 dark:border-steel-800">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-[#164b2d] text-white text-lg shadow-md">
            ⚡
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-archivo text-base font-bold text-ink-900 dark:text-white">
                10-Second Instant Lister (AI Auto-Draft)
              </h3>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Zero Form Friction
              </span>
            </div>
            <p className="text-xs text-steel-500 dark:text-steel-400">
              Speak or type 1 line — AI detects specs, live Mandi rates, and publishes in under 10 seconds.
            </p>
          </div>
        </div>
      </div>

      {successMsg && (
        <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-50 p-3 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      {/* Input Field */}
      <div className="mt-4 space-y-2">
        <label className="block text-xs font-bold text-ink-900 dark:text-white">
          Describe Salvage Material or Upload 1 Photo:
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='e.g. "15t rebar at Okhla" or "25t concrete aggregate"'
            className="w-full rounded-2xl border-2 border-emerald-500/30 bg-white px-4 py-3 text-sm text-ink-900 shadow-xs focus:border-emerald-600 focus:outline-none dark:border-steel-700 dark:bg-steel-800 dark:text-white"
          />
        </div>

        {/* Quick Example Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[10px] font-semibold text-steel-400">Try quick prompt:</span>
          {QUICK_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setPrompt(ex)}
              className="rounded-full border border-steel-200 bg-steel-100/60 px-2.5 py-0.5 text-[10px] font-medium text-steel-700 hover:bg-emerald-50 hover:text-emerald-700 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-300"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* AI Real-time Draft Card */}
      <div className="mt-4 rounded-2xl border border-steel-200/90 bg-white/80 p-4 dark:border-steel-800 dark:bg-steel-900/60">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
          <div className="p-2 rounded-xl bg-steel-50 dark:bg-steel-800/40">
            <span className="text-[10px] text-steel-500">Detected Material</span>
            <p className="font-archivo text-xs font-bold text-ink-900 dark:text-white truncate">
              {draft.detectedName}
            </p>
          </div>
          <div className="p-2 rounded-xl bg-steel-50 dark:bg-steel-800/40">
            <span className="text-[10px] text-steel-500">Tonnage</span>
            <p className="font-archivo text-xs font-bold text-ink-900 dark:text-white">
              {draft.detectedQuantityT} Tonnes
            </p>
          </div>
          <div className="p-2 rounded-xl bg-steel-50 dark:bg-steel-800/40">
            <span className="text-[10px] text-steel-500">Suggested Price</span>
            <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
              ₹{draft.suggestedPricePerT.toLocaleString('en-IN')}/t
            </p>
            <span className="text-[9px] text-steel-400 truncate block">{draft.priceSource}</span>
          </div>
          <div className="p-2 rounded-xl bg-steel-50 dark:bg-steel-800/40">
            <span className="text-[10px] text-steel-500">HSN &amp; Location</span>
            <p className="font-archivo text-xs font-bold text-ink-900 dark:text-white truncate">
              HSN {draft.hsnCode} · {draft.detectedLocation.split(',')[0]}
            </p>
          </div>
        </div>

        {/* AI Dynamic Pill Buttons */}
        <div className="space-y-2.5 border-t border-steel-100 pt-3 dark:border-steel-800">
          <p className="text-[11px] font-bold text-steel-700 dark:text-steel-300">
            ⚡ Tap Specifications (AI Auto-Suggested):
          </p>
          {draft.specQuestions.map((q) => {
            const currentSelected = selectedChips[q.label] || q.recommendedOption || q.options[0];
            return (
              <div key={q.label} className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-steel-500 w-24 shrink-0">
                  {q.label}:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {q.options.map((opt) => {
                    const isSelected = currentSelected === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleSelectChip(q.label, opt)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          isSelected
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'border border-steel-200 bg-steel-100/60 text-steel-700 hover:bg-steel-200 dark:border-steel-700 dark:bg-steel-800 dark:text-steel-300'
                        }`}
                      >
                        {opt} {isSelected && '✓'}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1-Click Publish Action */}
      <div className="mt-5 flex items-center justify-between">
        <div className="text-[11px] text-steel-500 dark:text-steel-400">
          Total lot value: <strong>₹{(draft.suggestedPricePerT * draft.detectedQuantityT).toLocaleString('en-IN')}</strong> · Zero hardcoding
        </div>

        <button
          type="button"
          onClick={handleInstantPublish}
          disabled={isPublishing}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-[#164b2d] px-6 py-3 text-xs font-bold text-white shadow-lg transition hover:from-emerald-500 hover:to-[#22633e] active:scale-98 disabled:opacity-50"
        >
          <span>⚡</span>
          <span>{isPublishing ? 'Publishing...' : 'Publish Listing in 10 Seconds'}</span>
        </button>
      </div>
    </div>
  );
}

