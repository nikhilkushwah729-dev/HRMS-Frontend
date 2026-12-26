import { AttendanceRecord, AttendanceShift } from '../../../core/services/attendance.service';

export function formatAdminAttendanceDateHeader(date: Date = new Date()): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatAttendanceDateShort(value?: string | null): string {
  if (!value) return '--';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
    ? `${value.trim()}T00:00:00`
    : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 10);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function parseTimeToMinutes(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;

  const timeOnly = /^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(AM|PM))?$/i.exec(trimmed);
  if (timeOnly) {
    let hours = Number(timeOnly[1]);
    const mins = Number(timeOnly[2]);
    const meridiem = timeOnly[3]?.toUpperCase();
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    if (hours >= 0 && hours <= 23 && mins >= 0 && mins <= 59) {
      return hours * 60 + mins;
    }
  }

  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(trimmed)
    ? trimmed.replace(' ', 'T')
    : trimmed;
  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.getHours() * 60 + parsed.getMinutes();
  }
  return null;
}

export function findShiftForRecord(
  record: AttendanceRecord,
  shifts: AttendanceShift[],
): AttendanceShift | undefined {
  if (record.shift_id) {
    const byId = shifts.find((s) => Number(s.id) === Number(record.shift_id));
    if (byId) return byId;
  }
  if (record.shift_name) {
    const target = record.shift_name.trim().toLowerCase();
    const byName = shifts.find((s) => s.name.trim().toLowerCase() === target);
    if (byName) return byName;
  }
  return shifts[0];
}

export function computeLateMinutes(
  record: AttendanceRecord,
  shifts: AttendanceShift[],
): number {
  const checkInMins = parseTimeToMinutes(record.check_in);
  if (checkInMins === null) return 0;
  const shift = findShiftForRecord(record, shifts);
  const shiftStart = parseTimeToMinutes(shift?.start_time || '09:00');
  const grace = Number(shift?.grace_time ?? 15);
  if (shiftStart === null) return 0;
  const diff = checkInMins - shiftStart;
  return diff > grace ? diff : 0;
}

export function computeEarlyExitMinutes(
  record: AttendanceRecord,
  shifts: AttendanceShift[],
): number {
  if (!record.check_out) return 0;
  const checkOutMins = parseTimeToMinutes(record.check_out);
  if (checkOutMins === null) return 0;
  const shift = findShiftForRecord(record, shifts);
  const shiftStart = parseTimeToMinutes(shift?.start_time || '09:00');
  const shiftEnd = parseTimeToMinutes(shift?.end_time || '18:00');
  if (shiftStart === null || shiftEnd === null) return 0;

  // Overnight shift guard: skip naive comparison when shift wraps past midnight
  if (shiftEnd <= shiftStart) return 0;
  const diff = shiftEnd - checkOutMins;
  return diff > 0 ? diff : 0;
}

export function formatMinutesAsDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function formatHoursDisplay(hours?: number | null): string {
  if (hours === null || hours === undefined || !Number.isFinite(Number(hours))) {
    return '--';
  }
  const mins = Math.round(Number(hours) * 60);
  if (mins <= 0) return '0m';
  return formatMinutesAsDuration(mins);
}

export function getAttendanceEmployeeName(record: AttendanceRecord): string {
  const emp = record.employee;
  if (!emp) return `Employee #${record.employee_id}`;
  const full = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
  return full || emp.email || `Employee #${record.employee_id}`;
}

export function attendanceStatusLabel(status?: string | null): string {
  const key = String(status || '').toLowerCase();
  const map: Record<string, string> = {
    present: 'Present',
    absent: 'Absent',
    half_day: 'Half Day',
    late: 'Late',
    on_leave: 'On Leave',
    holiday: 'Holiday',
    weekend: 'Weekend',
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Disapproved',
    withdrawn: 'Withdrawn',
  };
  return map[key] || status || 'Unknown';
}

export function attendanceStatusBadgeClass(status?: string | null): string {
  const key = String(status || '').toLowerCase();
  if (key === 'present' || key === 'approved') {
    return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  }
  if (key === 'late') {
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }
  if (key === 'absent' || key === 'rejected') {
    return 'bg-rose-100 text-rose-700 border-rose-200';
  }
  if (key === 'half_day') {
    return 'bg-sky-100 text-sky-700 border-sky-200';
  }
  if (key === 'on_leave') {
    return 'bg-violet-100 text-violet-700 border-violet-200';
  }
  if (key === 'pending') {
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export function exportAttendanceRowsToCsv(
  rows: Array<Record<string, unknown>>,
  headers: Array<{ key: string; label: string }>,
  filename: string,
): void {
  const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map((h) => escape(h.label)).join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h.key])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
