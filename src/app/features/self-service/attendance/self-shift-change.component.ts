import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AttendanceRecord,
  AttendanceService,
  AttendanceShift,
  formatAttendanceTimeDisplay,
} from '../../../core/services/attendance.service';
import {
  RequestRecord,
  RequestWorkflowService,
} from '../../../core/services/request-workflow.service';
import { LeaveRequest, LeaveService } from '../../../core/services/leave.service';
import { OrganizationService } from '../../../core/services/organization.service';
import { ToastService } from '../../../core/services/toast.service';
import { AttendanceTopStripComponent } from './attendance-top-strip.component';
import { SelfAttendanceCalendarComponent } from './self-attendance-calendar.component';
import {
  SelfAttendanceDayMeta,
  buildMonthCalendarCells,
  formatLongDate,
  toLocalIsoDate,
  tryParseIsoDate,
} from './self-attendance.utils';

@Component({
  selector: 'app-self-shift-change',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DatePipe,
    AttendanceTopStripComponent,
    SelfAttendanceCalendarComponent,
  ],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-attendance-top-strip
          route="/self-service/attendance/shift-change"
          title="Shift Change"
        ></app-attendance-top-strip>
      </div>

      <div class="grid grid-cols-12 gap-4">
        <!-- Left: Date Selector Calendar -->
        <div class="col-span-12 lg:col-span-7">
          <app-self-attendance-calendar
            [days]="calendarCells()"
            [monthLabel]="monthLabel()"
            [selectedIso]="selectedIso()"
            [loading]="calendarLoading()"
            (previousMonth)="previousMonth()"
            (nextMonth)="nextMonth()"
            (jumpToToday)="jumpToToday()"
            (selectDay)="onSelectDay($event)"
          ></app-self-attendance-calendar>
        </div>

        <!-- Right: Apply Shift Change Form (Matches Angular_Web ShiftChangeComponent) -->
        <div class="col-span-12 lg:col-span-5">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <h2 class="text-lg font-black text-slate-900">Apply Shift Change</h2>
            <hr class="my-3.5 border-slate-100" />

            @if (selectedIso()) {
              <form (ngSubmit)="submitShiftChange()" class="space-y-4">
                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Date <span class="text-rose-500">*</span></label>
                  <input
                    type="text"
                    [value]="formatDate(selectedIso()!)"
                    readonly
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-700"
                  />
                </div>

                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Shift Change Type <span class="text-rose-500">*</span></label>
                  <select
                    [ngModel]="shiftType()"
                    (ngModelChange)="onShiftTypeChange($event)"
                    name="shiftType"
                    required
                    class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                  >
                    <option value="">All Shift Types</option>
                    <option value="Fixed">Fixed</option>
                    <option value="Flexi">Flexi</option>
                    <option value="Rotational">Rotational</option>
                    <option value="Split">Split</option>
                  </select>
                </div>

                <div>
                  <div class="mb-1.5 flex items-center justify-between gap-2">
                    <label class="block text-xs font-bold text-slate-700">Select Shift <span class="text-rose-500">*</span></label>
                    <button
                      type="button"
                      (click)="loadShifts(true)"
                      [disabled]="loadingShifts()"
                      class="text-[11px] font-bold text-emerald-700 transition hover:text-emerald-800 disabled:opacity-50"
                    >
                      {{ loadingShifts() ? 'Loading...' : 'Refresh shifts' }}
                    </button>
                  </div>
                  <select
                    [ngModel]="selectedShiftId()"
                    (ngModelChange)="selectedShiftId.set($event)"
                    name="selectedShiftId"
                    required
                    [disabled]="loadingShifts() || filteredShifts().length === 0"
                    class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:bg-slate-50"
                  >
                    <option [ngValue]="null">
                      {{ loadingShifts() ? 'Loading shifts...' : 'Choose target shift' }}
                    </option>
                    @for (shift of filteredShifts(); track shift.id) {
                      <option [ngValue]="shift.id">
                        {{ shift.name }} ({{ formatShiftTime(shift.start_time) }} – {{ formatShiftTime(shift.end_time) }})
                      </option>
                    }
                  </select>
                  @if (usingDefaultShifts()) {
                    <p class="mt-1.5 text-[11px] font-medium text-amber-700">
                      Showing default shift timings because no shifts are configured in Settings → Attendance → Shifts yet.
                    </p>
                  } @else if (showingAllFallbackForType()) {
                    <p class="mt-1.5 text-[11px] font-medium text-slate-500">
                      No {{ shiftType() }} shifts found; showing all available shifts.
                    </p>
                  }
                </div>

                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Shift Change Reason</label>
                  <select
                    [(ngModel)]="reasonCode"
                    name="reasonCode"
                    class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                  >
                    @for (opt of reasonOptions; track opt) {
                      <option [value]="opt">{{ opt }}</option>
                    }
                  </select>
                </div>

                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Reason / Remarks <span class="text-rose-500">*</span></label>
                  <textarea
                    [(ngModel)]="remarks"
                    name="remarks"
                    rows="4"
                    maxlength="500"
                    required
                    placeholder="Enter reason for shift change..."
                    class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                  ></textarea>
                </div>

                <button
                  type="submit"
                  [disabled]="submitting() || !selectedShiftId() || !remarks.trim()"
                  class="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {{ submitting() ? 'Submitting...' : 'Submit Request' }}
                </button>
              </form>
            } @else {
              <div class="flex flex-col items-center justify-center py-16 text-center">
                <div class="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                </div>
                <p class="mt-3 text-sm font-bold text-slate-700">Select a date to continue</p>
                <p class="mt-1 max-w-[240px] text-xs text-slate-500">
                  Choose a date from the calendar to request a shift change.
                </p>
              </div>
            }
          </div>
        </div>

        <!-- Bottom: My Shift Change Requests -->
        <div class="col-span-12">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="border-b border-slate-100 pb-3.5">
              <h2 class="text-lg font-black text-slate-900">My Shift Change Requests</h2>
              <p class="text-xs font-medium text-slate-500">Tracked via Request Center & Manager Approval Queue.</p>
            </div>

            <div class="mt-3 overflow-x-auto">
              <table class="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-100 bg-slate-50/80">
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Shift Requested</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Reason</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @if (loadingRequests()) {
                    <tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">Loading shift change requests...</td></tr>
                  } @else if (shiftRequests().length === 0) {
                    <tr><td colspan="4" class="px-4 py-10 text-center font-semibold text-slate-400">No shift change requests submitted yet.</td></tr>
                  } @else {
                    @for (req of shiftRequests(); track req.id) {
                      <tr class="hover:bg-slate-50/70">
                        <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{{ (req.requestDate || req.startDate || req.createdAt) | date:'dd MMM yyyy' }}</td>
                        <td class="px-4 py-3 font-bold text-slate-800">{{ req.title }}</td>
                        <td class="px-4 py-3 text-slate-600">{{ req.reason || req.description || '—' }}</td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusBadgeClass(req.status)">
                            {{ req.status }}
                          </span>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SelfShiftChangeComponent implements OnInit {
  private readonly attendanceService = inject(AttendanceService);
  private readonly requestService = inject(RequestWorkflowService);
  private readonly leaveService = inject(LeaveService);
  private readonly orgService = inject(OrganizationService);
  private readonly toastService = inject(ToastService);

  readonly monthCursor = signal<Date>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly monthRecords = signal<AttendanceRecord[]>([]);
  readonly leaves = signal<LeaveRequest[]>([]);
  readonly holidays = signal<Map<string, string>>(new Map());
  readonly shifts = signal<AttendanceShift[]>([]);
  readonly shiftRequests = signal<RequestRecord[]>([]);

  readonly selectedIso = signal<string | null>(toLocalIsoDate(new Date()));
  readonly calendarLoading = signal(true);
  readonly loadingShifts = signal(true);
  readonly loadingRequests = signal(true);
  readonly submitting = signal(false);

  readonly shiftType = signal('');
  readonly selectedShiftId = signal<number | null>(null);
  reasonCode = 'Personal / Schedule Adjustment';
  remarks = '';

  private readonly defaultShifts: AttendanceShift[] = [
    { id: 9001, name: 'General Shift', start_time: '09:00', end_time: '18:00', grace_time: 15, working_hours: 9, shift_type: 'Fixed', is_active: true },
    { id: 9002, name: 'Morning Shift', start_time: '06:00', end_time: '14:00', grace_time: 10, working_hours: 8, shift_type: 'Fixed', is_active: true },
    { id: 9003, name: 'Evening Shift', start_time: '14:00', end_time: '22:00', grace_time: 15, working_hours: 8, shift_type: 'Fixed', is_active: true },
    { id: 9004, name: 'Night Shift', start_time: '20:00', end_time: '05:00', grace_time: 20, working_hours: 9, shift_type: 'Fixed', is_active: true },
  ];

  readonly usingDefaultShifts = computed(
    () => !this.loadingShifts() && this.shifts().length === 0,
  );

  private readonly availableShifts = computed<AttendanceShift[]>(() => {
    const serverShifts = this.shifts();
    if (serverShifts.length === 0) {
      return this.loadingShifts() ? [] : this.defaultShifts;
    }
    const active = serverShifts.filter((s) => s.is_active !== false);
    return active.length > 0 ? active : serverShifts;
  });

  readonly reasonOptions = [
    'Personal / Schedule Adjustment',
    'Operational Coverage',
    'OT (Overtime)',
    'Early Leaving (EL)',
    'Medical / Appointment',
    'Other',
  ];

  readonly monthLabel = computed(() =>
    this.monthCursor().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  );

  readonly showingAllFallbackForType = computed(() => {
    const type = this.shiftType().trim().toLowerCase();
    if (!type) return false;
    const pool = this.availableShifts();
    if (pool.length === 0) return false;
    return !pool.some((s) => String(s.shift_type || '').toLowerCase().includes(type));
  });

  readonly filteredShifts = computed(() => {
    const type = this.shiftType().trim().toLowerCase();
    const pool = this.availableShifts();
    if (!type) return pool;
    const matched = pool.filter((s) => String(s.shift_type || '').toLowerCase().includes(type));
    return matched.length > 0 ? matched : pool;
  });

  readonly calendarCells = computed(() =>
    buildMonthCalendarCells({
      monthCursor: this.monthCursor(),
      records: this.monthRecords(),
      leaves: this.leaves(),
      holidays: this.holidays(),
    }),
  );

  ngOnInit(): void {
    this.loadMonthData();
    this.loadShiftRequests();
    this.loadShifts(true);

    this.leaveService.getLeaveHistory().subscribe({
      next: (data) => this.leaves.set(Array.isArray(data) ? data : []),
      error: () => this.leaves.set([]),
    });

    this.orgService.getHolidays().subscribe({
      next: (items) => {
        const map = new Map<string, string>();
        for (const h of items || []) {
          const iso = tryParseIsoDate((h as any)?.date || (h as any)?.holidayDate);
          if (iso) map.set(iso, String((h as any)?.name || 'Holiday'));
        }
        this.holidays.set(map);
      },
      error: () => this.holidays.set(new Map()),
    });
  }

  private loadMonthData(): void {
    this.calendarLoading.set(true);
    const c = this.monthCursor();
    this.attendanceService.getMonthlyAttendance(c.getFullYear(), c.getMonth() + 1).subscribe({
      next: (records) => {
        this.monthRecords.set(Array.isArray(records) ? records : []);
        this.calendarLoading.set(false);
      },
      error: () => {
        this.monthRecords.set([]);
        this.calendarLoading.set(false);
      },
    });
  }

  private loadShiftRequests(): void {
    this.loadingRequests.set(true);
    this.requestService.getMyRequests().subscribe({
      next: (items) => {
        this.shiftRequests.set(
          (items || []).filter((item) =>
            String(item.title || '').toLowerCase().startsWith('shift change'),
          ),
        );
        this.loadingRequests.set(false);
      },
      error: () => {
        this.shiftRequests.set([]);
        this.loadingRequests.set(false);
      },
    });
  }

  previousMonth(): void {
    const c = this.monthCursor();
    this.monthCursor.set(new Date(c.getFullYear(), c.getMonth() - 1, 1));
    this.loadMonthData();
  }

  nextMonth(): void {
    const c = this.monthCursor();
    this.monthCursor.set(new Date(c.getFullYear(), c.getMonth() + 1, 1));
    this.loadMonthData();
  }

  jumpToToday(): void {
    const now = new Date();
    this.monthCursor.set(new Date(now.getFullYear(), now.getMonth(), 1));
    this.selectedIso.set(toLocalIsoDate(now));
    this.loadMonthData();
  }

  onSelectDay(cell: SelfAttendanceDayMeta): void {
    this.selectedIso.set(cell.iso);
  }

  loadShifts(forceRefresh = false): void {
    this.loadingShifts.set(true);
    this.attendanceService.getShifts(forceRefresh).subscribe({
      next: (shifts) => {
        this.shifts.set(Array.isArray(shifts) ? shifts : []);
        this.loadingShifts.set(false);
        const currentId = this.selectedShiftId();
        if (currentId !== null && !this.filteredShifts().some((s) => Number(s.id) === Number(currentId))) {
          this.selectedShiftId.set(null);
        }
      },
      error: () => {
        this.shifts.set([]);
        this.loadingShifts.set(false);
      },
    });
  }

  onShiftTypeChange(value: string): void {
    this.shiftType.set(String(value || ''));
    const currentId = this.selectedShiftId();
    if (currentId !== null && !this.filteredShifts().some((s) => Number(s.id) === Number(currentId))) {
      this.selectedShiftId.set(null);
    }
  }

  formatShiftTime(value?: string | null): string {
    return formatAttendanceTimeDisplay(value);
  }

  submitShiftChange(): void {
    const iso = this.selectedIso();
    const selectedId = this.selectedShiftId();
    const targetShift = this.filteredShifts().find((s) => Number(s.id) === Number(selectedId));
    if (!iso || !targetShift || !this.remarks.trim()) {
      this.toastService.error('Please select date, shift, and enter a reason.');
      return;
    }

    const startLabel = this.formatShiftTime(targetShift.start_time);
    const endLabel = this.formatShiftTime(targetShift.end_time);

    this.submitting.set(true);
    this.requestService
      .createRequest({
        requestType: 'attendance_regularization',
        title: `Shift Change: ${targetShift.name}`,
        reason: `${this.reasonCode} — ${this.remarks.trim()}`,
        description: `Requested Shift: ${targetShift.name} (${startLabel} - ${endLabel})\nShift Type: ${this.shiftType() || targetShift.shift_type || 'Fixed'}\nDate: ${iso}\nReason Code: ${this.reasonCode}\nRemarks: ${this.remarks.trim()}`,
        requestDate: iso,
        startDate: iso,
        endDate: iso,
        startTime: targetShift.start_time,
        endTime: targetShift.end_time,
        status: 'pending',
        ...(!this.usingDefaultShifts() ? { meta: { shiftId: Number(targetShift.id) } } : {}),
      })
      .subscribe({
        next: () => {
          this.toastService.success('Shift change request submitted successfully.');
          this.submitting.set(false);
          this.remarks = '';
          this.selectedShiftId.set(null);
          this.loadShiftRequests();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Failed to submit shift change request.');
          this.submitting.set(false);
        },
      });
  }

  formatDate(iso: string): string {
    return formatLongDate(iso);
  }

  statusBadgeClass(status?: string): string {
    const key = String(status || 'pending').toLowerCase();
    if (key === 'approved') return 'bg-emerald-100 text-emerald-700';
    if (key === 'rejected' || key === 'cancelled') return 'bg-rose-100 text-rose-700';
    return 'bg-amber-100 text-amber-800';
  }
}
