'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronRight } from 'lucide-react';

export interface BreadcrumbCrumb {
  label: string;
  href?: string;
}

export function Breadcrumbs({
  items,
  backHref,
  backLabel = 'Back',
}: {
  items: BreadcrumbCrumb[];
  backHref?: string;
  backLabel?: string;
}) {
  const router = useRouter();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-4 no-print">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 ctgm-muted min-w-0">
        {items.map((crumb, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <React.Fragment key={`${crumb.label}-${idx}`}>
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />}
              {crumb.href && !isLast ? (
                <Link href={crumb.href} className="hover:underline font-medium truncate">
                  {crumb.label}
                </Link>
              ) : (
                <span className={isLast ? 'font-semibold truncate' : 'truncate'} style={isLast ? { color: 'var(--ctgm-text)' } : undefined}>
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          );
        })}
      </nav>

      {backHref ? (
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border ctgm-surface font-semibold hover:opacity-85 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {backLabel}
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border ctgm-surface font-semibold hover:opacity-85 cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {backLabel}
        </button>
      )}
    </div>
  );
}
