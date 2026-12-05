'use client';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { AttendanceRecord, FinancialCollection, FinancialExpenditure, OrganizationSettings } from './types';

export function exportAttendancePdf(params: {
  org: OrganizationSettings;
  records: AttendanceRecord[];
  meetingTitle?: string;
  churchName?: string;
  dateLabel?: string;
  includePhones?: boolean; // ONLY true for authorized editors, NEVER for public downloads
  printableSignSheet?: boolean;
}) {
  const doc = new jsPDF({ orientation: params.includePhones ? 'landscape' : 'portrait' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(params.org.name, 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    params.printableSignSheet ? 'Official Attendance & Signature Sheet' : 'Attendance Register Report',
    14,
    25
  );
  doc.text(
    `Meeting: ${params.meetingTitle || 'All Recorded Meetings'}   |   Church: ${params.churchName || 'All Churches'}   |   Date: ${params.dateLabel || new Date().toISOString().slice(0, 10)}`,
    14,
    31
  );

  const head = params.printableSignSheet
    ? [['#', 'Participant Name', 'Church Name', 'Category', 'Date', 'Status', 'Signature']]
    : params.includePhones
    ? [['#', 'Participant Name', 'Church Name', 'Phone (Admin)', 'Event / Meeting', 'Date', 'Status']]
    : [['#', 'Participant Name', 'Church Name', 'Event / Meeting', 'Date', 'Status']];

  const body = params.records.map((r, i) => {
    if (params.printableSignSheet) {
      return [
        String(i + 1),
        r.participant_name,
        r.church_name,
        r.category,
        r.attendance_date,
        r.status,
        '',
      ];
    }
    if (params.includePhones) {
      return [
        String(i + 1),
        r.participant_name,
        r.church_name,
        r.phone_number || '—',
        r.meeting_title,
        r.attendance_date,
        r.status,
      ];
    }
    return [
      String(i + 1),
      r.participant_name,
      r.church_name,
      r.meeting_title,
      r.attendance_date,
      r.status,
    ];
  });

  autoTable(doc, {
    startY: 36,
    head,
    body,
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [30, 41, 59] },
  });

  doc.save(`ctgm-attendance-${params.dateLabel || 'report'}.pdf`);
}

export function exportAttendanceExcel(records: AttendanceRecord[], includePhones = false) {
  const rows = records.map((r, idx) => {
    const base: Record<string, string | number> = {
      'S/No': idx + 1,
      'Participant Name': r.participant_name,
      'Church Name': r.church_name,
      'Church Location': r.church_location || '',
      'Meeting / Event': r.meeting_title,
      'Attendance Date': r.attendance_date,
      Category: r.category,
      Status: r.status,
      Remarks: r.remarks || '',
    };
    if (includePhones) {
      base['Phone (Private)'] = r.phone_number || '';
    }
    return base;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
  XLSX.writeFile(wb, `ctgm-attendance-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportFinancialReportPdf(params: {
  org: OrganizationSettings;
  collections: FinancialCollection[];
  expenditures: FinancialExpenditure[];
}) {
  const doc = new jsPDF();
  const totalIn = params.collections.reduce((s, c) => s + Number(c.amount_kes), 0);
  const totalOut = params.expenditures.reduce((s, e) => s + Number(e.amount_kes), 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(params.org.name, 14, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Financial Stewardship Report | Generated: ${new Date().toISOString().slice(0, 10)}`,
    14,
    25
  );
  doc.text(
    `Collected: KES ${totalIn.toLocaleString()}   |   Expended: KES ${totalOut.toLocaleString()}   |   Balance: KES ${(totalIn - totalOut).toLocaleString()}`,
    14,
    31
  );

  autoTable(doc, {
    startY: 37,
    head: [['Date', 'Category', 'Method', 'Reference', 'Amount (KES)']],
    body: params.collections.map((c) => [
      c.collection_date,
      c.category,
      c.payment_method,
      c.reference,
      Number(c.amount_kes).toLocaleString(),
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [30, 41, 59] },
  });

  const nextY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120) + 10;
  autoTable(doc, {
    startY: nextY,
    head: [['Date', 'Purpose', 'Supplier / Recipient', 'Responsible', 'Amount (KES)']],
    body: params.expenditures.map((e) => [
      e.expenditure_date,
      e.purpose,
      e.recipient_supplier,
      e.responsible_person,
      Number(e.amount_kes).toLocaleString(),
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [139, 111, 62] },
  });

  doc.save(`ctgm-financial-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportFinancialExcel(
  collections: FinancialCollection[],
  expenditures: FinancialExpenditure[]
) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(collections), 'Collections');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expenditures), 'Expenditures');
  XLSX.writeFile(wb, `ctgm-financials-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
