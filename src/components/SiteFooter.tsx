'use client';

import React from 'react';
import Link from 'next/link';
import { MinistryLogo } from './MinistryLogo';
import { usePortal } from './PortalContext';

export function SiteFooter() {
  const { organization } = usePortal();

  return (
    <footer
      className="text-slate-300 border-t border-white/10 mt-16 no-print"
      style={{ backgroundColor: 'var(--ctgm-footer)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-center gap-3">
            <MinistryLogo logoUrl={organization.logo_url} name={organization.name} widthPx={40} />
            <div>
              <div className="font-serif-editorial text-lg font-semibold text-white uppercase tracking-wide">
                {organization.name}
              </div>
              <div className="text-xs text-slate-400">{organization.physical_location}</div>
            </div>
          </div>
          <p className="text-xs text-slate-400 max-w-md leading-relaxed">{organization.motto}</p>
        </div>

        <div className="space-y-2">
          <div className="text-xs uppercase tracking-widest font-semibold text-white">Navigation</div>
          <ul className="space-y-1.5 text-xs text-slate-400">
            <li><Link href="/scriptures" className="hover:text-white">Daily Scriptures</Link></li>
            <li><Link href="/events" className="hover:text-white">Events & Meetings</Link></li>
            <li><Link href="/sermons" className="hover:text-white">Sermons &amp; Updates</Link></li>
            <li><Link href="/media" className="hover:text-white">Photos &amp; Video Media</Link></li>
            <li><Link href="/ministry" className="hover:text-white">Leadership &amp; Ministry</Link></li>
            <li><Link href="/giving" className="hover:text-white">Stewardship & Giving</Link></li>
            <li><Link href="/studio" className="hover:text-white text-[#C6A464]">Private Leadership Portal</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <div className="text-xs uppercase tracking-widest font-semibold text-white">
            Contact for Further Information
          </div>
          <div className="space-y-1 text-xs text-slate-400">
            <p className="font-mono-data text-slate-200">{organization.official_contact_phone}</p>
            <p>{organization.official_email}</p>
          </div>
          <div className="pt-2 flex flex-wrap gap-3 text-xs">
            {organization.social_links.youtube && (
              <a href={organization.social_links.youtube} target="_blank" rel="noreferrer" className="hover:text-white underline">
                YouTube
              </a>
            )}
            {organization.social_links.facebook && (
              <a href={organization.social_links.facebook} target="_blank" rel="noreferrer" className="hover:text-white underline">
                Facebook
              </a>
            )}
            {organization.social_links.whatsapp_channel && (
              <a href={organization.social_links.whatsapp_channel} target="_blank" rel="noreferrer" className="hover:text-white underline">
                WhatsApp Channel
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-4 px-4 sm:px-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} {organization.name}. All rights reserved.
      </div>
    </footer>
  );
}
