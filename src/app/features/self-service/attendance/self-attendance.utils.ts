import { AttendanceRecord } from '../../../core/services/attendance.service';
import { LeaveRequest } from '../../../core/services/leave.service';

export type SelfAttendanceStatusKey =
  | 'present'
  | 'absent'
  | 'late'
  | 'half_day'
  | 'first_half'
  | 'second_half'
  | 'leave'
  | 'holiday'
  | 'weekend'
  | 'pending'
  | 'upcoming'
  | 'unmarked';

export interface SelfAttendanceDayMeta {
  iso: string;
  date: Date;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  statusKey: SelfAttendanceStatusKey;
  statusLabel: string;
  shortLabel: string;
  tileClass: string;
  dotClass: string;
  badgeBgClass: string;
  textColorClass: string;
  hasUndertime: boolean;
  record: AttendanceRecord | null;
  leave: LeaveRequest | null;
  holidayName: string | null;
}

export interface SelfAttendanceStatusStyle {
  label: string;
  tileClass: string;
  dotClass: string;
  badgeBgClass: string;
  textColorClass: string;
}

export const SELF_ATTENDANCE_STATUS_STYLES: Record<SelfAttendanceStatusKey, SelfAttendanceStatusStyle> = {
  present: {
    label: 'Present',
    tileClass: 'bg-emerald-500 text-white border-emerald-600/30 hover:bg-emerald-600',
    dotClass: 'bg-emerald-500',
    badgeBgClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    textColorClass: 'text-emerald-600',
  },
  absent: {
    label: 'Absent',
    tileClass: 'bg-rose-500 text-white border-rose-600/30 hover:bg-rose-600',
    dotClass: 'bg-rose-500',
    badgeBgClass: 'bg-rose-100 text-rose-800 border-rose-200',
    textColorClass: 'text-rose-600',
  },
  late: {
    label: 'Late',
    tileClass: 'bg-amber-400 text-amber-950 border-amber-500/40 hover:bg-amber-500',
    dotClass: 'bg-amber-500',
    badgeBgClass: 'bg-amber-100 text-amber-800 border-amber-200',
    textColorClass: 'text-amber-600',
  },
  half_day: {
    label: 'Half Day',
    tileClass: 'text-white border-emerald-600/30 hover:brightness-95',
    dotClass: 'bg-orange-500',
    badgeBgClass: 'bg-orange-100 text-orange-800 border-orange-200',
    textColorClass: 'text-orange-600',
  },
  first_half: {
    label: 'First Half Leave',
    tileClass: 'text-white border-violet-600/30 hover:brightness-95',
    dotClass: 'bg-violet-500',
    badgeBgClass: 'bg-violet-100 text-violet-800 border-violet-200',
    textColorClass: 'text-violet-600',
  },
  second_half: {
    label: 'Second Half Leave',
    tileClass: 'text-white border-emerald-600/30 hover:brightness-95',
    dotClass: 'bg-emerald-500',
    badgeBgClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    textColorClass: 'text-indigo-600',
  },
  leave: {
    label: 'Leave',
    tileClass: 'bg-violet-500 text-white border-violet-600/30 hover:bg-violet-600',
    dotClass: 'bg-violet-500',
    badgeBgClass: 'bg-violet-100 text-violet-800 border-violet-200',
    textColorClass: 'text-violet-600',
  },
  holiday: {
    label: 'Holiday',
    tileClass: 'bg-sky-500 text-white border-sky-600/30 hover:bg-sky-600',
    dotClass: 'bg-sky-500',
    badgeBgClass: 'bg-sky-100 text-sky-800 border-sky-200',
    textColorClass: 'text-sky-600',
  },
  weekend: {
    label: 'Weekly Off',
    tileClass: 'bg-slate-200 text-slate-700 border-slate-300/70 hover:bg-slate-300',
    dotClass: 'bg-slate-400',
    badgeBgClass: 'bg-slate-100 text-slate-700 border-slate-200',
    textColorClass: 'text-slate-600',
  },
  pending: {
    label: 'Pending',
    tileClass: 'bg-amber-200 text-amber-900 border-amber-300 hover:bg-amber-300',
    dotClass: 'bg-orange-400',
    badgeBgClass: 'bg-amber-50 text-amber-700 border-amber-200',
    textColorClass: 'text-amber-600',
  },
  upcoming: {
    label: 'Upcoming',
    tileClass: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
    dotClass: 'bg-slate-200',
    badgeBgClass: 'bg-slate-50 text-slate-500 border-slate-200',
    textColorClass: 'text-slate-500',
  },
  unmarked: {
    label: 'No Record',
    tileClass: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
    dotClass: 'bg-slate-200',
    badgeBgClass: 'bg-slate-50 text-slate-600 border-slate-200',
    textColorClass: 'text-slate-500',
  },
};

