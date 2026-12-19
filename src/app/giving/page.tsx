'use client';

import React, { useEffect, useState } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { usePortal } from '@/components/PortalContext';
import { formatKES } from '@/lib/defaults';

const GIVING_CATEGORIES = [
  'Missions',
  'Evangelism',
  'Conferences',
  'Projects',
  'Offerings',
  'Donations',
  'Fundraising',
  'Other',
];

export default function GivingPage() {
  const { organization, projects } = usePortal();
  const categories = GIVING_CATEGORIES;
  const mpesa = organization.mpesa_config;

  const [category, setCategory] = useState('Missions');
  const [projectId, setProjectId] = useState('');
  const [paymentChannel, setPaymentChannel] = useState('M-Pesa Till Number');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [amountKes, setAmountKes] = useState('');
  const [manualReceipt, setManualReceipt] = useState('');

  const [stkLoading, setStkLoading] = useState(false);
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState<{
    status: string;
    mpesa_receipt_number?: string;
    result_desc?: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!checkoutId) return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/mpesa/verify?checkoutRequestId=${encodeURIComponent(checkoutId)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.transaction) {
        setTxStatus(data.transaction);
        if (data.transaction.status === 'confirmed' || data.transaction.status === 'failed' || data.transaction.status === 'cancelled') {
          clearInterval(interval);
        }
      }
    }, 3500);
    return () => clearInterval(interval);
  }, [checkoutId]);

  const handleStkPush = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setTxStatus(null);
    setStkLoading(true);
    try {
      const res = await fetch('/api/mpesa/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber,
          amountKes: Number(amountKes),
          category,
          paymentChannel,
          projectId: projectId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to initiate M-Pesa STK Push.');
      setCheckoutId(data.transaction.checkout_request_id);
      setTxStatus({ status: 'pending', result_desc: data.message });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment initiation failed.');
    } finally {
      setStkLoading(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await fetch('/api/mpesa/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mpesaReceiptNumber: manualReceipt,
        amountKes: Number(amountKes),
        phoneNumber,
        category,
        paymentChannel,
        projectId: projectId || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to submit reference.');
    } else {
      setManualReceipt('');
      setNotice(
        `Reference ${data.transaction.mpesa_receipt_number} has been logged as PENDING. It will be recorded as verified once the Mission Treasurer confirms receipt.`
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <Breadcrumbs items={[{ label: 'M-Pesa Giving' }]} backHref="/" backLabel="Home" />
        <div className="border-b pb-6" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
            Stewardship & Partnership
          </div>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
            M-Pesa Giving & Ministry Support
          </h1>
          <p className="text-sm ctgm-muted mt-1">
            Only official administrator-configured payment channels are displayed below. Contributions are marked verified only upon genuine provider or Treasurer confirmation.
          </p>
        </div>

        {/* Official Configured Channels (Till Primary) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="ctgm-surface border-2 rounded p-5 space-y-2" style={{ borderColor: 'var(--ctgm-accent)' }}>
            <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              M-Pesa Buy Goods Till Number
            </div>
            <div className="font-mono-data text-2xl font-semibold">
              {mpesa.till_number || 'Set Till Number in Studio'}
            </div>
            <div className="text-xs ctgm-muted">
              Till Name: {mpesa.till_name || organization.name}
            </div>
            <div className="text-[11px] ctgm-muted pt-1">
              Go to M-Pesa → Lipa na M-Pesa → Buy Goods &amp; Services → Enter Till Number above.
            </div>
          </div>

          <div className="ctgm-surface border rounded p-5 space-y-2">
            <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              Alternative Channel / Paybill
            </div>
            <div className="font-mono-data text-xl font-semibold">
              {mpesa.paybill_number || 'Buy Goods Till Used'}
            </div>
            <div className="text-xs ctgm-muted">
              Reference: <span className="font-mono-data">{mpesa.paybill_account_label || 'Missions / Offering'}</span>
            </div>
          </div>

          <div className="ctgm-surface border rounded p-5 space-y-2">
            <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              Treasurer Stewardship Desk
            </div>
            <div className="text-sm font-semibold">
              {mpesa.treasurer_name || 'Assigned in Leadership Studio'}
            </div>
            {mpesa.treasurer_number_approved_public && mpesa.treasurer_public_payment_number ? (
              <div className="font-mono-data text-lg font-semibold">
                {mpesa.treasurer_public_payment_number}
              </div>
            ) : (
              <div className="text-xs ctgm-muted">
                For further payment assistance, use the official Contact for Further Information number on About &amp; Contact.
              </div>
            )}
          </div>
        </div>

        {mpesa.other_methods && (
          <div className="ctgm-surface-alt border rounded p-4 text-xs">
            <strong>Additional Approved Payment Instructions:</strong> {mpesa.other_methods}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Safaricom Daraja STK Push */}
          <form onSubmit={handleStkPush} className="ctgm-surface border rounded p-6 space-y-4">
            <h2 className="font-serif-editorial text-2xl font-semibold">Initiate M-Pesa STK Push</h2>
            <p className="text-xs ctgm-muted">
              Requires live Safaricom Daraja API credentials on the server. Status updates only after Safaricom callback confirmation.
            </p>

            {error && <div className="p-3 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{error}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Donation Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Payment Method</label>
                <select
                  value={paymentChannel}
                  onChange={(e) => setPaymentChannel(e.target.value)}
                  className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                >
                  <option>M-Pesa Till Number</option>
                  <option>M-Pesa Paybill</option>
                  <option>Treasurer Designated Channel</option>
                </select>
              </div>
            </div>

            {projects.length > 0 && (
              <div>
                <label className="block text-xs font-medium mb-1">Support a Specific Ministry Project (Optional)</label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                >
                  <option value="">General Ministry Fund</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">M-Pesa Phone Number</label>
                <input
                  type="text"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="07XXXXXXXX or 2547XXXXXXXX"
                  className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Amount (KES)</label>
                <input
                  type="number"
                  min={10}
                  required
                  value={amountKes}
                  onChange={(e) => setAmountKes(e.target.value)}
                  placeholder="Minimum 10"
                  className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={stkLoading}
              className="w-full py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
            >
              {stkLoading ? 'Contacting Safaricom Daraja...' : `Support the Mission via M-Pesa ${amountKes ? `(${formatKES(amountKes)})` : ''}`}
            </button>

            {txStatus && (
              <div className="p-4 rounded border ctgm-surface-alt space-y-1 text-xs">
                <div className="font-semibold uppercase">Provider Status: {txStatus.status}</div>
                {txStatus.mpesa_receipt_number && (
                  <div className="font-mono-data">M-Pesa Receipt: {txStatus.mpesa_receipt_number}</div>
                )}
                {txStatus.result_desc && <div className="ctgm-muted">{txStatus.result_desc}</div>}
              </div>
            )}
          </form>

          {/* Manual Paybill / Till Receipt Submission for Treasurer Verification */}
          <form onSubmit={handleManualSubmit} className="ctgm-surface border rounded p-6 space-y-4 h-fit">
            <h2 className="font-serif-editorial text-2xl font-semibold">Submit Manual M-Pesa Reference</h2>
            <p className="text-xs ctgm-muted">
              Already paid directly via M-Pesa Paybill or Till? Submit your M-Pesa confirmation code for verification by the Mission Treasurer.
            </p>

            {notice && <div className="p-3 rounded border ctgm-surface-alt text-xs">{notice}</div>}

            <div>
              <label className="block text-xs font-medium mb-1">M-Pesa Transaction Code</label>
              <input
                type="text"
                required
                value={manualReceipt}
                onChange={(e) => setManualReceipt(e.target.value)}
                placeholder="Enter M-Pesa confirmation code"
                className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Amount Paid (KES)</label>
              <input
                type="number"
                min={10}
                required
                value={amountKes}
                onChange={(e) => setAmountKes(e.target.value)}
                className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Submit Reference for Treasurer Verification
            </button>
          </form>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
