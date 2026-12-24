import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AttendanceRecord, AttendanceService } from '../../../core/services/attendance.service';
import { LeaveRequest, LeaveService } from '../../../core/services/leave.service';
import { OrganizationService } from '../../../core/services/organization.service';
import { ToastService } from '../../../core/services/toast.service';
import { AttendanceTopStripComponent } from './attendance-top-strip.component';
import { SelfAttendanceCalendarComponent } from './self-attendance-calendar.component';
import {
  SelfAttendanceDayMeta,
  buildMonthCalendarCells,
  formatLongDate,
  formatMinutesToLabel,
  parseTimeToMinutes,
  toLocalIsoDate,
  tryParseIsoDate,
} from './self-attendance.utils';

@Component({
  selector: 'app-self-overtime',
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
          route="/self-service/attendance/my-overtime"
          title="My Overtime"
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

        <!-- Right: Request Overtime Form (Matches Angular_Web MyOvertimeComponent) -->
        <div class="col-span-12 lg:col-span-5">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <h2 class="text-lg font-black text-slate-900">Request Overtime</h2>
            <hr class="my-3.5 border-slate-100" />

            @if (selectedIso()) {
              <!-- Note Box -->
              <div class="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <p class="font-bold">Note:</p>
                <p class="mt-0.5">1. Select accurate From and To times outside regular shift hours.</p>
                <p>2. Overtime requests are routed to your manager for approval.</p>
              </div>

              <form (ngSubmit)="submitOvertime()" class="space-y-4">
                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Date <span class="text-rose-500">*</span></label>
                  <input
                    type="text"
                    [value]="formatDate(selectedIso()!)"
                    readonly
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-700"
                  />
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-slate-700">From <span class="text-rose-500">*</span></label>
                    <input
                      type="time"
                      [(ngModel)]="startTime"
                      name="startTime"
                      required
                      class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-slate-700">To <span class="text-rose-500">*</span></label>
                    <input
                      type="time"
                      [(ngModel)]="endTime"
                      name="endTime"
                      required
                      class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                </div>

                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Total Overtime</label>
                  <div
                    class="flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm font-black"
                    [ngClass]="totalOvertimeMinutes() > 0 ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-600'"
                  >
                    <span>{{ formatDuration(totalOvertimeMinutes()) }}</span>
                    <span class="text-xs font-bold">{{ (totalOvertimeMinutes() / 60).toFixed(2) }} hrs</span>
                  </div>
                  @if (totalOvertimeMinutes() <= 0) {
                    <p class="mt-1 text-xs font-semibold text-rose-600">
                      Total overtime must be greater than 00h 00m.
                    </p>
                  }
                </div>

                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Reason for Overtime <span class="text-rose-500">*</span></label>
                  <textarea
                    [(ngModel)]="reason"
                    name="reason"
                    rows="4"
                    maxlength="500"
                    required
                    placeholder="Enter reason for overtime..."
                    class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                  ></textarea>
                </div>

                <button
                  type="submit"
                  [disabled]="submitting() || totalOvertimeMinutes() <= 0 || !reason.trim()"
                  class="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {{ submitting() ? 'Submitting...' : 'Submit Request' }}
                </button>
              </form>
            } @else {
              <div class="flex flex-col items-center justify-center py-16 text-center">
                <div class="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <p class="mt-3 text-sm font-bold text-slate-700">Select a date to continue</p>
                <p class="mt-1 max-w-[240px] text-xs text-slate-500">
                  Pick a date on the calendar to submit your overtime request.
                </p>
              </div>
            }
          </div>
        </div>

        <!-- Bottom: My Overtime Requests History -->
        <div class="col-span-12">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="border-b border-slate-100 pb-3.5">
              <h2 class="text-lg font-black text-slate-900">My Overtime Requests</h2>
              <p class="text-xs font-medium text-slate-500">Submitted overtime entries and their approval status.</p>
            </div>
            <div class="mt-3 overflow-x-auto">
              <table class="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-100 bg-slate-50/80">
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Hours</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Reason</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @if (loadingRecords()) {
                    <tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">Loading overtime records...</td></tr>
                  } @else if (overtimeRecords().length === 0) {
                    <tr><td colspan="4" class="px-4 py-10 text-center font-semibold text-slate-400">No overtime requests submitted yet.</td></tr>
                  } @else {
                    @for (item of overtimeRecords(); track item.id || $index) {
                      <tr class="hover:bg-slate-50/70">
                        <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{{ (item.date || item.overtimeDate) | date:'dd MMM yyyy' }}</td>
                        <td class="px-4 py-3 font-bold text-emerald-700 whitespace-nowrap">{{ item.hours || item.overtime_hours || 0 }} hrs</td>
                        <td class="px-4 py-3 text-slate-600">{{ item.reason || '—' }}</td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusBadgeClass(item.status)">
                            {{ item.status || 'pending' }}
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
export class SelfOvertimeComponent implements OnInit {
  private readonly attendanceService = inject(AttendanceService);
  private readonly leaveService = inject(LeaveService);
  private readonly orgService = inject(OrganizationService);
  private readonly toastService = inject(ToastService);

  readonly monthCursor = signal<Date>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly monthRecords = signal<AttendanceRecord[]>([]);
  readonly leaves = signal<LeaveRequest[]>([]);
  readonly holidays = signal<Map<string, string>>(new Map());
  readonly overtimeRecords = signal<any[]>([]);

  readonly selectedIso = signal<string | null>(toLocalIsoDate(new Date()));
  readonly calendarLoading = signal(true);
  readonly loadingRecords = signal(true);
  readonly submitting = signal(false);

  startTime = '18:00';
  endTime = '20:00';
  reason = '';

  readonly monthLabel = computed(() =>
    this.monthCursor().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  );

  readonly calendarCells = computed(() =>
    buildMonthCalendarCells({
      monthCursor: this.monthCursor(),
      records: this.monthRecords(),
      leaves: this.leaves(),
      holidays: this.holidays(),
    }),
  );

  totalOvertimeMinutes(): number {
    const s = parseTimeToMinutes(this.startTime);
    const e = parseTimeToMinutes(this.endTime);
    if (s === null || e === null || e <= s) return 0;
    return e - s;
  }

  ngOnInit(): void {
    this.loadMonthData();
    this.loadOvertimeRecords();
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

  private loadOvertimeRecords(): void {
    this.loadingRecords.set(true);
    this.attendanceService.getOvertimeRecords().subscribe({
      next: (records) => {
        this.overtimeRecords.set(Array.isArray(records) ? records : []);
        this.loadingRecords.set(false);
      },
      error: () => {
        this.overtimeRecords.set([]);
        this.loadingRecords.set(false);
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

  submitOvertime(): void {
    const iso = this.selectedIso();
    const mins = this.totalOvertimeMinutes();
    if (!iso || mins <= 0 || !this.reason.trim()) {
      this.toastService.error('Please enter valid overtime timings and reason.');
      return;
    }

    const hours = Number((mins / 60).toFixed(2));
    this.submitting.set(true);
    this.attendanceService
      .requestOvertime({
        date: iso,
        hours,
        reason: `${this.startTime} - ${this.endTime}: ${this.reason.trim()}`,
      })
      .subscribe({
        next: () => {
          this.toastService.success('Overtime request submitted successfully.');
          this.submitting.set(false);
          this.reason = '';
          this.loadOvertimeRecords();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Failed to submit overtime request.');
          this.submitting.set(false);
        },
      });
  }

  formatDate(iso: string): string {
    return formatLongDate(iso);
  }

  formatDuration(mins: number): string {
    return formatMinutesToLabel(mins);
  }

  statusBadgeClass(status?: string): string {
    const key = String(status || 'pending').toLowerCase();
    if (key === 'approved') return 'bg-emerald-100 text-emerald-700';
    if (key === 'rejected') return 'bg-rose-100 text-rose-700';
    return 'bg-amber-100 text-amber-800';
  }
}
