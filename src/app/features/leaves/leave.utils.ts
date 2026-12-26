import { LeaveRequest } from '../../core/services/leave.service';

export function formatShortLeaveDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayDate(value?: string | null): string {
  if (!value) return '--';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 10);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getLeaveEmployeeName(req: LeaveRequest): string {
  const emp = req.employee;
  if (!emp) return `Employee #${req.employeeId}`;
  return (
    emp.fullName ||
    `${emp.firstName || ''} ${emp.lastName || ''}`.trim() ||
    emp.email ||
    `Employee #${req.employeeId}`
  );
}

export function matchesLeaveKind(
  req: LeaveRequest,
  kind: 'all' | 'regular' | 'short-day' | 'time-off' | 'flexi',
): boolean {
  if (kind === 'all') return true;
  const reason = String(req.reason || '').toLowerCase();
  const isShortDay = reason.startsWith('[short day leave]') || reason.includes('short day');
  const isTimeOff = reason.startsWith('[time off]') || reason.includes('under-time') || reason.includes('time off');
  const isFlexi = reason.startsWith('[flexi holiday]') || reason.includes('flexi holiday');

  if (kind === 'short-day') return isShortDay;
  if (kind === 'time-off') return isTimeOff;
  if (kind === 'flexi') return isFlexi;
  return !isShortDay && !isTimeOff && !isFlexi;
}

export function stripKindPrefix(reason?: string | null): string {
  if (!reason) return '—';
  return String(reason)
    .replace(/^\[(Short Day Leave|Time Off|Flexi Holiday|WFH|Outdoor Duty)\]\s*/i, '')
    .trim() || '—';
}

export function leaveStatusLabel(status?: string | null): string {
  const key = String(status || 'pending').toLowerCase();
  if (key === 'cancelled' || key === 'withdrawn') return 'Withdrawn';
  if (key === 'approved') return 'Approved';
  if (key === 'rejected') return 'Rejected';
  return 'Pending';
}

export function leaveStatusBadgeClass(status?: string | null): string {
  const key = String(status || 'pending').toLowerCase();
  if (key === 'approved') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (key === 'rejected') return 'bg-rose-100 text-rose-700 border-rose-200';
  if (key === 'cancelled' || key === 'withdrawn') return 'bg-purple-100 text-purple-700 border-purple-200';
  return 'bg-amber-100 text-amber-800 border-amber-200';
}

export function exportLeavesToCsv(rows: LeaveRequest[], filename: string): void {
  const headers = ['Employee', 'Leave Type', 'Start Date', 'End Date', 'Days', 'Duration', 'Reason', 'Status'];
  const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        getLeaveEmployeeName(r),
        r.leaveType?.typeName || `Type #${r.leaveTypeId}`,
        String(r.startDate || '').slice(0, 10),
        String(r.endDate || '').slice(0, 10),
        r.totalDays ?? 0,
        r.durationType === 'half_day' ? `Half Day (${r.halfDaySession || ''})` : 'Full Day',
        stripKindPrefix(r.reason),
        leaveStatusLabel(r.status),
      ]
        .map(escape)
        .join(','),
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
