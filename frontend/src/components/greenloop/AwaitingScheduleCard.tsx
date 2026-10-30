import Button from "@/components/ui/button/Button";
import StatusBadge from "@/components/greenloop/StatusBadge";
import { materialMediaFor } from "@/config/appMedia";
import { MaterialCoverImage } from "@/components/greenloop/MaterialCoverImage";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import { formatDate, formatINRPerT, materialTypeLabel } from "@/utils";
import { availableT } from "@shared/domain/capacity";
import type { MaterialOffer } from "@shared/domain/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

export default function AwaitingScheduleCard({ offer, receiverWorkspace }: { offer: MaterialOffer; receiverWorkspace: boolean }) {
  const { t } = useTranslation();
  const { dataset, scheduleAcceptedOfferAction } = useGreenLoopStore();
  const [slotId, setSlotId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const demand = dataset.demands.find(item => item.id === offer.demandId);
  const material = dataset.materials.find(item => item.id === offer.passportId);
  const type = material?.type ?? demand?.materialType ?? "unknown";
  const media = materialMediaFor(type);
  const price = offer.agreedPricePerT ?? offer.counters?.at(-1)?.pricePerT ?? offer.pricePerT;

  const slots = dataset.slots
    .filter(slot => demand && slot.receiverId === demand.receiverId && slot.materialType === type)
    .sort((a, b) => a.date.localeCompare(b.date));

  const schedule = async () => {
    if (!slotId || saving) return;
    setSaving(true);
    setError(false);
    try {
      const ok = await scheduleAcceptedOfferAction(offer.id, slotId);
      if (!ok) setError(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="flex flex-col sm:flex-row gap-4.5 rounded-2xl border border-[#d8e3d9] bg-white p-5 shadow-[0_4px_18px_rgba(20,40,25,0.06)] transition-all hover:shadow-[0_8px_24px_rgba(20,40,25,0.1)] dark:border-steel-800 dark:bg-[#16271e]">
      <div className="h-36 w-full sm:w-40 shrink-0 overflow-hidden rounded-xl border border-gray-100 shadow-2xs dark:border-steel-800">
        <MaterialCoverImage
          material={material ?? { id: offer.passportId, type }}
          alt={media.alt}
          className="size-full object-cover"
        />
      </div>

      <div className="min-w-0 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-archivo text-base sm:text-lg font-bold text-gray-900 dark:text-white">
              {materialTypeLabel(type)} · {offer.offeredQuantityT} t
            </h3>
            <StatusBadge status="accepted" />
          </div>

          <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {t("acceptedOrders.awaitingSchedule")}
          </p>
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
            {receiverWorkspace
              ? "Offer accepted. Choose any delivery date to confirm and generate the delivery booking order."
              : t("acceptedOrders.providerHint")}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <span className="rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-gray-700 dark:bg-steel-800 dark:text-gray-300">
              {offer.id}
            </span>
            <span>·</span>
            <span className="font-mono text-[11px] text-gray-600 dark:text-gray-400">{offer.passportId}</span>
            {price !== undefined && (
              <>
                <span>·</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">{formatINRPerT(price)}</span>
              </>
            )}
          </div>
        </div>

        {receiverWorkspace ? (
          <div className="mt-4 pt-3.5 border-t border-gray-100 dark:border-steel-800/80">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[180px] flex-1 text-xs font-bold text-gray-700 dark:text-gray-200" htmlFor={`date-input-${offer.id}`}>
                <span className="mb-1 block">Proposed Delivery Date</span>
                <input
                  id={`date-input-${offer.id}`}
                  type="date"
                  value={slotId}
                  disabled={saving}
                  onChange={(event) => setSlotId(event.target.value)}
                  className="mt-1 block h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-2xs outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-steel-700 dark:bg-[#122319] dark:text-white"
                />
              </label>

              {slots.length > 0 && (
                <label className="min-w-[160px] flex-1 text-xs font-bold text-gray-700 dark:text-gray-200" htmlFor={`slot-select-${offer.id}`}>
                  <span className="mb-1 block">Or existing slot</span>
                  <select
                    id={`slot-select-${offer.id}`}
                    value={slotId}
                    disabled={saving}
                    onChange={(event) => setSlotId(event.target.value)}
                    className="mt-1 block h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-2xs outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-steel-700 dark:bg-[#122319] dark:text-white"
                  >
                    <option value="">Choose slot date</option>
                    {slots.map((slot) => (
                      <option key={slot.id} value={slot.date}>
                        {formatDate(slot.date)} ({availableT(slot, dataset.bookings)} t avail)
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <Button
                size="sm"
                disabled={!slotId || saving}
                onClick={() => void schedule()}
                className="h-10 px-4 bg-[#144229] hover:bg-[#1b5334] text-white font-semibold rounded-xl shadow-xs transition shrink-0"
              >
                {t(saving ? "recordCrud.saving" : "Confirm Delivery Date")}
              </Button>

              <Link
                to={`/app/negotiations/${encodeURIComponent(offer.id)}`}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-gray-200 bg-gray-50/80 px-3.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-100 hover:text-gray-900 dark:border-steel-700 dark:bg-[#1a2d22] dark:text-gray-300 dark:hover:bg-[#233b2c] shrink-0"
              >
                Discuss Delivery
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-4 pt-3.5 border-t border-gray-100 dark:border-steel-800/80 flex items-center gap-3">
            <Link
              to={`/app/negotiations/${encodeURIComponent(offer.id)}`}
              className="inline-flex h-9 items-center rounded-xl border border-gray-200 bg-gray-50 px-3.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-steel-700 dark:bg-[#1a2d22] dark:text-gray-300"
            >
              Discuss Delivery
            </Link>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-xs font-semibold text-error-600 dark:text-error-400">
            {t("acceptedOrders.failed")}
          </p>
        )}
      </div>
    </article>
  );
}
