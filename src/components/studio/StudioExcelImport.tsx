'use client';

import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import { getNairobiToday } from '@/lib/daily-cycle';

type ImportTarget =
  | 'attendance'
  | 'scriptures'
  | 'events'
  | 'sermons'
  | 'collections'
  | 'impact'
  | 'leaders';

const TARGET_INFO: Record<
  ImportTarget,
  {
    label: string;
    sampleHeaders: string[];
    requiredFields: string[];
    sampleRow: string[];
  }
> = {
  attendance: {
    label: 'Attendance Register',
    sampleHeaders: [
      'participant_name',
      'church_name',
      'church_location',
      'phone_number',
      'meeting_title',
      'attendance_date',
      'status',
      'category',
      'remarks',
    ],
    requiredFields: ['participant_name', 'church_name'],
    sampleRow: [
      'John Doe',
      'CTGM Central Assembly',
      'Bungoma',
      '0700000000',
      'Sunday Fellowship',
      getNairobiToday(),
      'Present',
      'Member',
      '',
    ],
  },
  scriptures: {
    label: 'Daily Scriptures',
    sampleHeaders: [
      'bible_book',
      'chapter_verse',
      'translation',
      'scripture_date',
      'scripture_text',
      'reflection',
      'prayer_title',
      'prayer_text',
    ],
    requiredFields: ['bible_book', 'chapter_verse', 'scripture_text'],
    sampleRow: [
      'Psalms',
      '119:105',
      'KJV',
      getNairobiToday(),
      'Thy word is a lamp unto my feet, and a light unto my path.',
      'Walk daily in the light of the Word.',
      'Prayer for Guidance',
      'Lord, guide our footsteps today by Your Word.',
    ],
  },
  events: {
    label: 'Events & Conferences',
    sampleHeaders: [
      'title',
      'theme',
      'event_date',
      'start_time',
      'end_time',
      'venue',
      'main_speaker',
      'participating_ministers',
      'description',
      'status',
    ],
    requiredFields: ['title', 'venue'],
    sampleRow: [
      'Global Mission Conference',
      'Walk with God',
      getNairobiToday(),
      '09:00 AM',
      '04:00 PM',
      'Itete Mission Ground',
      'Ap. Fred Nyongesa',
      'Ps. Mercy, Ev. Paul',
      'Annual fellowship conference.',
      'upcoming',
    ],
  },
  sermons: {
    label: 'Sermons & Teachings',
    sampleHeaders: [
      'title',
      'preacher',
      'sermon_date',
      'bible_reference',
      'category',
      'description',
      'sermon_notes',
      'youtube_url',
    ],
    requiredFields: ['title'],
    sampleRow: [
      'Obey with Humility',
      'Ap. Fred Nyongesa',
      getNairobiToday(),
      'Philippians 2:5-11',
      'Morning Word',
      'Living in Christ-like humility.',
      '1. Mind of Christ 2. Obedience 3. Wisdom',
      '',
    ],
  },
  collections: {
    label: 'Financial Collections (Treasurer)',
    sampleHeaders: [
      'collection_date',
      'category',
      'amount_kes',
      'payment_method',
      'reference',
      'treasurer_responsible',
      'remarks',
    ],
    requiredFields: ['amount_kes'],
    sampleRow: [
      getNairobiToday(),
      'Missions',
      '5000',
      'M-Pesa Paybill',
      'QWE123456',
      'Ministry Treasurer',
      'Sunday missions offering',
    ],
  },
  impact: {
    label: 'Souls Saved & Ministry Impact',
    sampleHeaders: [
      'record_type',
      'title',
      'description',
      'category',
      'record_date',
      'location',
      'count',
      'minister_responsible',
      'follow_up_progress',
    ],
    requiredFields: ['location'],
    sampleRow: [
      'salvation',
      'Kanduyi Market Outreach',
      'New converts prayed with during open-air evangelism.',
      'Outreach & Salvation',
      getNairobiToday(),
      'Kanduyi Outreach',
      '12',
      'Evangelism Team',
      'Discipleship started',
    ],
  },
  leaders: {
    label: 'Leadership Directory',
    sampleHeaders: [
      'full_name',
      'official_position',
      'department',
      'hierarchy_rank',
      'responsibilities',
      'biography',
    ],
    requiredFields: ['full_name', 'official_position'],
    sampleRow: [
      'Elder Grace Wanjiku',
      'Intercessory Leader',
      'Intercessory',
      '6',
      'Morning and midweek prayer coordination.',
      'Faithful prayer intercessor.',
    ],
  },
};

