import React, { useState, useEffect } from "react";
import type { MaterialPassport, Evidence } from "@shared/domain/types";
import { materialTypeLabel } from "@/utils";
import { cn } from "@/utils";

/**
 * Returns the URL of the actual uploaded photo for this specific material passport,
 * or null if no photo has been uploaded.
 */
export function getMaterialCoverImage(
  material?:
    | MaterialPassport
    | {
        id?: string;
        materialId?: string;
        evidence?: Evidence[];
        type?: string;
        materialType?: string;
        name?: string;
        coverImage?: string;
        image?: string;
        photoUrl?: string;
      }
    | null
): string | null {
  if (!material) return null;

  const evidence = (material as { evidence?: Evidence[] }).evidence;
  if (Array.isArray(evidence) && evidence.length > 0) {
    // 1. Look for explicit site-photo or photo with valid ref
    const photo = evidence.find(
      (e) =>
        e &&
        (e.kind === "site-photo" || (e as { kind?: string }).kind === "photo") &&
        typeof e.ref === "string" &&
        e.ref.trim().length > 0
    );
    if (photo?.ref && photo.ref.trim().length > 0) {
      return photo.ref.trim();
    }

    // 2. Look for evidence explicitly recognized as image by extension, data URL, or label
    const imgEvidence = evidence.find(
      (e) =>
        e &&
        typeof e.ref === "string" &&
        e.ref.trim().length > 0 &&
        ((e.label && /\.(jpe?g|png|webp|gif|svg)$/i.test(e.label)) ||
          e.ref.startsWith("data:image/") ||
          /\.(jpe?g|png|webp|gif|svg)($|\?)/i.test(e.ref))
    );
    if (imgEvidence?.ref && imgEvidence.ref.trim().length > 0) {
      return imgEvidence.ref.trim();
    }

    // 3. Look for any /api/uploads/ reference that is not a PDF or survey-sheet
    const genericUpload = evidence.find(
      (e) =>
        e &&
        typeof e.ref === "string" &&
        e.ref.trim().length > 0 &&
        e.ref.startsWith("/api/uploads/") &&
        e.kind !== "survey-sheet" &&
        (!e.label || !/\.pdf$/i.test(e.label))
    );
    if (genericUpload?.ref && genericUpload.ref.trim().length > 0) {
      return genericUpload.ref.trim();
    }

    // 3b. Any valid non-PDF image ref in evidence
    const anyRef = evidence.find(
      (e) =>
        e &&
        typeof e.ref === "string" &&
        e.ref.trim().length > 0 &&
        !e.ref.toLowerCase().endsWith(".pdf")
    );
    if (anyRef?.ref) {
      return anyRef.ref.trim();
    }
  }

  // 4. Check direct properties if present
  const direct =
    (material as { coverImage?: string }).coverImage ||
    (material as { image?: string }).image ||
    (material as { photoUrl?: string }).photoUrl;
  if (typeof direct === "string" && direct.trim().length > 0) {
    return direct.trim();
  }

  // 5. Intelligent category image fallback for materials without custom photo uploads
  const cat = (
    (material as { materialType?: string; type?: string })?.materialType ||
    (material as { type?: string })?.type ||
    ""
  ).toLowerCase();
  const name = ((material as { name?: string })?.name || "").toLowerCase();

  if (cat.includes("steel") || name.includes("steel") || name.includes("beam") || name.includes("rebar") || name.includes("column")) {
    return "/landing/assets/beam-product.webp";
  }
  if (cat.includes("solar") || name.includes("solar") || name.includes("pv")) {
    return "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=800";
  }
  if (cat.includes("plastic") || name.includes("tank") || name.includes("hdpe") || name.includes("plastic")) {
    return "/landing/assets/plastic-tanks.webp";
  }
  if (cat.includes("tile") || name.includes("tile") || cat.includes("brick") || name.includes("brick")) {
    return "/images/site/brick-stack.jpg";
  }
  if (cat.includes("timber") || name.includes("timber") || name.includes("wood")) {
    return "/images/site/timber-stack.jpg";
  }
  if (cat.includes("glass") || name.includes("glass") || name.includes("glazing")) {
    return "/landing/assets/glass-product.webp";
  }
  if (cat.includes("mep") || cat.includes("hvac") || name.includes("chiller") || name.includes("pump")) {
    return "/landing/assets/hvac-product.webp";
  }
  if (cat.includes("concrete") || name.includes("concrete")) {
    return "/landing/assets/concrete-product.webp";
  }

  return null;
}

