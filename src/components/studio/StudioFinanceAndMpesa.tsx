'use client';

import React, { useEffect, useState } from 'react';
import { Download, Printer, Trash2, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { formatKES } from '@/lib/defaults';
import { isFinanceOfficer, canRectifyExisting, hasPermission } from '@/lib/permissions';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { exportFinancialExcel, exportFinancialReportPdf } from '@/lib/reports';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import { DocumentAttachmentsPanel } from './DocumentAttachmentsPanel';
import type { FinancialCollection, FinancialExpenditure, MpesaConfig } from '@/lib/types';

export function StudioFinanceMpesaImpact({
  section,
  onSaved,
}: {
  section: 'finance' | 'mpesa' | 'impact' | 'reports';
  onSaved: (msg: string) => void;
}) {
  const { organization, projects, events, impactSummary, user, refresh } = usePortal();
  const canFinance = isFinanceOfficer(user);
  const canMpesa = hasPermission(user, 'mpesa.manage');
  const canFinancialRecords = hasPermission(user, 'finance.manage');
  const canRectify = canRectifyExisting(user);

  const reportError = async (res: Response, fallback: string) => {
    const d = await res.json().catch(() => ({}));
    onSaved(`Error: ${d.error || fallback}`);
  };

  const [collections, setCollections] = useState<FinancialCollection[]>([]);
  const [expenditures, setExpenditures] = useState<FinancialExpenditure[]>([]);
  const [mpesaTxs, setMpesaTxs] = useState<Array<{
    id: string;
    category: string;
    payment_channel: string;
    amount_kes: number;
    phone_number: string;
    status: string;
    mpesa_receipt_number?: string;
    result_desc?: string;
    created_at: string;
  }>>([]);

  const [colForm, setColForm] = useState({
    collection_date: new Date().toISOString().slice(0, 10),
    category: 'Missions',
    amount_kes: '',
    event_id: '',
    project_id: '',
    payment_method: 'M-Pesa Till Number',
    reference: '',
    verified: true,
    remarks: '',
  });

  const [expForm, setExpForm] = useState({
    expenditure_date: new Date().toISOString().slice(0, 10),
    purpose: '',
    amount_kes: '',
    recipient_supplier: '',
    responsible_person: user?.full_name || '',
    event_id: '',
    project_id: '',
    receipt_url: '',
    remarks: '',
  });

  const [mpesaCfg, setMpesaCfg] = useState<MpesaConfig>(organization.mpesa_config);
  const [darajaDiag, setDarajaDiag] = useState<{
    configured: boolean;
    environment: string;
    callbackUrl: string;
    missingKeys: string[];
    oauthReachable?: boolean;
    oauthMessage?: string;
  } | null>(null);

  const emptyImpact = {
    event_id: '',
    record_type: 'salvation' as 'salvation' | 'baptism' | 'outreach' | 'welfare' | 'testimony',
    title: '',
    description: '',
    category: 'Outreach & Salvation',
    photos: [] as string[],
    record_date: new Date().toISOString().slice(0, 10),
    location: '',
    count: 1,
    minister_responsible: '',
    follow_up_progress: '',
    private_notes: '',
    visibility: 'published' as 'published' | 'leaders_only' | 'unpublished',
  };
  const [impForm, setImpForm] = useState(emptyImpact);
  const [editingImpactId, setEditingImpactId] = useState<string | null>(null);
  const [uploadingImpactPhoto, setUploadingImpactPhoto] = useState(false);

  const loadFinance = async () => {
    if (!canFinance) return;
    const res = await fetch('/api/finance', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setCollections(d.collections || []);
      setExpenditures(d.expenditures || []);
      setMpesaTxs(d.mpesaTransactions || []);
    }
  };

  useEffect(() => {
    setMpesaCfg(organization.mpesa_config);
  }, [organization]);

  useEffect(() => {
    if (canFinance && (section === 'finance' || section === 'mpesa' || section === 'reports')) {
      loadFinance();
    }
    if (section === 'mpesa' && canMpesa) {
      fetch('/api/mpesa/verify?diagnostics=1', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.diagnostics) setDarajaDiag(d.diagnostics);
        })
        .catch(() => {});
    }
  }, [section, canFinance, canMpesa]);

  const totalCollected = collections.reduce((s, c) => s + Number(c.amount_kes || 0), 0);
  const totalSpent = expenditures.reduce((s, e) => s + Number(e.amount_kes || 0), 0);
  const balance = totalCollected - totalSpent;

  if (section === 'finance' && !canFinancialRecords) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">
        Detailed financial records are restricted to authorized Financial Officers and appointed finance leaders.
      </div>
    );
  }
  if (section === 'mpesa' && !canMpesa) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">
        M-Pesa settings and transaction verification are restricted to authorized M-Pesa Managers, Treasurers, and Managers.
      </div>
    );
  }

  if (section === 'finance') {
    const uploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      const res = await uploadFileToMediaStorage(f, 'receipts');
      if (res.ok) {
        setExpForm((prev) => ({ ...prev, receipt_url: res.url }));
        onSaved('Receipt uploaded to Cloudinary.');
      } else {
        onSaved(`Error: ${res.error}`);
      }
    };

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="ctgm-surface border rounded p-5">
            <div className="text-xs uppercase ctgm-muted font-semibold">Total Collected</div>
            <div className="font-mono-data text-2xl font-semibold mt-1">{formatKES(totalCollected)}</div>
          </div>
          <div className="ctgm-surface border rounded p-5">
            <div className="text-xs uppercase ctgm-muted font-semibold">Total Expenditure</div>
            <div className="font-mono-data text-2xl font-semibold mt-1">{formatKES(totalSpent)}</div>
          </div>
          <div className="ctgm-surface border rounded p-5">
            <div className="text-xs uppercase ctgm-muted font-semibold">Remaining Balance</div>
            <div className="font-mono-data text-2xl font-semibold mt-1">{formatKES(balance)}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Add Collection */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/finance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind: 'collection', ...colForm }),
              });
              if (res.ok) {
                setColForm({ ...colForm, amount_kes: '', reference: '', remarks: '' });
                await loadFinance();
                await refresh();
                onSaved('Collection recorded.');
              } else {
                await reportError(res, 'Could not record collection.');
              }
            }}
            className="ctgm-surface border rounded p-6 space-y-3 text-xs"
          >
            <h2 className="font-serif-editorial text-2xl font-semibold">Record Financial Collection</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="date" required value={colForm.collection_date} onChange={(e) => setColForm({ ...colForm, collection_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
              <select value={colForm.category} onChange={(e) => setColForm({ ...colForm, category: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
                <option>Missions</option><option>Evangelism</option><option>Conferences</option><option>Projects</option><option>Offerings</option><option>Donations</option><option>Fundraising</option><option>Other</option>
              </select>
              <input type="number" required min={1} placeholder="Amount (KES)" value={colForm.amount_kes} onChange={(e) => setColForm({ ...colForm, amount_kes: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
              <input type="text" required placeholder="Payment Method" value={colForm.payment_method} onChange={(e) => setColForm({ ...colForm, payment_method: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="text" required placeholder="Reference / Receipt No." value={colForm.reference} onChange={(e) => setColForm({ ...colForm, reference: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
              <select value={colForm.project_id} onChange={(e) => setColForm({ ...colForm, project_id: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
                <option value="">No Linked Project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">Save Collection</button>
          </form>

          {/* Add Expenditure */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/finance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind: 'expenditure', ...expForm }),
              });
              if (res.ok) {
                setExpForm({ ...expForm, purpose: '', amount_kes: '', recipient_supplier: '', receipt_url: '', remarks: '' });
                await loadFinance();
                await refresh();
                onSaved('Expenditure recorded.');
              } else {
                await reportError(res, 'Could not record expenditure.');
              }
            }}
            className="ctgm-surface border rounded p-6 space-y-3 text-xs"
          >
            <h2 className="font-serif-editorial text-2xl font-semibold">Record Expenditure</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="date" required value={expForm.expenditure_date} onChange={(e) => setExpForm({ ...expForm, expenditure_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
              <input type="number" required min={1} placeholder="Amount (KES)" value={expForm.amount_kes} onChange={(e) => setExpForm({ ...expForm, amount_kes: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
              <input type="text" required placeholder="Expenditure Purpose" value={expForm.purpose} onChange={(e) => setExpForm({ ...expForm, purpose: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="text" required placeholder="Recipient / Supplier" value={expForm.recipient_supplier} onChange={(e) => setExpForm({ ...expForm, recipient_supplier: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="text" required placeholder="Responsible Person" value={expForm.responsible_person} onChange={(e) => setExpForm({ ...expForm, responsible_person: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <select value={expForm.project_id} onChange={(e) => setExpForm({ ...expForm, project_id: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
                <option value="">No Linked Project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> {expForm.receipt_url ? 'Receipt Attached' : 'Upload Receipt (Image/PDF)'}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={uploadReceipt} className="hidden" />
            </label>
            <button type="submit" className="block px-4 py-2 rounded ctgm-btn-accent font-semibold cursor-pointer">Save Expenditure</button>
          </form>
        </div>

        {/* Ledgers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="ctgm-surface border rounded p-5 space-y-2">
            <h3 className="font-serif-editorial text-lg font-semibold">Collections History ({collections.length})</h3>
            <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: 'var(--ctgm-border)' }}>
              {collections.map((c) => (
                <div key={c.id} className="py-2 flex justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold">{c.category} · {c.reference}</div>
                    <div className="ctgm-muted font-mono-data">{c.collection_date} · {c.payment_method}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-data font-semibold">{formatKES(c.amount_kes)}</span>
                    {canRectify && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/finance?kind=collection&id=${c.id}`, { method: 'DELETE' });
                          if (res.ok) await loadFinance();
                          else await reportError(res, 'Could not delete collection.');
                        }}
                        className="text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ctgm-surface border rounded p-5 space-y-2">
            <h3 className="font-serif-editorial text-lg font-semibold">Expenditure History ({expenditures.length})</h3>
            <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: 'var(--ctgm-border)' }}>
              {expenditures.map((e) => (
                <div key={e.id} className="py-2 flex justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold">{e.purpose} · {e.recipient_supplier}</div>
                    <div className="ctgm-muted font-mono-data">{e.expenditure_date} · {e.responsible_person}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-data font-semibold">{formatKES(e.amount_kes)}</span>
                    {canRectify && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/finance?kind=expenditure&id=${e.id}`, { method: 'DELETE' });
                          if (res.ok) await loadFinance();
                          else await reportError(res, 'Could not delete expenditure.');
                        }}
                        className="text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DocumentAttachmentsPanel
          section="finance"
          showReportingPeriod
          heading="Financial Report Supporting Documents (Confidential)"
          subtitle="Attach PDF, Word, Excel, or scanned receipts/reports alongside your financial ledgers. Restricted to Finance Officers and Administrators."
          onSaved={onSaved}
        />
      </div>
    );
  }

  if (section === 'mpesa') {
    return (
      <div className="space-y-6">
        {darajaDiag && (
          <div className="ctgm-surface border rounded p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold flex items-center gap-2">
                {darajaDiag.configured ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-700" />
                )}
                Safaricom Daraja STK Push Status ({darajaDiag.environment.toUpperCase()})
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/mpesa/verify?diagnostics=1&testOauth=1', { cache: 'no-store' });
                  const d = await res.json().catch(() => ({}));
                  if (d.diagnostics) setDarajaDiag(d.diagnostics);
                }}
                className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
              >
                Test Daraja OAuth Connection
              </button>
            </div>
            <div className="ctgm-muted">
              Callback URL: <code className="font-mono-data">{darajaDiag.callbackUrl}</code>
            </div>
            {!darajaDiag.configured ? (
              <div className="p-3 rounded border border-amber-300 bg-amber-50 text-amber-900 space-y-1">
                <div>
                  <strong>Missing Server Env Vars:</strong> {darajaDiag.missingKeys.join(', ')}
                </div>
                <div>
                  Add these in Vercel Project Settings &rarr; Environment Variables (or <code>.env.local</code>) and
                  redeploy. Visitors can always use your configured Official Buy Goods Till / Paybill details in the
                  meantime.
                </div>
              </div>
            ) : (
              <div className="text-emerald-800">
                All 5 Daraja environment variables are configured on the server.
                {darajaDiag.oauthMessage ? ` OAuth check: ${darajaDiag.oauthMessage}` : ''}
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/resource', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                table: 'organization_settings',
                id: 1,
                payload: { mpesa_config: mpesaCfg },
              }),
            });
            if (res.ok) {
              await refresh();
              onSaved('Official M-Pesa configuration updated.');
            } else {
              await reportError(res, 'Only Manager or permitted leaders can update M-Pesa settings.');
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-4 text-xs"
        >
          <h2 className="font-serif-editorial text-2xl font-semibold">Official M-Pesa Settings (Paybill, Till & Treasurer)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input type="text" placeholder="Official Paybill Number" value={mpesaCfg.paybill_number} onChange={(e) => setMpesaCfg({ ...mpesaCfg, paybill_number: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <input type="text" placeholder="Paybill Account Label" value={mpesaCfg.paybill_account_label} onChange={(e) => setMpesaCfg({ ...mpesaCfg, paybill_account_label: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Official Till Number" value={mpesaCfg.till_number} onChange={(e) => setMpesaCfg({ ...mpesaCfg, till_number: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <input type="text" placeholder="Registered Till Name" value={mpesaCfg.till_name} onChange={(e) => setMpesaCfg({ ...mpesaCfg, till_name: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Treasurer Full Name" value={mpesaCfg.treasurer_name} onChange={(e) => setMpesaCfg({ ...mpesaCfg, treasurer_name: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Treasurer Payment Number (Optional)" value={mpesaCfg.treasurer_public_payment_number} onChange={(e) => setMpesaCfg({ ...mpesaCfg, treasurer_public_payment_number: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={mpesaCfg.treasurer_number_approved_public}
              onChange={(e) => setMpesaCfg({ ...mpesaCfg, treasurer_number_approved_public: e.target.checked })}
            />
            Explicitly approve displaying Treasurer payment number on the public Giving page
          </label>
          <input type="text" placeholder="Other approved payment options / instructions" value={mpesaCfg.other_methods} onChange={(e) => setMpesaCfg({ ...mpesaCfg, other_methods: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="px-5 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
            Save M-Pesa Configuration
          </button>
        </form>

        <div className="ctgm-surface border rounded p-6 space-y-3 text-xs">
          <h3 className="font-serif-editorial text-xl font-semibold">M-Pesa Verification Queue ({mpesaTxs.length})</h3>
          <div className="divide-y max-h-80 overflow-y-auto" style={{ borderColor: 'var(--ctgm-border)' }}>
            {mpesaTxs.map((tx) => (
              <div key={tx.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">
                    {tx.category} · <span className="font-mono-data">{formatKES(tx.amount_kes)}</span> · {tx.mpesa_receipt_number || 'STK Pending'}
                  </div>
                  <div className="ctgm-muted font-mono-data">
                    {tx.payment_channel} · Status: {tx.status.toUpperCase()}
                  </div>
                </div>
                {tx.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/mpesa/verify', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ id: tx.id, decision: 'confirm' }),
                        });
                        await loadFinance();
                        await refresh();
                        onSaved('Transaction verified and recorded in collections.');
                      }}
                      className="px-3 py-1 rounded ctgm-btn-primary font-semibold cursor-pointer"
                    >
                      Verify Payment
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/mpesa/verify', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ id: tx.id, decision: 'fail' }),
                        });
                        await loadFinance();
                        onSaved('Transaction marked failed.');
                      }}
                      className="px-3 py-1 rounded border border-red-300 text-red-700 cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'impact') {
    const uploadImpactPhoto = async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setUploadingImpactPhoto(true);
      try {
        for (const f of Array.from(files)) {
          const res = await uploadFileToMediaStorage(f, 'media-gallery');
          if (res.ok) {
            setImpForm((prev) => ({ ...prev, photos: [...prev.photos, res.url] }));
          } else {
            onSaved(`Error: ${res.error}`);
            return;
          }
        }
        onSaved('Impact photograph(s) uploaded and compressed with Cloudinary.');
      } finally {
        setUploadingImpactPhoto(false);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const method = editingImpactId ? 'PATCH' : 'POST';
            const res = await fetch('/api/admin/resource', {
              method,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                table: 'ministry_impact',
                id: editingImpactId,
                payload: {
                  event_id: impForm.event_id || null,
                  record_type: impForm.record_type,
                  title: impForm.title || null,
                  description: impForm.description || null,
                  category: impForm.category || 'Outreach & Salvation',
                  photos: impForm.photos,
                  record_date: impForm.record_date,
                  location: impForm.location,
                  count: Number(impForm.count),
                  minister_responsible: impForm.minister_responsible || null,
                  follow_up_progress: impForm.follow_up_progress || null,
                  private_notes: impForm.private_notes || null,
                  visibility: impForm.visibility,
                  approved_for_aggregate: impForm.visibility === 'published',
                },
              }),
            });
            if (res.ok) {
              setImpForm(emptyImpact);
              setEditingImpactId(null);
              await refresh();
              onSaved(editingImpactId ? 'Impact record updated.' : 'Impact record saved.');
            } else {
              await reportError(res, 'Could not save impact record.');
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-3 h-fit"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-editorial text-2xl font-semibold">
              {editingImpactId ? 'Edit Ministry Impact Record' : 'Record Ministry Impact, Souls & Baptisms'}
            </h2>
            {editingImpactId && (
              <button
                type="button"
                onClick={() => {
                  setEditingImpactId(null);
                  setImpForm(emptyImpact);
                }}
                className="underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <input
            type="text"
            placeholder="Record Title (e.g. Bungoma Town Crusade Harvest)"
            value={impForm.title}
            onChange={(e) => setImpForm({ ...impForm, title: e.target.value })}
            className="w-full px-3 py-2 rounded border ctgm-surface"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={impForm.record_type}
              onChange={(e) =>
                setImpForm({
                  ...impForm,
                  record_type: e.target.value as 'salvation' | 'baptism' | 'outreach' | 'welfare' | 'testimony',
                })
              }
              className="px-3 py-2 rounded border ctgm-surface"
            >
              <option value="salvation">Souls Saved</option>
              <option value="baptism">Water Baptisms</option>
              <option value="outreach">Evangelism Outreach</option>
              <option value="welfare">Love &amp; Care / Humanitarian</option>
              <option value="testimony">Ministry Testimony</option>
            </select>
            <input
              type="text"
              placeholder="Category (e.g. Missions / School Ministry)"
              value={impForm.category}
              onChange={(e) => setImpForm({ ...impForm, category: e.target.value })}
              className="px-3 py-2 rounded border ctgm-surface"
            />
            <input type="date" required value={impForm.record_date} onChange={(e) => setImpForm({ ...impForm, record_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <input type="text" required placeholder="Location" value={impForm.location} onChange={(e) => setImpForm({ ...impForm, location: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="number" min={0} required placeholder="Count (e.g. souls saved)" value={impForm.count} onChange={(e) => setImpForm({ ...impForm, count: Number(e.target.value) })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <input type="text" placeholder="Minister Responsible" value={impForm.minister_responsible} onChange={(e) => setImpForm({ ...impForm, minister_responsible: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <select value={impForm.event_id} onChange={(e) => setImpForm({ ...impForm, event_id: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
              <option value="">Link to Event (Optional)</option>
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
            </select>
            <select
              value={impForm.visibility}
              onChange={(e) =>
                setImpForm({
                  ...impForm,
                  visibility: e.target.value as 'published' | 'leaders_only' | 'unpublished',
                })
              }
              className="px-3 py-2 rounded border ctgm-surface"
            >
              <option value="published">Approved for Public</option>
              <option value="leaders_only">Leaders Only</option>
              <option value="unpublished">Unpublished (Hidden)</option>
            </select>
          </div>

          <textarea
            rows={2}
            placeholder="Impact description & ministry summary..."
            value={impForm.description}
            onChange={(e) => setImpForm({ ...impForm, description: e.target.value })}
            className="w-full px-3 py-2 rounded border ctgm-surface"
          />
          <input type="text" placeholder="Follow-up Progress" value={impForm.follow_up_progress} onChange={(e) => setImpForm({ ...impForm, follow_up_progress: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <textarea rows={2} placeholder="Private pastoral notes (never shown publicly)" value={impForm.private_notes} onChange={(e) => setImpForm({ ...impForm, private_notes: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />

          <div className="space-y-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploadingImpactPhoto ? 'Uploading...' : `Upload Supporting Photos (${impForm.photos.length})`}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => {
                  const files = e.target.files;
                  uploadImpactPhoto(files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            {impForm.photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {impForm.photos.map((url, idx) => (
                  <div key={idx} className="relative">
                    <img
                      src={optimizeCloudinaryUrl(url, { width: 200 })}
                      alt="Impact support"
                      className="w-16 h-16 object-cover rounded border"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setImpForm((prev) => ({
                          ...prev,
                          photos: prev.photos.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button type="submit" disabled={uploadingImpactPhoto} className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
            {editingImpactId ? 'Save Impact Changes' : 'Save Impact Record'}
          </button>
        </form>

        <div className="ctgm-surface border rounded p-6 space-y-3">
          <h3 className="font-serif-editorial text-xl font-semibold">Impact Records ({impactSummary.records.length})</h3>
          <div className="divide-y max-h-[34rem] overflow-y-auto" style={{ borderColor: 'var(--ctgm-border)' }}>
            {impactSummary.records.map((rec) => {
              const vis = rec.visibility || (rec.approved_for_aggregate ? 'published' : 'leaders_only');
              return (
                <div key={rec.id} className="py-3 flex justify-between items-start gap-2">
                  <div className="space-y-1">
                    <div className="font-semibold">
                      {rec.title || `${rec.record_type}: ${rec.count} — ${rec.location}`}{' '}
                      <span className="ml-1 px-1.5 py-0.5 rounded border text-[10px]">
                        {vis === 'published' ? 'Approved for Public' : vis === 'leaders_only' ? 'Leaders Only' : 'Unpublished'}
                      </span>
                    </div>
                    <div className="ctgm-muted font-mono-data">
                      {rec.record_date} · {rec.location} · Count: {rec.count} · Photos: {(rec.photos || []).length}
                    </div>
                    {rec.description && <p className="ctgm-muted line-clamp-2">{rec.description}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingImpactId(rec.id);
                        setImpForm({
                          event_id: rec.event_id || '',
                          record_type: rec.record_type,
                          title: rec.title || '',
                          description: rec.description || '',
                          category: rec.category || 'Outreach & Salvation',
                          photos: Array.isArray(rec.photos) ? rec.photos : [],
                          record_date: rec.record_date,
                          location: rec.location,
                          count: Number(rec.count || 0),
                          minister_responsible: rec.minister_responsible || '',
                          follow_up_progress: rec.follow_up_progress || '',
                          private_notes: rec.private_notes || '',
                          visibility: vis,
                        });
                      }}
                      className="underline font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    {(hasPermission(user, 'impact.manage') || canRectify) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/admin/resource?table=ministry_impact&id=${rec.id}`, { method: 'DELETE' });
                          if (res.ok) {
                            await refresh();
                            onSaved('Impact record removed.');
                          } else {
                            await reportError(res, 'Could not remove impact record.');
                          }
                        }}
                        className="text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-2">
          <DocumentAttachmentsPanel
            section="impact"
            heading="Souls & Baptisms Supporting Records & Reports"
            subtitle="Attach salvation follow-up sheets, baptism certificates, or outreach reports."
            onSaved={onSaved}
          />
        </div>
      </div>
    );
  }

  // REPORTS & ANALYTICS
  return (
    <div className="ctgm-surface border rounded p-6 space-y-6 text-xs">
      <h2 className="font-serif-editorial text-2xl font-semibold">Ministry Reports & Analytics</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ctgm-surface-alt border rounded p-4">
          <div className="ctgm-muted uppercase font-semibold">Total Attendance</div>
          <div className="font-serif-editorial text-3xl font-semibold mt-1">{impactSummary.totalAttendance}</div>
        </div>
        <div className="ctgm-surface-alt border rounded p-4">
          <div className="ctgm-muted uppercase font-semibold">Souls Saved / Baptisms</div>
          <div className="font-serif-editorial text-3xl font-semibold mt-1">
            {impactSummary.soulsSaved} / {impactSummary.baptisms}
          </div>
        </div>
        <div className="ctgm-surface-alt border rounded p-4">
          <div className="ctgm-muted uppercase font-semibold">Net Financial Balance</div>
          <div className="font-mono-data text-2xl font-semibold mt-1">
            {canFinance ? formatKES(balance) : 'Restricted to Finance Officers'}
          </div>
        </div>
      </div>

      {canFinance && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => exportFinancialReportPdf({ org: organization, collections, expenditures })}
            className="px-4 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Download Financial Report (PDF)
          </button>
          <button
            type="button"
            onClick={() => exportFinancialExcel(collections, expenditures)}
            className="px-4 py-2 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export Financial Workbook (Excel)
          </button>
        </div>
      )}

      {canFinance && (
        <DocumentAttachmentsPanel
          section="finance"
          showReportingPeriod
          heading="Uploaded Financial Report Supporting Documents"
          subtitle="Preview, download, replace, or remove financial report attachments."
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
