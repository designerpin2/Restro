import * as XLSX from 'xlsx';
import type { CreateManualLeadInput } from '../hooks/useOnboarding';
import type { OnboardingLeadSource } from '../types/order';
import {
  getUpiIdError,
  isValidIndianMobile,
  normalizeIndianPhoneInput,
  normalizeUpiId,
} from './validation';

export const LEAD_BULK_REQUIRED_COLUMNS = [
  'restaurantName',
  'city',
  'ownerName',
  'phone',
  'email',
] as const;

export const LEAD_BULK_OPTIONAL_COLUMNS = [
  'configuredAdminEmail',
  'serviceLayout',
  'tables',
  'source',
  'assignedTo',
  'followUpDate',
  'upiId',
  'upiPayeeName',
  'internalNotes',
] as const;

export const LEAD_BULK_ALL_COLUMNS = [
  ...LEAD_BULK_REQUIRED_COLUMNS,
  ...LEAD_BULK_OPTIONAL_COLUMNS,
] as const;

const VALID_SOURCES: OnboardingLeadSource[] = ['homepage_form', 'telecaller', 'manual'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type LeadBulkParseResult =
  | {
      ok: true;
      leads: CreateManualLeadInput[];
      fileName: string;
    }
  | {
      ok: false;
      message: 'Try again.';
      details: string[];
    };

/**
 * Generates and triggers download of the official KasaQR Bulk Lead Upload Excel (.xlsx) template.
 */
export function downloadSampleLeadsExcel(): void {
  const sampleRows = [
    {
      restaurantName: 'Pandit Dhaba',
      city: 'Nangloi, Delhi',
      ownerName: 'Rajesh Sharma',
      phone: '9876543210',
      email: 'panditdhaba@gmail.com',
      configuredAdminEmail: 'panditdhaba@gmail.com',
      serviceLayout: 'Cafe & Tables',
      tables: '14 tables',
      source: 'telecaller',
      assignedTo: 'Ankit',
      followUpDate: '2026-05-05',
      upiId: 'panditdhaba@okaxis',
      upiPayeeName: 'Pandit Dhaba',
      internalNotes: 'Interested in 0% commission QR menu + direct UPI.',
    },
    {
      restaurantName: 'Chai Sutta Corner',
      city: 'Rohini Sector 11, Delhi',
      ownerName: 'Vikram Verma',
      phone: '9811223344',
      email: 'chaisuttacorner@gmail.com',
      configuredAdminEmail: 'chaisuttacorner@gmail.com',
      serviceLayout: 'Counter / QSR',
      tables: '8 tables',
      source: 'telecaller',
      assignedTo: 'Priya',
      followUpDate: '2026-05-06',
      upiId: '',
      upiPayeeName: '',
      internalNotes: 'Requested printed QR tent cards after menu setup.',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...LEAD_BULK_ALL_COLUMNS],
  });

  worksheet['!cols'] = [
    { wch: 24 },
    { wch: 22 },
    { wch: 20 },
    { wch: 15 },
    { wch: 28 },
    { wch: 28 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 24 },
    { wch: 22 },
    { wch: 36 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads');
  XLSX.writeFile(workbook, 'kasaqr-leads-sample.xlsx');
}

function normalizeHeaderKey(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/[\s_-]+/g, '')
    .toLowerCase();
}

const CANONICAL_HEADER_MAP: Record<string, (typeof LEAD_BULK_ALL_COLUMNS)[number]> = {
  restaurantname: 'restaurantName',
  cafe: 'restaurantName',
  cafename: 'restaurantName',
  outletname: 'restaurantName',
  city: 'city',
  location: 'city',
  ownername: 'ownerName',
  owner: 'ownerName',
  phone: 'phone',
  mobile: 'phone',
  phonenumber: 'phone',
  mobilenumber: 'phone',
  email: 'email',
  owneremail: 'email',
  configuredadminemail: 'configuredAdminEmail',
  adminemail: 'configuredAdminEmail',
  servicelayout: 'serviceLayout',
  layout: 'serviceLayout',
  tables: 'tables',
  source: 'source',
  assignedto: 'assignedTo',
  telecaller: 'assignedTo',
  followupdate: 'followUpDate',
  upiid: 'upiId',
  vpa: 'upiId',
  upipayeename: 'upiPayeeName',
  payeename: 'upiPayeeName',
  internalnotes: 'internalNotes',
  notes: 'internalNotes',
};

/**
 * Strictly validates an uploaded .xlsx, .xls, or .csv leads file against the KasaQR template.
 * Rejects malformed files, missing required columns, empty sheets, or invalid phone/email/UPI rows
 * with the required "Try again." message.
 */
export async function parseAndValidateLeadsSpreadsheet(file: File): Promise<LeadBulkParseResult> {
  const lowerName = file.name.toLowerCase();
  if (
    !lowerName.endsWith('.xlsx') &&
    !lowerName.endsWith('.xls') &&
    !lowerName.endsWith('.csv')
  ) {
    return {
      ok: false,
      message: 'Try again.',
      details: ['Unsupported file type. Please upload an .xlsx, .xls, or .csv sheet matching the sample template.'],
    };
  }

  let workbook: XLSX.WorkBook;
  try {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
  } catch {
    return {
      ok: false,
      message: 'Try again.',
      details: ['Could not read spreadsheet file. Download the sample Excel sheet and re-upload.'],
    };
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      ok: false,
      message: 'Try again.',
      details: ['The uploaded workbook contains no sheets.'],
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!Array.isArray(rawMatrix) || rawMatrix.length < 2) {
    return {
      ok: false,
      message: 'Try again.',
      details: ['Spreadsheet must include a header row and at least 1 lead row.'],
    };
  }

  const headerRow = rawMatrix[0];
  if (!Array.isArray(headerRow) || headerRow.length === 0) {
    return {
      ok: false,
      message: 'Try again.',
      details: ['Missing column header row in row 1.'],
    };
  }

  const columnIndexes = new Map<(typeof LEAD_BULK_ALL_COLUMNS)[number], number>();
  const unknownHeaders: string[] = [];

  headerRow.forEach((cell, idx) => {
    const rawStr = String(cell ?? '').trim();
    if (!rawStr) return;
    const normalized = normalizeHeaderKey(rawStr);
    const canonical = CANONICAL_HEADER_MAP[normalized];
    if (canonical) {
      if (!columnIndexes.has(canonical)) {
        columnIndexes.set(canonical, idx);
      }
    } else {
      unknownHeaders.push(rawStr);
    }
  });

  const missingRequired = LEAD_BULK_REQUIRED_COLUMNS.filter((col) => !columnIndexes.has(col));
  if (missingRequired.length > 0) {
    return {
      ok: false,
      message: 'Try again.',
      details: [
        `Missing required column(s): ${missingRequired.join(', ')}. Download the sample Excel sheet to see the exact format.`,
      ],
    };
  }

  if (unknownHeaders.length > 0 && columnIndexes.size < LEAD_BULK_REQUIRED_COLUMNS.length) {
    return {
      ok: false,
      message: 'Try again.',
      details: ['Column headers do not match the KasaQR sample Excel sheet.'],
    };
  }

  const parsedLeads: CreateManualLeadInput[] = [];
  const rowErrors: string[] = [];

  for (let rowIdx = 1; rowIdx < rawMatrix.length; rowIdx += 1) {
    const row = rawMatrix[rowIdx];
    if (!Array.isArray(row)) continue;

    const getCell = (col: (typeof LEAD_BULK_ALL_COLUMNS)[number]): string => {
      const idx = columnIndexes.get(col);
      if (idx === undefined) return '';
      const val = row[idx];
      if (val === null || val === undefined) return '';
      return String(val).trim();
    };

    const isBlankRow = LEAD_BULK_ALL_COLUMNS.every((col) => !getCell(col));
    if (isBlankRow) continue;

    const excelRowNum = rowIdx + 1;
    const restaurantName = getCell('restaurantName');
    const city = getCell('city');
    const ownerName = getCell('ownerName');
    const rawPhone = getCell('phone');
    const cleanPhone = normalizeIndianPhoneInput(rawPhone);
    const email = getCell('email').toLowerCase();
    const configuredAdminEmail = (getCell('configuredAdminEmail') || email).toLowerCase();
    const serviceLayout = getCell('serviceLayout') || 'Cafe & Tables';
    const tables = getCell('tables');
    const rawSource = getCell('source').toLowerCase();
    const source: OnboardingLeadSource = VALID_SOURCES.includes(rawSource as OnboardingLeadSource)
      ? (rawSource as OnboardingLeadSource)
      : 'telecaller';
    const assignedTo = getCell('assignedTo');
    const followUpDate = getCell('followUpDate');
    const rawUpiId = getCell('upiId');
    const upiId = rawUpiId ? normalizeUpiId(rawUpiId) : '';
    const upiPayeeName = getCell('upiPayeeName');
    const internalNotes = getCell('internalNotes');

    if (restaurantName.length < 2) {
      rowErrors.push(`Row ${excelRowNum}: restaurantName must be at least 2 characters.`);
    }
    if (ownerName.length < 2) {
      rowErrors.push(`Row ${excelRowNum}: ownerName must be at least 2 characters.`);
    }
    if (!isValidIndianMobile(cleanPhone)) {
      rowErrors.push(`Row ${excelRowNum}: phone "${rawPhone || '(empty)'}" must be a valid 10-digit Indian mobile starting with 6-9.`);
    }
    if (email && !EMAIL_REGEX.test(email)) {
      rowErrors.push(`Row ${excelRowNum}: email "${email}" is not a valid email address.`);
    }
    if (configuredAdminEmail && !EMAIL_REGEX.test(configuredAdminEmail)) {
      rowErrors.push(`Row ${excelRowNum}: configuredAdminEmail "${configuredAdminEmail}" is invalid.`);
    }
    if (rawSource && !VALID_SOURCES.includes(rawSource as OnboardingLeadSource)) {
      rowErrors.push(`Row ${excelRowNum}: source "${rawSource}" must be telecaller, manual, or homepage_form.`);
    }
    if (upiId) {
      const upiErr = getUpiIdError(upiId);
      if (upiErr) {
        rowErrors.push(`Row ${excelRowNum}: upiId "${rawUpiId}" is invalid.`);
      }
    }

    parsedLeads.push({
      restaurantName,
      city,
      ownerName,
      phone: cleanPhone,
      email,
      configuredAdminEmail,
      serviceLayout,
      tables,
      source,
      assignedTo,
      followUpDate,
      upiId,
      upiPayeeName,
      internalNotes,
    });
  }

  if (parsedLeads.length === 0) {
    return {
      ok: false,
      message: 'Try again.',
      details: ['No data rows found in the uploaded sheet.'],
    };
  }

  if (parsedLeads.length > 200) {
    return {
      ok: false,
      message: 'Try again.',
      details: ['Maximum 200 leads can be uploaded per file. Please split your sheet and upload again.'],
    };
  }

  if (rowErrors.length > 0) {
    return {
      ok: false,
      message: 'Try again.',
      details: rowErrors.slice(0, 6),
    };
  }

  return {
    ok: true,
    leads: parsedLeads,
    fileName: file.name,
  };
}