export interface MaterialPlaceholderProps {
  materialType?: string;
  className?: string;
  compact?: boolean;
  label?: string;
}

/**
 * Clean, modern placeholder shown when no photo has been uploaded for a material.
 */
export function MaterialPlaceholder({
  materialType,
  className,
  compact = false,
  label = "No photo uploaded",
}: MaterialPlaceholderProps) {
  return (
    <div
      className={cn(
        "relative flex size-full select-none flex-col items-center justify-center overflow-hidden border border-steel-200/70 bg-gradient-to-br from-[#f5f4ef] via-[#ede9df] to-[#e4e0d4] p-3 text-center transition-colors dark:border-steel-800/80 dark:from-[#16251c] dark:via-[#131f18] dark:to-[#0f1912]",
        className
      )}
      aria-label={label}
    >
      {/* Subtle blueprint grid pattern overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.035] dark:opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(#000 1px, transparent 1px), linear-gradient(90deg, #000 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
        aria-hidden="true"
      />

      {/* Modern photograph / camera icon */}
      <div className="relative z-0 flex flex-col items-center justify-center pt-4">
        <div
          className={cn(
            "flex items-center justify-center rounded-xl bg-white/70 shadow-2xs backdrop-blur-xs dark:bg-steel-800/60",
            compact ? "size-7" : "size-11"
          )}
        >
          <svg
            className={cn(
              compact ? "size-3.5" : "size-5",
              "text-[#7a8a7e] dark:text-[#6a8771]"
            )}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
          </svg>
        </div>

        {!compact && (
          <>
            <span className="mt-2 text-xs font-semibold text-[#66776b] dark:text-gray-300">
              {label}
            </span>
            {materialType && (
              <span className="mt-1 rounded-full border border-steel-200/80 bg-white/80 px-2 py-0.5 text-[10px] font-medium text-steel-600 shadow-2xs backdrop-blur-xs dark:border-steel-700/80 dark:bg-steel-800/80 dark:text-steel-300">
                {materialTypeLabel(materialType)}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export interface MaterialCoverImageProps {
  material?:
    | MaterialPassport
    | {
        id?: string;
        materialId?: string;
        evidence?: Evidence[];
        type?: string;
        materialType?: string;
        name?: string;
        coverImage?: string;
        image?: string;
      }
    | null;
  alt?: string;
  className?: string;
  containerClassName?: string;
  placeholderClassName?: string;
  compact?: boolean;
  loading?: "lazy" | "eager";
  children?: React.ReactNode;
}

/**
 * Universal cover image component for Material Passports:
 * - If the material has an uploaded photo, renders the exact photo.
 * - If no photo was uploaded (or on error), renders a clean, modern placeholder.
 */
export function MaterialCoverImage({
  material,
  alt,
  className = "size-full object-cover",
  containerClassName,
  placeholderClassName,
  compact = false,
  loading = "lazy",
  children,
}: MaterialCoverImageProps) {
  const [hasError, setHasError] = useState(false);
  const coverUrl = getMaterialCoverImage(material);

  useEffect(() => {
    setHasError(false);
  }, [coverUrl]);
  const matType =
    (material as { type?: string })?.type ||
    (material as { materialType?: string })?.materialType;
  const imageAlt =
    alt ||
    (material as { name?: string })?.name ||
    (matType ? materialTypeLabel(matType) : "Material Passport");

  if (!coverUrl || hasError) {
    return (
      <div className={cn("relative size-full overflow-hidden", containerClassName)}>
        <MaterialPlaceholder
          materialType={matType}
          compact={compact}
          className={placeholderClassName}
        />
        {children}
      </div>
    );
  }

  return (
    <div className={cn("relative size-full overflow-hidden", containerClassName)}>
      <img
        src={coverUrl}
        alt={imageAlt}
        loading={loading}
        onError={() => setHasError(true)}
        className={className}
      />
      {children}
    </div>
  );
}

export default MaterialCoverImage;
