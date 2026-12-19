'use client';

import React, { useState } from 'react';
import { Calendar, Clock, MapPin, User, X } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { usePortal } from '@/components/PortalContext';
import { CommentsSection } from '@/components/CommentsSection';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { getNairobiToday } from '@/lib/daily-cycle';
import { formatEventDateRange, getEffectiveEventStatus } from '@/lib/event-status';
import type { EventItem } from '@/lib/types';

export default function EventsPage() {
  const { events, attendance, impactSummary } = usePortal();
  const [tab, setTab] = useState<'upcoming' | 'past' | 'cancelled'>('upcoming');
  const [selected, setSelected] = useState<EventItem | null>(null);

  const todayEat = getNairobiToday();
  const classified = events.map((ev) => ({
    ...ev,
    effectiveStatus: getEffectiveEventStatus(ev, todayEat),
  }));
  const upcomingCount = classified.filter((e) => e.effectiveStatus === 'upcoming').length;
  const pastCount = classified.filter((e) => e.effectiveStatus === 'past').length;
  const cancelledCount = classified.filter((e) => e.effectiveStatus === 'cancelled').length;
  const visibleEvents = classified.filter((e) => e.effectiveStatus === tab);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <Breadcrumbs items={[{ label: 'Events' }]} backHref="/" backLabel="Home" />
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b pb-6" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              Convocations & Crusades
            </div>
            <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
              Ministry Events
            </h1>
          </div>

          <div className="flex flex-wrap gap-2 p-1 rounded ctgm-surface-alt border w-fit text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab('upcoming')}
              className={`px-4 py-2 rounded cursor-pointer ${tab === 'upcoming' ? 'ctgm-btn-primary' : 'ctgm-muted'}`}
            >
              Upcoming Events ({upcomingCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('past')}
              className={`px-4 py-2 rounded cursor-pointer ${tab === 'past' ? 'ctgm-btn-primary' : 'ctgm-muted'}`}
            >
              Past Events ({pastCount})
            </button>
            {cancelledCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('cancelled')}
                className={`px-4 py-2 rounded cursor-pointer ${tab === 'cancelled' ? 'bg-red-700 text-white' : 'text-red-700'}`}
              >
                Cancelled ({cancelledCount})
              </button>
            )}
          </div>
        </div>

        {visibleEvents.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleEvents.map((ev) => (
              <article
                key={ev.id}
                className="ctgm-surface border rounded overflow-hidden flex flex-col justify-between hover:shadow-md transition"
              >
                <div>
                  {ev.poster_url ? (
                    <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                      <img
                        src={optimizeCloudinaryUrl(ev.poster_url, { width: 800 })}
                        alt={`${ev.title} Poster`}
                        style={{ objectPosition: ev.poster_position || 'center center' }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="h-36 ctgm-surface-alt border-b flex items-center justify-center text-xs ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                      No Event Poster Uploaded
                    </div>
                  )}

                  <div className="p-5 space-y-2.5">
                    {ev.effectiveStatus === 'cancelled' && (
                      <span className="inline-block px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold uppercase tracking-wider">
                        Cancelled
                      </span>
                    )}
                    {ev.theme && (
                      <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                        Theme: {ev.theme}
                      </div>
                    )}
                    <h2 className="font-serif-editorial text-2xl font-semibold">{ev.title}</h2>
                    {ev.description && <p className="text-xs ctgm-muted line-clamp-3">{ev.description}</p>}

                    <div className="space-y-1 text-xs ctgm-muted pt-1">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span className="font-mono-data">{formatEventDateRange(ev.event_date, ev.end_date)}</span>
                      </div>
                      {(ev.start_time || ev.end_time) && (
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{[ev.start_time, ev.end_time].filter(Boolean).join(' – ')}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{ev.venue}</span>
                      </div>
                      {ev.main_speaker && (
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 shrink-0" />
                          <span>Speaker: {ev.main_speaker}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={() => setSelected(ev)}
                    className="w-full py-2 rounded ctgm-btn-primary text-xs font-semibold cursor-pointer"
                  >
                    View Full Event Details
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
            No {tab} events recorded yet. Administrators can publish events and upload posters in the Leadership Studio.
          </div>
        )}
      </main>

      {/* Event Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="ctgm-surface border rounded-lg max-w-3xl w-full max-h-[88vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {selected.poster_url && (
              <div className="relative bg-black">
                <img
                  src={optimizeCloudinaryUrl(selected.poster_url, { width: 1400 })}
                  alt={selected.title}
                  style={{ objectPosition: selected.poster_position || 'center center' }}
                  className="w-full max-h-80 object-contain mx-auto"
                />
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono-data ctgm-muted">
                    {selected.event_date} · {selected.venue}
                  </div>
                  <h2 className="font-serif-editorial text-3xl font-semibold mt-0.5">{selected.title}</h2>
                  {selected.theme && (
                    <div className="text-xs font-semibold mt-1" style={{ color: 'var(--ctgm-secondary)' }}>
                      Theme: {selected.theme}
                    </div>
                  )}
                </div>
                {!selected.poster_url && (
                  <button type="button" onClick={() => setSelected(null)} className="p-1.5 rounded border cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {selected.description && <p className="text-sm leading-relaxed">{selected.description}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs ctgm-surface-alt border rounded p-4">
                <div><strong>Main Speaker:</strong> {selected.main_speaker || 'To be announced'}</div>
                <div>
                  <strong>Time:</strong> {[selected.start_time, selected.end_time].filter(Boolean).join(' – ') || 'TBA'}
                </div>
                <div className="sm:col-span-2">
                  <strong>Participating Ministers:</strong>{' '}
                  {selected.participating_ministers?.length ? selected.participating_ministers.join(', ') : 'TBA'}
                </div>
                <div>
                  <strong>Recorded Attendance:</strong>{' '}
                  {attendance.filter((a) => a.event_id === selected.id && a.status === 'Present').length}
                </div>
                <div>
                  <strong>Souls / Baptisms Recorded:</strong>{' '}
                  {impactSummary.records
                    .filter((r) => r.event_id === selected.id)
                    .reduce((s, r) => s + Number(r.count || 0), 0)}
                </div>
              </div>

              {selected.additional_photos?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider ctgm-muted">Event Photographs</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {selected.additional_photos.map((url, idx) => (
                      <img key={idx} src={optimizeCloudinaryUrl(url, { width: 640 })} alt={`Event photo ${idx + 1}`} className="w-full h-28 object-cover rounded border" />
                    ))}
                  </div>
                </div>
              )}

              {selected.video_links?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider ctgm-muted">Event Video Links</h3>
                  <div className="flex flex-wrap gap-2">
                    {selected.video_links.map((v, i) => (
                      <a
                        key={i}
                        href={v.url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded border ctgm-surface text-xs font-medium hover:underline"
                      >
                        {v.title} ({v.platform})
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <CommentsSection targetType="event" targetId={selected.id} />
            </div>
          </div>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}
