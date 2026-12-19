'use client';

import React, { useState } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { usePortal } from '@/components/PortalContext';
import { MinistryLogo } from '@/components/MinistryLogo';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export default function AboutPage() {
  const { organization, prayerRequests } = usePortal();

  const [contactForm, setContactForm] = useState({ sender_name: '', sender_email: '', subject: '', message: '' });
  const [contactMsg, setContactMsg] = useState('');

  const [prayerForm, setPrayerForm] = useState({
    submitter_name: '',
    category: 'Healing & Restoration',
    request_text: '',
    is_public_approved: false,
  });
  const [prayerMsg, setPrayerMsg] = useState('');

  const handleContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactMsg('');
    const res = await fetch('/api/public/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'contact', ...contactForm }),
    });
    if (res.ok) {
      setContactMsg('Your message has been sent to the ministry office.');
      setContactForm({ sender_name: '', sender_email: '', subject: '', message: '' });
    } else {
      const data = await res.json();
      setContactMsg(data.error || 'Unable to send message.');
    }
  };

  const handlePrayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrayerMsg('');
    const res = await fetch('/api/public/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'prayer', ...prayerForm }),
    });
    if (res.ok) {
      setPrayerMsg(
        prayerForm.is_public_approved
          ? 'Your prayer request has been received and shared for fellowship prayer.'
          : 'Your confidential prayer request has been routed exclusively to our authorized pastoral prayer team.'
      );
      setPrayerForm({ submitter_name: '', category: 'Healing & Restoration', request_text: '', is_public_approved: false });
    } else {
      const data = await res.json();
      setPrayerMsg(data.error || 'Unable to submit prayer request.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-12">
        <Breadcrumbs items={[{ label: 'About, Prayer & Contact' }]} backHref="/" backLabel="Home" />
        {/* About Header */}
        <section className="ctgm-surface border rounded p-7 sm:p-10 space-y-6">
          <div className="flex items-center gap-4">
            <MinistryLogo logoUrl={organization.logo_url} name={organization.name} widthPx={56} />
            <div>
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Ministry Identity & Doctrine
              </div>
              <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold">{organization.name}</h1>
              <p className="text-xs ctgm-muted">{organization.motto}</p>
            </div>
          </div>

          <p className="text-sm leading-relaxed">{organization.about_text}</p>
          <p className="text-sm ctgm-muted leading-relaxed">{organization.ministry_history}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="ctgm-surface-alt border rounded p-5 space-y-1.5">
              <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>Vision</div>
              <p className="text-sm">{organization.vision}</p>
            </div>
            <div className="ctgm-surface-alt border rounded p-5 space-y-1.5">
              <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>Mission</div>
              <p className="text-sm">{organization.mission}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 text-xs">
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-xl font-semibold">Core Values</h2>
              <ul className="space-y-1 ctgm-muted list-disc pl-4">
                {(organization.core_values || []).map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-xl font-semibold">Statement of Faith</h2>
              <p className="ctgm-muted leading-relaxed">{organization.statement_of_faith}</p>
            </div>
            <div className="space-y-2">
              <h2 className="font-serif-editorial text-xl font-semibold">Ministry Objectives</h2>
              <ul className="space-y-1 ctgm-muted list-disc pl-4">
                {(organization.objectives || []).map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Contact Section (Strict Phone Privacy: Only Official Further Information Number) */}
        <section id="contact" className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="ctgm-surface border rounded p-6 space-y-4 h-fit">
            <h2 className="font-serif-editorial text-2xl font-semibold">Official Contact Details</h2>
            <p className="text-xs ctgm-muted">
              For further ministry information, crusade inquiries, or official correspondence:
            </p>
            <div className="space-y-2.5 text-sm">
              <div>
                <span className="text-xs uppercase ctgm-muted block">Contact for Further Information</span>
                <span className="font-mono-data font-semibold">{organization.official_contact_phone}</span>
              </div>
              <div>
                <span className="text-xs uppercase ctgm-muted block">Official Email</span>
                <span>{organization.official_email}</span>
              </div>
              <div>
                <span className="text-xs uppercase ctgm-muted block">Physical Location</span>
                <span>{organization.physical_location}</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleContact} className="ctgm-surface border rounded p-6 space-y-3">
            <h2 className="font-serif-editorial text-2xl font-semibold">Send a Message</h2>
            {contactMsg && <div className="p-3 rounded border ctgm-surface-alt text-xs">{contactMsg}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Your Full Name"
                value={contactForm.sender_name}
                onChange={(e) => setContactForm({ ...contactForm, sender_name: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface text-xs"
              />
              <input
                type="email"
                placeholder="Email Address"
                value={contactForm.sender_email}
                onChange={(e) => setContactForm({ ...contactForm, sender_email: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface text-xs"
              />
            </div>
            <input
              type="text"
              placeholder="Subject"
              value={contactForm.subject}
              onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            />
            <textarea
              rows={4}
              required
              placeholder="Your message..."
              value={contactForm.message}
              onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            />
            <button type="submit" className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer">
              Send Inquiry
            </button>
          </form>
        </section>

        {/* Prayer Requests Section */}
        <section id="prayer" className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form onSubmit={handlePrayer} className="ctgm-surface border rounded p-6 space-y-3.5 h-fit">
            <h2 className="font-serif-editorial text-2xl font-semibold">Submit a Prayer Request</h2>
            <p className="text-xs ctgm-muted">
              By default, prayer requests are strictly confidential and accessible only to authorized prayer team leaders.
            </p>
            {prayerMsg && <div className="p-3 rounded border ctgm-surface-alt text-xs">{prayerMsg}</div>}
            <input
              type="text"
              placeholder="Your Name (Optional)"
              value={prayerForm.submitter_name}
              onChange={(e) => setPrayerForm({ ...prayerForm, submitter_name: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            />
            <select
              value={prayerForm.category}
              onChange={(e) => setPrayerForm({ ...prayerForm, category: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            >
              <option>Healing & Restoration</option>
              <option>Family & Peace</option>
              <option>Missions & Evangelism</option>
              <option>Guidance & Breakthrough</option>
              <option>Thanksgiving</option>
            </select>
            <textarea
              rows={4}
              required
              placeholder="Share your prayer need..."
              value={prayerForm.request_text}
              onChange={(e) => setPrayerForm({ ...prayerForm, request_text: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            />
            <label className="flex items-start gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={prayerForm.is_public_approved}
                onChange={(e) => setPrayerForm({ ...prayerForm, is_public_approved: e.target.checked })}
                className="mt-0.5"
              />
              <span>I explicitly approve sharing this prayer request on the public fellowship prayer wall.</span>
            </label>
            <button type="submit" className="px-5 py-2.5 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider cursor-pointer">
              Submit Prayer Request
            </button>
          </form>

          <div className="ctgm-surface border rounded p-6 space-y-3">
            <h2 className="font-serif-editorial text-2xl font-semibold">Publicly Approved Prayer Wall</h2>
            {prayerRequests.length > 0 ? (
              <div className="space-y-3">
                {prayerRequests.map((pr) => (
                  <div key={pr.id} className="ctgm-surface-alt border rounded p-4 space-y-1 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{pr.submitter_name || 'Fellowship Member'} · {pr.category}</span>
                      <span className="font-mono-data ctgm-muted">{pr.request_date}</span>
                    </div>
                    <p className="ctgm-muted">{pr.request_text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs ctgm-muted">No publicly shared prayer requests at this time.</p>
            )}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
