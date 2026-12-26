import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, of, catchError } from 'rxjs';
import {
  AttendanceRecord,
  AttendanceService,
  AttendanceShift,
  formatAttendanceTimeDisplay,
} from '../../../core/services/attendance.service';
import { EmployeeService } from '../../../core/services/employee.service';
import { RegularizationRequest, RegularizationService } from '../../../core/services/regularization.service';
import { ToastService } from '../../../core/services/toast.service';
import { User } from '../../../core/models/auth.model';
import { formatLocalIsoDate } from '../../../core/utils/date-utils';
import { AdminAttendanceTopStripComponent } from './admin-attendance-top-strip.component';
import {
  attendanceStatusBadgeClass,
  attendanceStatusLabel,
  computeEarlyExitMinutes,
  computeLateMinutes,
  exportAttendanceRowsToCsv,
  formatAttendanceDateShort,
  formatHoursDisplay,
  formatMinutesAsDuration,
  getAttendanceEmployeeName,
} from './admin-attendance.utils';

export type AdminAttendanceTabMode =
  | 'all'
  | 'late'
  | 'early'
  | 'not-reported'
  | 'overtime'
  | 'pending'
  | 'disapproved';

interface EnrichedAttendanceRow {
  record: AttendanceRecord;
  employeeName: string;
  department: string;
  lateMinutes: number;
  earlyMinutes: number;
  overtimeHours: number;
  undertimeHours: number;
}