export const SELF_ATTENDANCE_LEGEND: Array<{ key: SelfAttendanceStatusKey; label: string; dotClass: string; splitStyle?: string }> = [
  { key: 'present', label: 'Present', dotClass: 'bg-emerald-500' },
  { key: 'absent', label: 'Absent', dotClass: 'bg-rose-500' },
  { key: 'late', label: 'Late', dotClass: 'bg-amber-400' },
  { key: 'first_half', label: 'First Half', dotClass: 'bg-violet-500', splitStyle: 'linear-gradient(to right, #8b5cf6 50%, #10b981 50%)' },
  { key: 'second_half', label: 'Second Half', dotClass: 'bg-emerald-500', splitStyle: 'linear-gradient(to right, #10b981 50%, #8b5cf6 50%)' },
  { key: 'leave', label: 'Leave', dotClass: 'bg-violet-500' },
  { key: 'holiday', label: 'Holiday', dotClass: 'bg-sky-500' },
  { key: 'weekend', label: 'Weekly Off', dotClass: 'bg-slate-400' },
  { key: 'pending', label: 'Undertime Dot', dotClass: 'bg-rose-600' },
];

export function getSplitTileStyle(statusKey: SelfAttendanceStatusKey): Record<string, string> | null {
  switch (statusKey) {
    case 'first_half':
      return {
        background: 'linear-gradient(to right, #8b5cf6 0%, #8b5cf6 49%, #ffffff 49%, #ffffff 51%, #10b981 51%, #10b981 100%)',
      };
    case 'second_half':
      return {
        background: 'linear-gradient(to right, #10b981 0%, #10b981 49%, #ffffff 49%, #ffffff 51%, #8b5cf6 51%, #8b5cf6 100%)',
      };
    default:
      return null;
  }
}

