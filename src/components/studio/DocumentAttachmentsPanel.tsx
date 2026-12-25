'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileText, Pencil, RefreshCw, Trash2, Upload } from 'lucide-react';
import { uploadMediaDirectToCloudinary } from '@/lib/upload-client';
import type { CtgmDocumentItem, DocumentSection, MediaVisibilityStatus } from '@/lib/types';

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const CONFIDENTIAL_SECTIONS = new Set<DocumentSection>([
  'finance',
  'minutes',
  'administration',
  'leaders',
  'attendance',
]);

export function DocumentAttachmentsPanel({
  section,
  recordId,
  heading,
  subtitle,
  showReportingPeriod = false,
  onSaved,
}: {
  section: DocumentSection;
  recordId?: string | null;
  heading?: string;
  subtitle?: string;
  showReportingPeriod?: boolean;
  onSaved?: (msg: string) => void;
}) {
  const isConfidential = CONFIDENTIAL_SECTIONS.has(section);
  const [docs, setDocs] = useState<CtgmDocumentItem[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reportingPeriod, setReportingPeriod] = useState('');
  const [visibility, setVisibility] = useState<MediaVisibilityStatus>(
    isConfidential ? 'leaders_only' : 'published'
  );
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [inlineMsg, setInlineMsg] = useState('');

  const [editingDoc, setEditingDoc] = useState<CtgmDocumentItem | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ section });
      if (recordId) qs.set('recordId', recordId);
      const res = await fetch(`/api/documents?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDocs(data.documents || []);
        setCanManage(Boolean(data.canManage));
      }
    } finally {
      setLoading(false);
    }
  }, [section, recordId]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const notify = (msg: string) => {
    setInlineMsg(msg);
    onSaved?.(msg);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineMsg('');
    if (selectedFiles.length === 0) {
      notify('Error: Please select one or more document files (PDF, Word, Excel, PowerPoint, or image).');
      return;
    }

    setUploading(true);
    setUploadPct(0);
    let savedCount = 0;

    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        const up = await uploadMediaDirectToCloudinary(file, 'documents', (pct) => {
          const overall = Math.round(((i + pct / 100) / selectedFiles.length) * 100);
          setUploadPct(overall);
        });
        if (!up.ok) {
          notify(`Error: Failed uploading "${file.name}" — ${up.error}`);
          return;
        }

        const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
        const fallbackTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
        const docTitle =
          selectedFiles.length === 1 && title.trim()
            ? title.trim()
            : title.trim()
            ? `${title.trim()} (${i + 1})`
            : fallbackTitle || `Document ${i + 1}`;

        const saveRes = await fetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            section,
            record_id: recordId || null,
            title: docTitle,
            description: description.trim() || null,
            reporting_period: showReportingPeriod ? reportingPeriod.trim() || null : null,
            file_name: file.name,
            file_ext: ext,
            mime_type: file.type || null,
            file_bytes: up.bytes || file.size,
            file_url: up.url,
            cloudinary_public_id: up.publicId || null,
            resource_type: up.resourceType === 'image' ? 'image' : 'raw',
            visibility,
          }),
        });
        if (!saveRes.ok) {
          const d = await saveRes.json().catch(() => ({}));
          notify(`Error: ${d.error || 'Could not save document metadata.'}`);
          return;
        }
        savedCount++;
      }

      setTitle('');
      setDescription('');
      setReportingPeriod('');
      setSelectedFiles([]);
      await loadDocs();
      notify(`${savedCount} supporting document(s) uploaded and saved.`);
    } finally {
      setUploading(false);
      setUploadPct(null);
    }
  };

  const handleReplaceFile = async (doc: CtgmDocumentItem, file: File) => {
    setReplacingId(doc.id);
    try {
      const up = await uploadMediaDirectToCloudinary(file, 'documents');
      if (!up.ok) {
        notify(`Error: ${up.error}`);
        return;
      }
      const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
      const res = await fetch('/api/documents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: doc.id,
          file_name: file.name,
          file_ext: ext,
          mime_type: file.type || null,
          file_bytes: up.bytes || file.size,
          file_url: up.url,
          cloudinary_public_id: up.publicId || null,
          resource_type: up.resourceType === 'image' ? 'image' : 'raw',
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        notify(`Error: ${d.error || 'Could not replace document.'}`);
        return;
      }
      await loadDocs();
      notify(`Replaced file for "${doc.title}".`);
    } finally {
      setReplacingId(null);
    }
  };

  return (
    <div className="ctgm-surface border rounded p-5 space-y-4 text-xs">
      <div>
        <h3 className="font-serif-editorial text-xl font-semibold flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#8B6F3E]" />
          {heading || 'Supporting Documents & Attachments'}
        </h3>
        <p className="ctgm-muted mt-0.5">
          {subtitle ||
            'Upload PDF, Word (DOC/DOCX), Excel (XLS/XLSX), PowerPoint (PPT/PPTX), JPG, or PNG files (up to 20 MB).'}
        </p>
      </div>

      {canManage && (
        <form onSubmit={handleUpload} className="ctgm-surface-alt border rounded p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="Document Title (optional for multiple files)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 rounded border ctgm-surface"
            />
            {showReportingPeriod ? (
              <input
                type="text"
                placeholder="Reporting Period (e.g. Q4 2026 / Dec 2026)"
                value={reportingPeriod}
                onChange={(e) => setReportingPeriod(e.target.value)}
                className="px-3 py-2 rounded border ctgm-surface"
              />
            ) : (
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as MediaVisibilityStatus)}
                className="px-3 py-2 rounded border ctgm-surface"
              >
                {!isConfidential && <option value="published">Public (Visitors &amp; Members)</option>}
                {!isConfidential && <option value="members_only">Members Only (Sign-in Required)</option>}
                <option value="leaders_only">Leaders / Section Staff Only (Confidential)</option>
                <option value="unpublished">Unpublished Draft</option>
              </select>
            )}
          </div>

          <input
            type="text"
            placeholder="Document description or notes..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded border ctgm-surface"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border ctgm-surface font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#8B6F3E]" />
              {selectedFiles.length > 0
                ? `${selectedFiles.length} File(s) Selected`
                : 'Select Document(s)'}
              <input
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/jpeg,image/png"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = '';
                  setSelectedFiles(files);
                }}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={uploading || selectedFiles.length === 0}
              className="px-4 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? `Uploading (${uploadPct ?? 0}%)...` : 'Upload Document'}
            </button>
          </div>

          {uploadPct !== null && (
            <div className="w-full h-2 rounded bg-slate-200 overflow-hidden">
              <div className="h-full transition-all" style={{ width: `${uploadPct}%`, backgroundColor: 'var(--ctgm-accent)' }} />
            </div>
          )}
        </form>
      )}

      {inlineMsg && (
        <div
          className={`p-2.5 rounded border text-xs ${
            inlineMsg.startsWith('Error:') ? 'border-red-300 bg-red-50 text-red-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800'
          }`}
        >
          {inlineMsg}
        </div>
      )}

      {editingDoc && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/documents', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: editingDoc.id,
                title: editingDoc.title,
                description: editingDoc.description,
                reporting_period: editingDoc.reporting_period,
                visibility: editingDoc.visibility,
              }),
            });
            if (res.ok) {
              setEditingDoc(null);
              await loadDocs();
              notify('Document details updated.');
            }
          }}
          className="ctgm-surface-alt border rounded p-3.5 space-y-2.5"
        >
          <div className="font-semibold">Edit Document Metadata: {editingDoc.file_name}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={editingDoc.title}
              onChange={(e) => setEditingDoc({ ...editingDoc, title: e.target.value })}
              className="px-3 py-1.5 rounded border ctgm-surface"
            />
            {showReportingPeriod && (
              <input
                type="text"
                placeholder="Reporting Period"
                value={editingDoc.reporting_period || ''}
                onChange={(e) => setEditingDoc({ ...editingDoc, reporting_period: e.target.value })}
                className="px-3 py-1.5 rounded border ctgm-surface"
              />
            )}
          </div>
          <input
            type="text"
            placeholder="Description"
            value={editingDoc.description || ''}
            onChange={(e) => setEditingDoc({ ...editingDoc, description: e.target.value })}
            className="w-full px-3 py-1.5 rounded border ctgm-surface"
          />
          <div className="flex gap-2">
            <button type="submit" className="px-3 py-1.5 rounded ctgm-btn-primary font-semibold cursor-pointer">
              Save Changes
            </button>
            <button type="button" onClick={() => setEditingDoc(null)} className="px-3 py-1.5 rounded border ctgm-surface cursor-pointer">
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="ctgm-muted">Loading documents...</p>
      ) : docs.length === 0 ? (
        <p className="ctgm-muted">No documents uploaded in this section yet.</p>
      ) : (
        <div className="space-y-2">
          {docs.map((doc) => {
            const canPreview = ['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes((doc.file_ext || '').toLowerCase());
            return (
              <div key={doc.id} className="ctgm-surface-alt border rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-[#161E2E] text-[#F4DDA8] text-[10px] font-mono-data uppercase">
                      {doc.file_ext}
                    </span>
                    <span className="font-semibold truncate">{doc.title}</span>
                    {doc.reporting_period && (
                      <span className="px-1.5 py-0.5 rounded border ctgm-surface text-[10px] font-mono-data">
                        {doc.reporting_period}
                      </span>
                    )}
                  </div>
                  {doc.description && <p className="ctgm-muted line-clamp-2">{doc.description}</p>}
                  <div className="text-[11px] ctgm-muted font-mono-data">
                    {doc.file_name} · {formatBytes(doc.file_bytes)} · Uploaded {new Date(doc.created_at).toLocaleDateString()} by{' '}
                    {doc.uploader_name || 'CTGM Leader'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {canPreview && (
                    <a
                      href={`/api/documents/download?id=${encodeURIComponent(doc.id)}&preview=1`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Preview
                    </a>
                  )}
                  <a
                    href={`/api/documents/download?id=${encodeURIComponent(doc.id)}`}
                    className="px-2.5 py-1.5 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> Download
                  </a>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditingDoc(doc)}
                        className="px-2.5 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      <label className="px-2.5 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <RefreshCw className="w-3 h-3" /> {replacingId === doc.id ? 'Replacing...' : 'Replace'}
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleReplaceFile(doc, f);
                          }}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/documents?id=${encodeURIComponent(doc.id)}`, { method: 'DELETE' });
                          if (res.ok) {
                            await loadDocs();
                            notify(`Deleted document "${doc.title}".`);
                          }
                        }}
                        className="px-2 py-1.5 rounded text-red-600 cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