@Component({
  selector: 'app-admin-attendance-tabs',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminAttendanceTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-admin-attendance-top-strip
          [activeRoute]="activeRoute()"
          [title]="pageTitle()"
          [subtitle]="pageSubtitle()"
          [badge]="badgeText()"
          secondaryLabel="Full Register"
          secondaryRoute="/attendance/register"
          ctaLabel="Shift Planner"
          ctaRoute="/attendance/workspace"
          [ctaQueryParams]="{ view: 'shift-planner' }"
        ></app-admin-attendance-top-strip>
      </div>

      <!-- Summary Metric Strip -->
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-slate-400">Showing</p>
          <p class="mt-2 text-2xl font-black text-slate-900">{{ currentCount() }}</p>
        </div>
        <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-emerald-700">Present Today</p>
          <p class="mt-2 text-2xl font-black text-emerald-800">{{ summaryStats().present }}</p>
        </div>
        <div class="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-amber-700">Late Comers</p>
          <p class="mt-2 text-2xl font-black text-amber-800">{{ summaryStats().late }}</p>
        </div>
        <div class="rounded-xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-rose-700">Not Reported</p>
          <p class="mt-2 text-2xl font-black text-rose-800">{{ summaryStats().notReported }}</p>
        </div>
      </div>

      <!-- Filter & Action Toolbar -->
      <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div class="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div class="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              placeholder="Search employee, code, department..."
              class="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 sm:w-64"
            />

            @if (!isRegularizationTab()) {
              <input
                type="date"
                [ngModel]="fromDate()"
                (ngModelChange)="onDateChange('from', $event)"
                class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-emerald-500"
              />
              @if (tabMode() !== 'not-reported') {
                <span class="text-xs font-bold text-slate-400">to</span>
                <input
                  type="date"
                  [ngModel]="toDate()"
                  (ngModelChange)="onDateChange('to', $event)"
                  class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-emerald-500"
                />
              }
            }

            @if (tabMode() === 'all') {
              <select
                [ngModel]="statusFilter()"
                (ngModelChange)="statusFilter.set($event)"
                class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="all">All Statuses</option>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="half_day">Half Day</option>
                <option value="absent">Absent</option>
                <option value="on_leave">On Leave</option>
              </select>
            }

            @if (tabMode() === 'overtime') {
              <div class="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  (click)="otFilter.set('all')"
                  class="rounded-md px-2.5 py-1.5 text-[11px] font-black transition"
                  [ngClass]="otFilter() === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600'"
                >All</button>
                <button
                  type="button"
                  (click)="otFilter.set('overtime')"
                  class="rounded-md px-2.5 py-1.5 text-[11px] font-black transition"
                  [ngClass]="otFilter() === 'overtime' ? 'bg-emerald-600 text-white' : 'text-slate-600'"
                >Overtime</button>
                <button
                  type="button"
                  (click)="otFilter.set('undertime')"
                  class="rounded-md px-2.5 py-1.5 text-[11px] font-black transition"
                  [ngClass]="otFilter() === 'undertime' ? 'bg-rose-600 text-white' : 'text-slate-600'"
                >Undertime</button>
              </div>
            }
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="loadAll()"
              class="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Refresh
            </button>
            <button
              type="button"
              (click)="exportCsv()"
              [disabled]="currentCount() === 0"
              class="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-black text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Export CSV
            </button>
          </div>
        </div>

        <!-- TABLE: Attendance Records (All / Late / Early / Overtime) -->
        @if (!isRegularizationTab() && tabMode() !== 'not-reported') {
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-100 bg-slate-50/80">
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Employee</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Shift</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Time In</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Time Out</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Work Hrs</th>
                  @if (tabMode() === 'late') {
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Late By</th>
                  } @else if (tabMode() === 'early') {
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Early By</th>
                  } @else if (tabMode() === 'overtime') {
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">OT / UT</th>
                  }
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @if (loading()) {
                  <tr><td colspan="8" class="px-4 py-12 text-center text-slate-400">Loading attendance records...</td></tr>
                } @else if (filteredAttendance().length === 0) {
                  <tr><td colspan="8" class="px-4 py-12 text-center font-semibold text-slate-400">No attendance records found for this filter.</td></tr>
                } @else {
                  @for (row of filteredAttendance(); track row.record.id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-3 whitespace-nowrap">
                        <p class="font-bold text-slate-900">{{ row.employeeName }}</p>
                        <p class="text-[10px] font-semibold text-slate-400">{{ row.department }}</p>
                      </td>
                      <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{{ formatDate(row.record.date) }}</td>
                      <td class="px-4 py-3 text-slate-600 whitespace-nowrap">{{ row.record.shift_name || 'General Shift' }}</td>
                      <td class="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">{{ formatTime(row.record.check_in) }}</td>
                      <td class="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">{{ formatTime(row.record.check_out) }}</td>
                      <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{{ formatHours(row.record.work_hours) }}</td>
                      @if (tabMode() === 'late') {
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black text-amber-800">
                            +{{ formatMins(row.lateMinutes) }}
                          </span>
                        </td>
                      } @else if (tabMode() === 'early') {
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-black text-sky-800">
                            -{{ formatMins(row.earlyMinutes) }}
                          </span>
                        </td>
                      } @else if (tabMode() === 'overtime') {
                        <td class="px-4 py-3 whitespace-nowrap">
                          @if (row.overtimeHours > 0) {
                            <span class="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-700">
                              OT +{{ formatHours(row.overtimeHours) }}
                            </span>
                          }
                          @if (row.undertimeHours > 0) {
                            <span class="ml-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-black text-rose-700">
                              UT -{{ formatHours(row.undertimeHours) }}
                            </span>
                          }
                        </td>
                      }
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span class="inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusClass(row.record.status)">
                          {{ statusLabel(row.record.status) }}
                        </span>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        }

        <!-- TABLE: Not Reported Employees -->
        @if (tabMode() === 'not-reported') {
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-100 bg-slate-50/80">
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Employee</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Employee Code</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Department</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Email</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @if (loading()) {
                  <tr><td colspan="6" class="px-4 py-12 text-center text-slate-400">Checking unreported employees...</td></tr>
                } @else if (notReportedEmployees().length === 0) {
                  <tr><td colspan="6" class="px-4 py-12 text-center font-semibold text-emerald-600">All active employees have reported for {{ formatDate(fromDate()) }}.</td></tr>
                } @else {
                  @for (emp of notReportedEmployees(); track emp.id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{{ emp.firstName }} {{ emp.lastName }}</td>
                      <td class="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">{{ emp.employeeCode || '—' }}</td>
                      <td class="px-4 py-3 text-slate-600 whitespace-nowrap">{{ empDepartment(emp) }}</td>
                      <td class="px-4 py-3 text-slate-500 whitespace-nowrap">{{ emp.email }}</td>
                      <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{{ formatDate(fromDate()) }}</td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span class="inline-flex rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-rose-700">
                          Not Reported
                        </span>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        }

        <!-- TABLE: Pending & Disapproved Regularizations -->
        @if (isRegularizationTab()) {
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-100 bg-slate-50/80">
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Employee</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Type</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Requested In / Out</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Reason</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                  @if (tabMode() === 'pending') {
                    <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Actions</th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @if (loading()) {
                  <tr><td colspan="7" class="px-4 py-12 text-center text-slate-400">Loading requests...</td></tr>
                } @else if (filteredRegularizations().length === 0) {
                  <tr><td colspan="7" class="px-4 py-12 text-center font-semibold text-slate-400">No {{ tabMode() }} requests found.</td></tr>
                } @else {
                  @for (req of filteredRegularizations(); track req.id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                        {{ req.employee ? (req.employee.firstName + ' ' + req.employee.lastName).trim() : ('Employee #' + req.employeeId) }}
                      </td>
                      <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{{ formatDate(req.regularizationDate) }}</td>
                      <td class="px-4 py-3 font-semibold uppercase text-slate-600 whitespace-nowrap">{{ (req.type || 'correction').replace('_', ' ') }}</td>
                      <td class="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">
                        {{ formatTime(req.checkIn) }} – {{ formatTime(req.checkOut) }}
                      </td>
                      <td class="max-w-xs px-4 py-3 text-slate-600">
                        <p class="truncate" [title]="req.reason">{{ req.reason || '—' }}</p>
                        @if (req.rejectionNote) {
                          <p class="mt-0.5 text-[11px] text-rose-600">Note: {{ req.rejectionNote }}</p>
                        }
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span class="inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusClass(req.status)">
                          {{ statusLabel(req.status) }}
                        </span>
                      </td>
                      @if (tabMode() === 'pending') {
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              (click)="approveReg(req)"
                              [disabled]="actingId() === req.id"
                              class="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-emerald-700 disabled:opacity-50"
                            >Approve</button>
                            <button
                              type="button"
                              (click)="openRejectModal(req)"
                              [disabled]="actingId() === req.id"
                              class="rounded-md border border-rose-200 px-2.5 py-1 text-[11px] font-black text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                            >Reject</button>
                          </div>
                        </td>
                      }
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      <!-- Reject Modal -->
      @if (rejectTarget()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
            <h3 class="text-lg font-black text-slate-900">Disapprove Request</h3>
            <p class="mt-1 text-xs text-slate-500">
              {{ rejectTarget()!.employee ? (rejectTarget()!.employee!.firstName + ' ' + rejectTarget()!.employee!.lastName).trim() : ('Employee #' + rejectTarget()!.employeeId) }}
              · {{ formatDate(rejectTarget()!.regularizationDate) }}
            </p>
            <textarea
              [(ngModel)]="rejectionNote"
              rows="3"
              placeholder="Reason for disapproval (optional)..."
              class="mt-4 w-full rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-rose-500"
            ></textarea>
            <div class="mt-4 flex justify-end gap-2">
              <button type="button" (click)="rejectTarget.set(null)" class="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">
                Cancel
              </button>
              <button type="button" (click)="confirmReject()" class="rounded-lg bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700">
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminAttendanceTabsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly attendanceService = inject(AttendanceService);
  private readonly employeeService = inject(EmployeeService);
  private readonly regularizationService = inject(RegularizationService);
  private readonly toastService = inject(ToastService);

  readonly todayIso = formatLocalIsoDate(new Date());
  readonly tabMode = signal<AdminAttendanceTabMode>('all');
  readonly loading = signal(true);
  readonly actingId = signal<number | null>(null);

  readonly records = signal<AttendanceRecord[]>([]);
  readonly shifts = signal<AttendanceShift[]>([]);
  readonly employees = signal<User[]>([]);
  readonly regularizations = signal<RegularizationRequest[]>([]);

  readonly fromDate = signal(this.todayIso);
  readonly toDate = signal(this.todayIso);
  readonly search = signal('');
  readonly statusFilter = signal('all');
  readonly otFilter = signal<'all' | 'overtime' | 'undertime'>('all');

  readonly rejectTarget = signal<RegularizationRequest | null>(null);
  rejectionNote = '';

  readonly isRegularizationTab = computed(
    () => this.tabMode() === 'pending' || this.tabMode() === 'disapproved',
  );

  readonly activeRoute = computed(() => `/attendance/list/${this.tabMode()}`);

  readonly pageTitle = computed(() => {
    const map: Record<AdminAttendanceTabMode, string> = {
      all: 'All Attendance',
      late: 'Late Comers',
      early: 'Early Leavers',
      'not-reported': 'Not Reported',
      overtime: 'Overtime / Undertime',
      pending: 'Pending Approvals',
      disapproved: 'Disapproved Requests',
    };
    return map[this.tabMode()];
  });

  readonly pageSubtitle = computed(() => {
    const map: Record<AdminAttendanceTabMode, string> = {
      all: 'Organization-wide attendance entries with shift and punch timestamps.',
      late: 'Employees who clocked in after shift start time plus grace period.',
      early: 'Employees who clocked out before their scheduled shift end time.',
      'not-reported': 'Active employees with no attendance punch logged on the selected date.',
      overtime: 'Daily extra hours worked (OT) and short hours (UT) against shift duration.',
      pending: 'Review, approve, or disapprove pending attendance regularization requests.',
      disapproved: 'History of rejected and withdrawn attendance regularization requests.',
    };
    return map[this.tabMode()];
  });

  readonly badgeText = computed(() => `${this.currentCount()} records`);

  readonly enrichedRecords = computed<EnrichedAttendanceRow[]>(() => {
    const shifts = this.shifts();
    return this.records().map((record) => ({
      record,
      employeeName: getAttendanceEmployeeName(record),
      department: record.employee?.department || 'General',
      lateMinutes: computeLateMinutes(record, shifts),
      earlyMinutes: computeEarlyExitMinutes(record, shifts),
      overtimeHours: Number(record.overtime_hours || 0),
      undertimeHours: Number(record.undertime_hours || 0),
    }));
  });

  readonly summaryStats = computed(() => {
    const dayRows = this.enrichedRecords().filter((r) => r.record.date === this.fromDate());
    const presentIds = new Set(dayRows.map((r) => Number(r.record.employee_id)));
    const activeEmps = this.employees().filter((e) => e.status === 'active' || !e.status);
    return {
      present: dayRows.filter((r) => ['present', 'late', 'half_day'].includes(r.record.status)).length,
      late: dayRows.filter((r) => r.record.is_late || r.record.status === 'late' || r.lateMinutes > 0).length,
      notReported: activeEmps.filter((e) => !presentIds.has(Number(e.employeeId ?? e.id))).length,
    };
  });

  readonly filteredAttendance = computed(() => {
    const mode = this.tabMode();
    const q = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    const ot = this.otFilter();

    return this.enrichedRecords().filter((row) => {
      if (mode === 'all' && status !== 'all' && row.record.status !== status) return false;
      if (mode === 'late' && !(row.record.is_late || row.record.status === 'late' || row.lateMinutes > 0)) {
        return false;
      }
      if (mode === 'early' && row.earlyMinutes <= 0) return false;
      if (mode === 'overtime') {
        if (ot === 'overtime' && row.overtimeHours <= 0) return false;
        if (ot === 'undertime' && row.undertimeHours <= 0) return false;
        if (ot === 'all' && row.overtimeHours <= 0 && row.undertimeHours <= 0) return false;
      }
      if (!q) return true;
      return `${row.employeeName} ${row.department} ${row.record.employee_code || ''} ${row.record.shift_name || ''}`
        .toLowerCase()
        .includes(q);
    });
  });

  readonly notReportedEmployees = computed(() => {
    const targetDate = this.fromDate();
    const reportedIds = new Set(
      this.records()
        .filter((r) => r.date === targetDate)
        .map((r) => Number(r.employee_id)),
    );
    const q = this.search().trim().toLowerCase();
    return this.employees()
      .filter((e) => e.status === 'active' || !e.status)
      .filter((e) => !reportedIds.has(Number(e.employeeId ?? e.id)))
      .filter((e) => {
        if (!q) return true;
        return `${e.firstName || ''} ${e.lastName || ''} ${e.employeeCode || ''} ${e.email || ''} ${this.empDepartment(e)}`
          .toLowerCase()
          .includes(q);
      });
  });

  readonly filteredRegularizations = computed(() => {
    const mode = this.tabMode();
    const q = this.search().trim().toLowerCase();
    return this.regularizations()
      .filter((r) =>
        mode === 'pending'
          ? r.status === 'pending'
          : r.status === 'rejected' || r.status === 'withdrawn',
      )
      .filter((r) => {
        if (!q) return true;
        const name = r.employee ? `${r.employee.firstName || ''} ${r.employee.lastName || ''}` : '';
        return `${name} ${r.type || ''} ${r.reason || ''} ${r.rejectionNote || ''}`
          .toLowerCase()
          .includes(q);
      });
  });

  readonly currentCount = computed(() => {
    if (this.tabMode() === 'not-reported') return this.notReportedEmployees().length;
    if (this.isRegularizationTab()) return this.filteredRegularizations().length;
    return this.filteredAttendance().length;
  });

  ngOnInit(): void {
    const mode = (this.route.snapshot.data['attendanceTab'] as AdminAttendanceTabMode) || 'all';
    this.tabMode.set(mode);
    const queryDate = this.route.snapshot.queryParamMap.get('date');
    if (queryDate) {
      this.fromDate.set(queryDate);
      this.toDate.set(queryDate);
    }
    this.loadAll();
  }

  onDateChange(kind: 'from' | 'to', value: string): void {
    if (kind === 'from') {
      this.fromDate.set(value);
      if (this.tabMode() === 'not-reported' || value > this.toDate()) {
        this.toDate.set(value);
      }
    } else {
      this.toDate.set(value);
    }
    this.loadAll();
  }

  loadAll(): void {
    this.loading.set(true);
    forkJoin({
      shifts: this.attendanceService.getShifts().pipe(catchError(() => of([]))),
      employees: this.employeeService.getEmployees().pipe(catchError(() => of([]))),
      attendance: this.attendanceService
        .getAllAttendance({
          startDate: this.fromDate(),
          endDate: this.tabMode() === 'not-reported' ? this.fromDate() : this.toDate(),
        })
        .pipe(catchError(() => of([]))),
      regularizations: this.regularizationService.getRegularizations().pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ shifts, employees, attendance, regularizations }) => {
        this.shifts.set(shifts || []);
        this.employees.set(employees || []);
        this.records.set(attendance || []);
        this.regularizations.set(regularizations || []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  approveReg(req: RegularizationRequest): void {
    this.actingId.set(req.id);
    this.regularizationService.processRegularization(req.id, 'approved').subscribe({
      next: () => {
        this.toastService.success('Attendance request approved.');
        this.actingId.set(null);
        this.loadAll();
      },
      error: (err) => {
        this.toastService.error(err?.error?.message || 'Unable to approve request.');
        this.actingId.set(null);
      },
    });
  }

  openRejectModal(req: RegularizationRequest): void {
    this.rejectTarget.set(req);
    this.rejectionNote = '';
  }

  confirmReject(): void {
    const target = this.rejectTarget();
    if (!target) return;
    this.actingId.set(target.id);
    this.regularizationService
      .processRegularization(target.id, 'rejected', this.rejectionNote.trim() || undefined)
      .subscribe({
        next: () => {
          this.toastService.success('Attendance request disapproved.');
          this.rejectTarget.set(null);
          this.actingId.set(null);
          this.loadAll();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Unable to disapprove request.');
          this.actingId.set(null);
        },
      });
  }

  empDepartment(emp: User): string {
    return (emp.department as any)?.name || (emp.department as any)?.departmentName || 'General';
  }

  exportCsv(): void {
    const file = `attendance-${this.tabMode()}-${this.fromDate()}.csv`;
    if (this.tabMode() === 'not-reported') {
      exportAttendanceRowsToCsv(
        this.notReportedEmployees().map((e) => ({
          name: `${e.firstName || ''} ${e.lastName || ''}`.trim(),
          code: e.employeeCode || '',
          department: this.empDepartment(e),
          email: e.email || '',
          date: this.fromDate(),
          status: 'Not Reported',
        })),
        [
          { key: 'name', label: 'Employee' },
          { key: 'code', label: 'Code' },
          { key: 'department', label: 'Department' },
          { key: 'email', label: 'Email' },
          { key: 'date', label: 'Date' },
          { key: 'status', label: 'Status' },
        ],
        file,
      );
    } else if (this.isRegularizationTab()) {
      exportAttendanceRowsToCsv(
        this.filteredRegularizations().map((r) => ({
          name: r.employee ? `${r.employee.firstName || ''} ${r.employee.lastName || ''}`.trim() : `Employee #${r.employeeId}`,
          date: r.regularizationDate,
          type: r.type,
          inTime: r.checkIn || '',
          outTime: r.checkOut || '',
          reason: r.reason || '',
          status: attendanceStatusLabel(r.status),
        })),
        [
          { key: 'name', label: 'Employee' },
          { key: 'date', label: 'Date' },
          { key: 'type', label: 'Type' },
          { key: 'inTime', label: 'Check In' },
          { key: 'outTime', label: 'Check Out' },
          { key: 'reason', label: 'Reason' },
          { key: 'status', label: 'Status' },
        ],
        file,
      );
    } else {
      exportAttendanceRowsToCsv(
        this.filteredAttendance().map((row) => ({
          name: row.employeeName,
          department: row.department,
          date: row.record.date,
          shift: row.record.shift_name || 'General Shift',
          checkIn: formatAttendanceTimeDisplay(row.record.check_in),
          checkOut: formatAttendanceTimeDisplay(row.record.check_out),
          workHours: row.record.work_hours ?? 0,
          lateBy: row.lateMinutes > 0 ? `${row.lateMinutes}m` : '0m',
          earlyBy: row.earlyMinutes > 0 ? `${row.earlyMinutes}m` : '0m',
          overtime: row.overtimeHours,
          status: attendanceStatusLabel(row.record.status),
        })),
        [
          { key: 'name', label: 'Employee' },
          { key: 'department', label: 'Department' },
          { key: 'date', label: 'Date' },
          { key: 'shift', label: 'Shift' },
          { key: 'checkIn', label: 'Time In' },
          { key: 'checkOut', label: 'Time Out' },
          { key: 'workHours', label: 'Work Hours' },
          { key: 'lateBy', label: 'Late By' },
          { key: 'earlyBy', label: 'Early By' },
          { key: 'overtime', label: 'Overtime Hours' },
          { key: 'status', label: 'Status' },
        ],
        file,
      );
    }
    this.toastService.success('Attendance report exported to CSV.');
  }

  formatDate = formatAttendanceDateShort;
  formatTime = formatAttendanceTimeDisplay;
  formatHours = formatHoursDisplay;
  formatMins = formatMinutesAsDuration;
  statusLabel = attendanceStatusLabel;
  statusClass = attendanceStatusBadgeClass;
}
