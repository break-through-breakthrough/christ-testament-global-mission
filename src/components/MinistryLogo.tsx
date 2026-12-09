'use client';

import React from 'react';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';

export function MinistryLogo({
  logoUrl,
  name,
  widthPx = 44,
}: {
  logoUrl?: string | null;
  name: string;
  widthPx?: number;
}) {
  if (logoUrl) {
    return (
      <img
        src={optimizeCloudinaryUrl(logoUrl, { width: Math.max(120, widthPx * 3) })}
        alt={`${name} Official Logo`}
        style={{ width: widthPx, height: widthPx }}
        className="object-contain rounded bg-white/95 p-0.5 shrink-0 border border-black/10"
      />
    );
  }

  // Official Christ Testament Network Emblem Crest (Globe, Cross, Dove, Open Gold Bible - Hebrews 4:15-16)
  return (
    <div
      style={{ width: widthPx, height: widthPx }}
      className="rounded-full flex items-center justify-center shrink-0 border border-[#C6A464]/60 bg-[#161E2E] shadow-xs"
      aria-label={`${name} Official Crest`}
    >
      <svg viewBox="0 0 64 64" fill="none" className="w-[82%] h-[82%]">
        <circle cx="32" cy="32" r="24" stroke="#C6A464" strokeWidth="1.8" />
        <ellipse cx="32" cy="32" rx="11" ry="23" stroke="#8B6F3E" strokeWidth="1" strokeOpacity="0.55" />
        <path d="M9 32H55" stroke="#8B6F3E" strokeWidth="1" strokeOpacity="0.55" />
        {/* Cross */}
        <path d="M32 10V38M22 20H42" stroke="#E2E8F0" strokeWidth="2.8" strokeLinecap="round" />
        {/* Dove wing silhouette */}
        <path
          d="M32 29C36 25 42 23 45 20C43 26 40 31 33 33C29 31 27 28 24 27C27 27 30 28 32 29Z"
          fill="#FFFFFF"
          fillOpacity="0.9"
        />
        {/* Open Gold Bible (Hebrews 4:15-16) */}
        <path
          d="M15 44C21 41 27 41 32 45C37 41 43 41 49 44V34C43 31 37 31 32 35C27 31 21 31 15 34V44Z"
          fill="#C6A464"
          fillOpacity="0.28"
          stroke="#FDE68A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