export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function tryParseIsoDate(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  const direct = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (direct) return direct[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return toLocalIsoDate(parsed);
}

export function formatLongDate(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return '';
  const date = typeof isoOrDate === 'string'
    ? (() => {
        const iso = tryParseIsoDate(isoOrDate);
        if (!iso) return new Date(isoOrDate);
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d);
      })()
    : isoOrDate;
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function formatShortDateHeader(date: Date = new Date()): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatHoursMinutes(hours?: number | null): string {
  const numeric = Number(hours ?? 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return '00h 00m';
  const totalMinutes = Math.round(numeric * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export function formatDecimalHours(hours?: number | null): string {
  const numeric = Number(hours ?? 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return '0.00 hrs';
  return `${numeric.toFixed(2)} hrs`;
}

export function formatMinutesToLabel(minutes?: number | null): string {
  const total = Math.max(0, Math.round(Number(minutes ?? 0)));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export function parseTimeToMinutes(value?: string | null): number | null {
  if (!value) return null;
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function toTimeInputValue(value?: string | null): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  const timeOnly = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (timeOnly) {
    return `${timeOnly[1].padStart(2, '0')}:${timeOnly[2]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  return `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
}

export function openCoordinatesInGoogleMaps(lat?: number | null, lng?: number | null, address?: string | null): void {
  if (lat !== null && lat !== undefined && lng !== null && lng !== undefined && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (Number(lat) !== 0 || Number(lng) !== 0)) {
    window.open(`https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`, '_blank', 'noopener,noreferrer');
    return;
  }
  if (address && address.trim()) {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`, '_blank', 'noopener,noreferrer');
  }
}

export function extractCheckInOutPhotos(record: AttendanceRecord | null): { inPhoto: string | null; outPhoto: string | null } {
  if (!record) return { inPhoto: null, outPhoto: null };
  let parsedDevice: any = null;
  if (record.device_info) {
    try {
      parsedDevice = typeof record.device_info === 'string' ? JSON.parse(record.device_info) : record.device_info;
    } catch {
      parsedDevice = null;
    }
  }
  const inPhoto = record.check_in_photo || parsedDevice?.checkInPhoto || parsedDevice?.check_in_photo || (!record.check_out ? record.selfie_url : null) || null;
  const outPhoto = record.check_out_photo || parsedDevice?.checkOutPhoto || parsedDevice?.check_out_photo || null;
  return { inPhoto, outPhoto };
}

export function parseFaceMatchNumber(record: AttendanceRecord | null): number | null {
  if (!record) return null;
  const raw = record.face_match_percentage || record.biometric_ref;
  if (!raw) return null;
  const match = String(raw).match(/(\d+(?:\.\d+)?)\s*%?/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 && num <= 100 ? Math.round(num) : null;
}

export function resolveDayStatus(params: {
  date: Date;
  record: AttendanceRecord | null;
  leave: LeaveRequest | null;
  holidayName: string | null;
  todayIso: string;
}): SelfAttendanceStatusKey {
  const { date, record, leave, holidayName, todayIso } = params;
  const iso = toLocalIsoDate(date);
  const isFuture = iso > todayIso;

  if (holidayName) return 'holiday';

  if (leave && String(leave.status || '').toLowerCase() === 'approved') {
    const duration = String((leave as any).durationType || (leave as any).duration_type || '').toLowerCase();
    const session = String((leave as any).halfDaySession || (leave as any).half_day_session || '').toLowerCase();
    if (duration === 'half_day') {
      if (session === 'first_half') return 'first_half';
      if (session === 'second_half') return 'second_half';
      const checkInHour = record?.check_in ? new Date(record.check_in).getHours() : NaN;
      return Number.isFinite(checkInHour) && checkInHour < 13 ? 'second_half' : 'first_half';
    }
    return 'leave';
  }

  if (record) {
    const rawStatus = String(record.status || '').toLowerCase();
    if (rawStatus === 'holiday') return 'holiday';
    if (rawStatus === 'weekend') return 'weekend';
    if (rawStatus === 'on_leave') return 'leave';
    if (rawStatus === 'half_day' || record.is_half_day) {
      const lowerNotes = String(record.notes || '').toLowerCase();
      if (lowerNotes.includes('first_half') || lowerNotes.includes('first half')) return 'first_half';
      if (lowerNotes.includes('second_half') || lowerNotes.includes('second half')) return 'second_half';
      const checkInHour = record.check_in ? new Date(record.check_in).getHours() : NaN;
      return Number.isFinite(checkInHour) && checkInHour < 13 ? 'second_half' : 'first_half';
    }
    if (rawStatus === 'absent') return 'absent';
    if (rawStatus === 'late' || record.is_late) return 'late';
    if (rawStatus === 'present') return 'present';
    if (record.check_in && !record.check_out && iso === todayIso) return 'pending';
    return 'present';
  }

  const dayOfWeek = date.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) return 'weekend';
  if (isFuture) return 'upcoming';
  if (iso === todayIso) return 'pending';
  return 'unmarked';
}

export function buildMonthCalendarCells(params: {
  monthCursor: Date;
  records: AttendanceRecord[];
  leaves: LeaveRequest[];
  holidays: Map<string, string>;
}): SelfAttendanceDayMeta[] {
  const { monthCursor, records, leaves, holidays } = params;
  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const todayIso = toLocalIsoDate(new Date());

  const recordMap = new Map<string, AttendanceRecord>();
  for (const rec of records) {
    const iso = tryParseIsoDate(rec.date);
    if (iso) recordMap.set(iso, rec);
  }

  const leaveMap = new Map<string, LeaveRequest>();
  for (const leave of leaves) {
    if (String(leave.status || '').toLowerCase() !== 'approved') continue;
    const startIso = tryParseIsoDate(leave.startDate);
    const endIso = tryParseIsoDate(leave.endDate) || startIso;
    if (!startIso || !endIso) continue;
    const [sy, sm, sd] = startIso.split('-').map(Number);
    const [ey, em, ed] = endIso.split('-').map(Number);
    const cur = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    let guard = 0;
    while (cur <= end && guard < 62) {
      leaveMap.set(toLocalIsoDate(cur), leave);
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
  }

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const leadingBlanks = firstDay.getDay();
  const cells: SelfAttendanceDayMeta[] = [];

  for (let i = leadingBlanks; i > 0; i--) {
    const date = new Date(year, month, 1 - i);
    const iso = toLocalIsoDate(date);
    const style = SELF_ATTENDANCE_STATUS_STYLES.unmarked;
    cells.push({
      iso,
      date,
      dayNumber: date.getDate(),
      inCurrentMonth: false,
      isToday: false,
      isFuture: iso > todayIso,
      statusKey: 'unmarked',
      statusLabel: '',
      shortLabel: '',
      tileClass: '',
      dotClass: '',
      badgeBgClass: style.badgeBgClass,
      textColorClass: style.textColorClass,
      hasUndertime: false,
      record: null,
      leave: null,
      holidayName: null,
    });
  }

  for (let d = 1; d <= lastDay.getDate(); d++) {
    const date = new Date(year, month, d);
    const iso = toLocalIsoDate(date);
    const record = recordMap.get(iso) ?? null;
    const leave = leaveMap.get(iso) ?? null;
    const holidayName = holidays.get(iso) ?? null;
    const statusKey = resolveDayStatus({ date, record, leave, holidayName, todayIso });
    const style = SELF_ATTENDANCE_STATUS_STYLES[statusKey];
    const hasUndertime = Boolean(record && Number(record.undertime_hours ?? 0) > 0 && statusKey !== 'absent');

    cells.push({
      iso,
      date,
      dayNumber: d,
      inCurrentMonth: true,
      isToday: iso === todayIso,
      isFuture: iso > todayIso,
      statusKey,
      statusLabel: holidayName ? `Holiday · ${holidayName}` : style.label,
      shortLabel: style.label,
      tileClass: style.tileClass,
      dotClass: style.dotClass,
      badgeBgClass: style.badgeBgClass,
      textColorClass: style.textColorClass,
      hasUndertime,
      record,
      leave,
      holidayName,
    });
  }

  return cells;
}

export function exportRecordsToCsv(records: AttendanceRecord[], filename: string): void {
  const headers = ['Date', 'Shift', 'Status', 'Time In', 'Time Out', 'Work Hours', 'Overtime (hrs)', 'Undertime (hrs)', 'Late', 'Location', 'Face Match'];
  const escapeCsv = (value: unknown): string => {
    const str = String(value ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const rows = records.map((r) => [
    r.date,
    r.shift_name || '',
    r.status || '',
    r.check_in ? new Date(r.check_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
    r.check_out ? new Date(r.check_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
    r.work_hours ?? 0,
    r.overtime_hours ?? 0,
    r.undertime_hours ?? 0,
    r.is_late ? 'Yes' : 'No',
    r.location_address || '',
    r.face_match_percentage || '',
  ].map(escapeCsv).join(','));

  const csvContent = [headers.map(escapeCsv).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