function autoDetectMap(headers: string[], targetFields: string[]): Record<string, string> {
  const norm = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const synonyms: Record<string, string[]> = {
    participant_name: ['participant_name', 'participant', 'full_name', 'name', 'member', 'attendee'],
    church_name: ['church_name', 'church', 'assembly', 'branch', 'fellowship'],
    church_location: ['church_location', 'location', 'town', 'county'],
    phone_number: ['phone_number', 'phone', 'mobile', 'tel', 'contact'],
    meeting_title: ['meeting_title', 'meeting', 'event', 'service', 'conference'],
    attendance_date: ['attendance_date', 'date', 'meeting_date'],
    status: ['status', 'attendance_status', 'present'],
    category: ['category', 'group', 'department'],
    remarks: ['remarks', 'notes', 'comment'],
  };

  const map: Record<string, string> = {};
  for (const field of targetFields) {
    const candidates = [field, ...(synonyms[field] || [])].map(norm);
    const match = headers.find((h) => candidates.includes(norm(h)));
    if (match) map[field] = match;
  }
  return map;
}

export function StudioExcelImport({ onSaved }: { onSaved: (msg: string) => void }) {
  const [target, setTarget] = useState<ImportTarget>('attendance');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [updateExisting, setUpdateExisting] = useState(false);
  const [showInvalidOnly, setShowInvalidOnly] = useState(false);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    inserted: number;
    updated: number;
    duplicateSkipped: number;
    skippedInvalid: number;
    errors: Array<{ row: number; reason: string; label?: string }>;
  } | null>(null);

  const info = TARGET_INFO[target];

  const loadSheet = (wb: XLSX.WorkBook, sheetName: string, activeTarget: ImportTarget) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: '',
      raw: false,
    });
    const headers = json.length > 0 ? Object.keys(json[0]) : [];
    setRows(json);
    setRawHeaders(headers);
    setColumnMap(autoDetectMap(headers, TARGET_INFO[activeTarget].sampleHeaders));
    setImportResult(null);
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([info.sampleHeaders, info.sampleRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, target);
    XLSX.writeFile(wb, `CTGM_${target}_template.xlsx`);
    onSaved(`Downloaded sample Excel template for ${info.label}.`);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        onSaved('Error: Excel workbook has no readable sheet.');
        return;
      }
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      setSelectedSheet(firstSheet);
      setFileName(file.name);
      loadSheet(wb, firstSheet, target);
      onSaved(`Loaded "${file.name}" (${wb.SheetNames.length} sheet(s)). Review columns and rows before importing.`);
    } catch {
      onSaved('Error: Could not parse Excel or CSV file.');
    }
  };

  const readField = (row: Record<string, unknown>, field: string) => {
    const col = columnMap[field] || field;
    return String(row[col] ?? '').trim();
  };

  const rowIssues = useMemo(() => {
    return rows.map((row) => {
      const missing = info.requiredFields.filter((f) => !readField(row, f));
      const problems: string[] = [];
      if (missing.length > 0) problems.push(`Missing ${missing.join(', ')}`);
      if (target === 'attendance') {
        const d = readField(row, 'attendance_date');
        if (d && Number.isNaN(new Date(d).getTime())) problems.push(`Bad date "${d}"`);
        const phone = readField(row, 'phone_number');
        if (phone && phone.replace(/[\s+()-]/g, '').length < 7) problems.push(`Invalid phone "${phone}"`);
      }
      if (target === 'collections') {
        const amt = Number(readField(row, 'amount_kes'));
        if (!Number.isFinite(amt) || amt <= 0) problems.push('Amount must be > 0');
      }
      return problems;
    });
  }, [rows, columnMap, target, info.requiredFields]);

  const invalidCount = rowIssues.filter((p) => p.length > 0).length;

  const updateRowCell = (rowIndex: number, targetField: string, value: string) => {
    const col = columnMap[targetField] || targetField;
    if (!rawHeaders.includes(col)) {
      setRawHeaders((prev) => [...prev, col]);
      setColumnMap((prev) => ({ ...prev, [targetField]: col }));
    }
    setRows((prev) => prev.map((r, i) => (i === rowIndex ? { ...r, [col]: value } : r)));
  };

  const submitImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await fetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target,
          rows,
          columnMap,
          updateExisting,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onSaved(`Error: ${data.error || 'Excel import failed.'}`);
        if (Array.isArray(data.errors)) {
          setImportResult({
            inserted: 0,
            updated: 0,
            duplicateSkipped: 0,
            skippedInvalid: data.errors.length,
            errors: data.errors,
          });
        }
      } else {
        setImportResult({
          inserted: Number(data.inserted || 0),
          updated: Number(data.updated || 0),
          duplicateSkipped: Number(data.duplicateSkipped || 0),
          skippedInvalid: Number(data.skippedInvalid || 0),
          errors: Array.isArray(data.errors) ? data.errors : [],
        });
        setRows([]);
        setFileName('');
        setWorkbook(null);
        onSaved(
          `Excel import complete: ${data.inserted} inserted` +
            (data.updated ? `, ${data.updated} updated` : '') +
            (data.duplicateSkipped ? `, ${data.duplicateSkipped} duplicate skipped` : '') +
            (data.skippedInvalid ? `, ${data.skippedInvalid} invalid skipped.` : '.')
        );
      }
    } finally {
      setImporting(false);
    }
  };

  const displayedIndices = rows
    .map((_, idx) => idx)
    .filter((idx) => (!showInvalidOnly ? true : rowIssues[idx].length > 0))
    .slice(0, 60);

  return (
    <div className="space-y-6 text-xs">
      <div className="ctgm-surface border rounded p-6 space-y-4">
        <div>
          <h2 className="font-serif-editorial text-2xl font-semibold">
            Excel / CSV Attendance &amp; Records Import
          </h2>
          <p className="ctgm-muted mt-1 leading-relaxed">
            Upload Microsoft Excel (<code>.xlsx</code>, <code>.xls</code>) or <code>.csv</code> sheets, select the sheet tab,
            map columns, validate &amp; repair highlighted rows inline before importing, and choose duplicate handling.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block font-medium mb-1">1. Select Destination Section</label>
            <select
              value={target}
              onChange={(e) => {
                const next = e.target.value as ImportTarget;
                setTarget(next);
                setRows([]);
                setFileName('');
                setWorkbook(null);
                setImportResult(null);
              }}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            >
              {(Object.keys(TARGET_INFO) as ImportTarget[]).map((k) => (
                <option key={k} value={k}>
                  {TARGET_INFO[k].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadTemplate}
              className="px-4 py-2 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download Sample Template
            </button>

            <label className="px-4 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Choose Excel / CSV File
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="hidden" />
            </label>
          </div>
        </div>

        {workbook && sheetNames.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block font-medium mb-1">2. Select Excel Sheet Tab ({sheetNames.length} found)</label>
              <select
                value={selectedSheet}
                onChange={(e) => {
                  const s = e.target.value;
                  setSelectedSheet(s);
                  loadSheet(workbook, s, target);
                }}
                className="w-full px-3 py-2 rounded border ctgm-surface"
              >
                {sheetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {target === 'attendance' && (
              <div>
                <label className="block font-medium mb-1">3. Duplicate Record Handling</label>
                <select
                  value={updateExisting ? 'update' : 'skip'}
                  onChange={(e) => setUpdateExisting(e.target.value === 'update')}
                  className="w-full px-3 py-2 rounded border ctgm-surface"
                >
                  <option value="skip">Add New &amp; Skip Matching Duplicates (Default Safe Mode)</option>
                  <option value="update">Add New &amp; Update Matching Existing Attendance Records</option>
                </select>
              </div>
            )}
          </div>
        )}

        <div className="ctgm-surface-alt border rounded p-3">
          <div className="font-semibold mb-1 flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Expected Columns for {info.label}:
          </div>
          <div className="font-mono-data ctgm-muted break-words">{info.sampleHeaders.join(', ')}</div>
        </div>
      </div>

      {/* Column Mapping Panel */}
      {rows.length > 0 && rawHeaders.length > 0 && (
        <div className="ctgm-surface border rounded p-6 space-y-4">
          <h3 className="font-serif-editorial text-xl font-semibold">Column Mapping ({fileName})</h3>
          <p className="ctgm-muted">
            Match your Excel columns to the destination fields below. Required fields are marked with *.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {info.sampleHeaders.map((field) => {
              const req = info.requiredFields.includes(field);
              return (
                <div key={field} className="space-y-1">
                  <label className="block font-semibold">
                    {field} {req ? <span className="text-red-600">*</span> : ''}
                  </label>
                  <select
                    value={columnMap[field] || ''}
                    onChange={(e) => setColumnMap((prev) => ({ ...prev, [field]: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border ctgm-surface"
                  >
                    <option value="">-- Ignore / Default --</option>
                    {rawHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Validation & Inline Editable Preview */}
      {rows.length > 0 && (
        <div className="ctgm-surface border rounded p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif-editorial text-xl font-semibold">
                Preview &amp; Pre-Import Validation ({rows.length} rows)
              </h3>
              <p className="ctgm-muted">
                {invalidCount === 0 ? (
                  <span className="text-emerald-700 font-semibold">
                    All {rows.length} rows passed validation and are ready to import.
                  </span>
                ) : (
                  <span className="text-amber-800 font-semibold">
                    {invalidCount} row(s) have missing/invalid values. Edit cells directly below or remove bad rows before importing.
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {invalidCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowInvalidOnly((v) => !v)}
                  className="px-3 py-2 rounded border ctgm-surface font-semibold cursor-pointer"
                >
                  {showInvalidOnly ? 'Show All Rows' : `Show Invalid Only (${invalidCount})`}
                </button>
              )}
              <button
                type="button"
                disabled={importing}
                onClick={submitImport}
                className="px-5 py-2.5 rounded ctgm-btn-accent font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {importing ? 'Importing to Neon...' : `Import ${rows.length} Rows Now`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Status</th>
                  {info.sampleHeaders.slice(0, 6).map((field) => (
                    <th key={field} className="py-2 pr-2 font-mono-data">
                      {field}
                    </th>
                  ))}
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {displayedIndices.map((idx) => {
                  const row = rows[idx];
                  const problems = rowIssues[idx];
                  return (
                    <tr
                      key={idx}
                      className={`border-b last:border-0 ${problems.length > 0 ? 'bg-amber-50/70' : ''}`}
                      style={{ borderColor: 'var(--ctgm-border)' }}
                    >
                      <td className="py-1.5 pr-2 font-mono-data">{idx + 1}</td>
                      <td className="py-1.5 pr-2 min-w-[130px]">
                        {problems.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {problems[0]}
                          </span>
                        )}
                      </td>
                      {info.sampleHeaders.slice(0, 6).map((field) => (
                        <td key={field} className="py-1.5 pr-2 min-w-[120px]">
                          <input
                            type="text"
                            value={readField(row, field)}
                            onChange={(e) => updateRowCell(idx, field, e.target.value)}
                            className="w-full px-2 py-1 rounded border ctgm-surface text-xs"
                          />
                        </td>
                      ))}
                      <td className="py-1.5">
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                          title="Remove row from import"
                          className="text-red-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > 60 && !showInvalidOnly && (
            <p className="ctgm-muted">
              Showing first 60 rows in preview table; all {rows.length} rows will be processed on import.
            </p>
          )}
        </div>
      )}

      {/* Detailed Summary & Error Report */}
      {importResult && (
        <div className="ctgm-surface border rounded p-6 space-y-4">
          <h3 className="font-serif-editorial text-xl font-semibold">Import Summary Report</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="ctgm-surface-alt border rounded p-3">
              <div className="ctgm-muted">Inserted</div>
              <div className="font-mono-data text-lg font-semibold text-emerald-700">{importResult.inserted}</div>
            </div>
            <div className="ctgm-surface-alt border rounded p-3">
              <div className="ctgm-muted">Updated Existing</div>
              <div className="font-mono-data text-lg font-semibold text-blue-700">{importResult.updated}</div>
            </div>
            <div className="ctgm-surface-alt border rounded p-3">
              <div className="ctgm-muted">Duplicates Skipped</div>
              <div className="font-mono-data text-lg font-semibold">{importResult.duplicateSkipped}</div>
            </div>
            <div className="ctgm-surface-alt border rounded p-3">
              <div className="ctgm-muted">Invalid Rejected</div>
              <div className="font-mono-data text-lg font-semibold text-amber-800">{importResult.skippedInvalid}</div>
            </div>
          </div>

          {importResult.errors.length > 0 && (
            <div className="border rounded p-3 space-y-1 max-h-48 overflow-y-auto bg-amber-50/50">
              <div className="font-semibold text-amber-900">Rejected Row Details:</div>
              {importResult.errors.map((err, i) => (
                <div key={i} className="text-[11px] font-mono-data text-amber-900">
                  Row {err.row} {err.label ? `(${err.label})` : ''}: {err.reason}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
