'use client';

import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';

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
  { label: string; sampleHeaders: string[]; sampleRow: string[] }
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
    sampleRow: [
      'John Doe',
      'CTGM Central Assembly',
      'Bungoma',
      '0700000000',
      'Sunday Fellowship',
      new Date().toISOString().slice(0, 10),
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
    ],
    sampleRow: [
      'Psalms',
      '119:105',
      'KJV',
      new Date().toISOString().slice(0, 10),
      'Thy word is a lamp unto my feet, and a light unto my path.',
      'Walk daily in the light of the Word.',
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
    sampleRow: [
      'Global Mission Conference',
      'Walk with God',
      new Date().toISOString().slice(0, 10),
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
    sampleRow: [
      'Obey with Humility',
      'Ap. Fred Nyongesa',
      new Date().toISOString().slice(0, 10),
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
    sampleRow: [
      new Date().toISOString().slice(0, 10),
      'Missions',
      '5000',
      'M-Pesa Paybill',
      'QWE123456',
      'Ministry Treasurer',
      'Sunday missions offering',
    ],
  },
  impact: {
    label: 'Souls Saved & Baptisms',
    sampleHeaders: [
      'record_type',
      'record_date',
      'location',
      'count',
      'minister_responsible',
      'follow_up_progress',
    ],
    sampleRow: [
      'salvation',
      new Date().toISOString().slice(0, 10),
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

export function StudioExcelImport({ onSaved }: { onSaved: (msg: string) => void }) {
  const [target, setTarget] = useState<ImportTarget>('attendance');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);

  const downloadTemplate = () => {
    const info = TARGET_INFO[target];
    const ws = XLSX.utils.aoa_to_sheet([info.sampleHeaders, info.sampleRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, target);
    XLSX.writeFile(wb, `CTGM_${target}_template.xlsx`);
    onSaved(`Downloaded sample Excel template for ${info.label}.`);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        onSaved('Error: Excel workbook has no readable sheet.');
        return;
      }
      const ws = wb.Sheets[firstSheet];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
        defval: '',
        raw: false,
      });
      setRows(json);
      setFileName(file.name);
      onSaved(`Loaded ${json.length} rows from "${file.name}". Review preview and click Import Now.`);
    } catch {
      onSaved('Error: Could not parse Excel or CSV file.');
    }
  };

  const submitImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, rows }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onSaved(`Error: ${data.error || 'Excel import failed.'}`);
      } else {
        setRows([]);
        setFileName('');
        onSaved(
          `Excel import complete: ${data.inserted} rows inserted` +
            (data.duplicateSkipped ? `, ${data.duplicateSkipped} duplicate attendance skipped` : '') +
            (data.skippedInvalid ? `, ${data.skippedInvalid} empty/invalid rows skipped.` : '.')
        );
      }
    } finally {
      setImporting(false);
    }
  };

  const headers = rows.length > 0 ? Object.keys(rows[0]).slice(0, 8) : [];

  return (
    <div className="space-y-6 text-xs">
      <div className="ctgm-surface border rounded p-6 space-y-4">
        <div>
          <h2 className="font-serif-editorial text-2xl font-semibold">
            Bulk Excel / CSV Sheet Import (Add-Only Records)
          </h2>
          <p className="ctgm-muted mt-1 leading-relaxed">
            Leaders can key in new attendance lists, daily scriptures, sermons, events, souls saved, or financial records using Microsoft Excel (<code>.xlsx</code>, <code>.xls</code>) or <code>.csv</code> sheets. Existing portal records remain protected from modification.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block font-medium mb-1">1. Select Destination Section</label>
            <select
              value={target}
              onChange={(e) => {
                setTarget(e.target.value as ImportTarget);
                setRows([]);
                setFileName('');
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
              <Download className="w-3.5 h-3.5" /> Download Sample Excel Template
            </button>

            <label className="px-4 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Choose Excel / CSV File
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="ctgm-surface-alt border rounded p-3">
          <div className="font-semibold mb-1 flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Expected Columns for {TARGET_INFO[target].label}:
          </div>
          <div className="font-mono-data ctgm-muted break-words">
            {TARGET_INFO[target].sampleHeaders.join(', ')}
          </div>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="ctgm-surface border rounded p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif-editorial text-xl font-semibold">
                Preview: {fileName} ({rows.length} rows)
              </h3>
              <p className="ctgm-muted">Showing up to the first 12 rows before saving.</p>
            </div>
            <button
              type="button"
              disabled={importing}
              onClick={submitImport}
              className="px-5 py-2.5 rounded ctgm-btn-accent font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
            >
              {importing ? 'Importing...' : `Import ${rows.length} Rows Now`}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                  <th className="py-2 pr-3">#</th>
                  {headers.map((h) => (
                    <th key={h} className="py-2 pr-3 font-mono-data">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 12).map((row, idx) => (
                  <tr key={idx} className="border-b last:border-0" style={{ borderColor: 'var(--ctgm-border)' }}>
                    <td className="py-2 pr-3 font-mono-data">{idx + 1}</td>
                    {headers.map((h) => (
                      <td key={h} className="py-2 pr-3 max-w-[200px] truncate">
                        {String(row[h] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
