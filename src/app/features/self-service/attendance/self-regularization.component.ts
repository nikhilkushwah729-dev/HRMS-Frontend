import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  AttendanceRecord,
  AttendanceService,
  formatAttendanceTimeDisplay,
} from '../../../core/services/attendance.service';
import {
  RegularizationRequest,
  RegularizationService,
} from '../../../core/services/regularization.service';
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
  toTimeInputValue,
  tryParseIsoDate,
} from './self-attendance.utils';

@Component({
  selector: 'app-self-regularization',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AttendanceTopStripComponent,
    SelfAttendanceCalendarComponent,
  ],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-attendance-top-strip
          route="/self-service/attendance/request-regularization"
          title="Request Regularization"
        ></app-attendance-top-strip>
      </div>

      <div class="grid grid-cols-12 gap-4">
        <!-- Left: Attendance Calendar (future dates disabled) -->
        <div class="col-span-12 lg:col-span-7">
          <app-self-attendance-calendar
            [days]="calendarCells()"
            [monthLabel]="monthLabel()"
            [selectedIso]="selectedIso()"
            [loading]="calendarLoading()"
            [blockFutureDates]="true"
            [disableNextMonth]="isCurrentMonth()"
            (previousMonth)="previousMonth()"
            (nextMonth)="nextMonth()"
            (jumpToToday)="jumpToToday()"
            (selectDay)="onSelectDay($event)"
          ></app-self-attendance-calendar>
        </div>

        <!-- Right: Request Regularization Form -->
        <div class="col-span-12 lg:col-span-5">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-lg font-black text-slate-900">Request Regularization</h2>
              <span class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                {{ pendingCount() }} Pending
              </span>
            </div>
            <hr class="my-3.5 border-slate-100" />

            @if (selectedIso()) {
              <!-- Selected Date Info Banner -->
              <div class="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                <p class="font-bold">Selected Date: {{ formatDate(selectedIso()!) }}</p>
                @if (selectedDay()?.record; as rec) {
                  <p class="mt-1 text-sky-700">
                    Recorded: In <strong>{{ formatSafeTime(rec.check_in) }}</strong> · Out <strong>{{ formatSafeTime(rec.check_out) }}</strong> ({{ rec.status }})
                  </p>
                } @else {
                  <p class="mt-1 text-sky-700">No punch recorded on this date.</p>
                }
              </div>

              <form (ngSubmit)="submitRequest()" class="space-y-4">
                <!-- Request Type -->
                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Request Type <span class="text-rose-500">*</span></label>
                  <select
                    [(ngModel)]="requestType"
                    name="requestType"
                    required
                    class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                  >
                    <option value="missed_punch">Missed Punch</option>
                    <option value="late_arrival">Late Arrival</option>
                    <option value="early_departure">Early Departure</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <!-- Time In & Time Out Pickers -->
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-slate-700">Time In Date <span class="text-rose-500">*</span></label>
                    <input
                      type="date"
                      [ngModel]="selectedIso()"
                      name="timeInDate"
                      disabled
                      class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-600"
                    />
                  </div>
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-slate-700">Time In <span class="text-rose-500">*</span></label>
                    <input
                      type="time"
                      [(ngModel)]="checkInTime"
                      name="checkInTime"
                      required
                      class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-slate-700">Time Out Date</label>
                    <input
                      type="date"
                      [(ngModel)]="checkOutDate"
                      [min]="selectedIso()!"
                      [max]="todayIso"
                      name="checkOutDate"
                      class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-slate-700">Time Out</label>
                    <input
                      type="time"
                      [(ngModel)]="checkOutTime"
                      name="checkOutTime"
                      class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                </div>

                <!-- Remark / Reason -->
                <div>
                  <label class="mb-1.5 block text-xs font-bold text-slate-700">Remark / Reason <span class="text-rose-500">*</span></label>
                  <textarea
                    [(ngModel)]="reason"
                    name="reason"
                    rows="4"
                    maxlength="500"
                    required
                    placeholder="Enter reason for attendance regularization..."
                    class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                  ></textarea>
                  <p class="mt-1 text-right text-[11px] font-medium text-slate-400">{{ reason.length }} / 500</p>
                </div>

                <button
                  type="submit"
                  [disabled]="submitting() || !checkInTime || !reason.trim()"
                  class="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {{ submitting() ? 'Submitting Request...' : 'Submit Request' }}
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
                  Choose any past or current date from the calendar to raise a regularization request.
                </p>
              </div>
            }
          </div>
        </div>

        <!-- Bottom: My Regularization Requests History -->
        <div class="col-span-12">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="flex flex-col gap-2 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 class="text-lg font-black text-slate-900">My Regularization Requests</h2>
                <p class="text-xs font-medium text-slate-500">Track approval status or withdraw pending requests.</p>
              </div>
              <select
                [ngModel]="statusFilter()"
                (ngModelChange)="statusFilter.set($event)"
                class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="withdrawn">Withdrawn</option>
              </select>
            </div>

            <div class="mt-3 overflow-x-auto">
              <table class="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-100 bg-slate-50/80">
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Type</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Time In</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Time Out</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Reason</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                    <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @if (loadingRequests()) {
                    <tr><td colspan="7" class="px-4 py-8 text-center text-slate-400">Loading requests...</td></tr>
                  } @else if (filteredRequests().length === 0) {
                    <tr><td colspan="7" class="px-4 py-10 text-center font-semibold text-slate-400">No regularization requests found.</td></tr>
                  } @else {
                    @for (item of filteredRequests(); track item.id) {
                      <tr class="hover:bg-slate-50/70">
                        <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{{ formatDate(item.regularizationDate) }}</td>
                        <td class="px-4 py-3 font-semibold text-slate-700 capitalize whitespace-nowrap">{{ formatType(item.type) }}</td>
                        <td class="px-4 py-3 font-mono font-bold text-slate-800 whitespace-nowrap">{{ formatSafeTime(item.checkIn) }}</td>
                        <td class="px-4 py-3 font-mono font-bold text-slate-800 whitespace-nowrap">{{ formatSafeTime(item.checkOut) }}</td>
                        <td class="max-w-xs px-4 py-3 text-slate-600">
                          <p class="truncate">{{ item.reason }}</p>
                          @if (item.rejectionNote) {
                            <p class="mt-0.5 text-[11px] text-slate-400">{{ item.rejectionNote }}</p>
                          }
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusBadgeClass(item.status)">
                            {{ item.status }}
                          </span>
                        </td>
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          @if (item.status === 'pending') {
                            @if (confirmWithdrawId() === item.id) {
                              <div class="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  (click)="withdraw(item)"
                                  [disabled]="withdrawingId() === item.id"
                                  class="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                                >
                                  {{ withdrawingId() === item.id ? '...' : 'Confirm' }}
                                </button>
                                <button
                                  type="button"
                                  (click)="confirmWithdrawId.set(null)"
                                  class="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600"
                                >
                                  Keep
                                </button>
                              </div>
                            } @else {
                              <button
                                type="button"
                                (click)="confirmWithdrawId.set(item.id)"
                                class="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                              >
                                Withdraw
                              </button>
                            }
                          } @else {
                            <span class="text-slate-300">—</span>
                          }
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
export class SelfRegularizationComponent implements OnInit {
  private readonly attendanceService = inject(AttendanceService);
  private readonly regularizationService = inject(RegularizationService);
  private readonly leaveService = inject(LeaveService);
  private readonly orgService = inject(OrganizationService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  readonly todayIso = toLocalIsoDate(new Date());
  readonly monthCursor = signal<Date>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly monthRecords = signal<AttendanceRecord[]>([]);
  readonly leaves = signal<LeaveRequest[]>([]);
  readonly holidays = signal<Map<string, string>>(new Map());
  readonly requests = signal<RegularizationRequest[]>([]);

  readonly selectedIso = signal<string | null>(null);
  readonly calendarLoading = signal(true);
  readonly loadingRequests = signal(true);
  readonly submitting = signal(false);
  readonly statusFilter = signal('');
  readonly confirmWithdrawId = signal<number | null>(null);
  readonly withdrawingId = signal<number | null>(null);

  requestType: 'missed_punch' | 'late_arrival' | 'early_departure' | 'other' = 'missed_punch';
  checkInTime = '09:00';
  checkOutTime = '18:00';
  checkOutDate = this.todayIso;
  reason = '';

  readonly monthLabel = computed(() =>
    this.monthCursor().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  );

  readonly isCurrentMonth = computed(() => {
    const now = new Date();
    const c = this.monthCursor();
    return c.getFullYear() === now.getFullYear() && c.getMonth() === now.getMonth();
  });

  readonly calendarCells = computed(() =>
    buildMonthCalendarCells({
      monthCursor: this.monthCursor(),
      records: this.monthRecords(),
      leaves: this.leaves(),
      holidays: this.holidays(),
    }),
  );

  readonly selectedDay = computed<SelfAttendanceDayMeta | null>(() => {
    const iso = this.selectedIso();
    if (!iso) return null;
    return this.calendarCells().find((c) => c.inCurrentMonth && c.iso === iso) ?? null;
  });

  readonly pendingCount = computed(() => this.requests().filter((r) => r.status === 'pending').length);

  readonly filteredRequests = computed(() => {
    const status = this.statusFilter();
    return [...this.requests()]
      .filter((r) => (status ? r.status === status : true))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  });

  ngOnInit(): void {
    const queryDate = tryParseIsoDate(this.route.snapshot.queryParamMap.get('date'));
    if (queryDate && queryDate <= this.todayIso) {
      const [y, m] = queryDate.split('-').map(Number);
      this.monthCursor.set(new Date(y, m - 1, 1));
      this.selectedIso.set(queryDate);
      this.checkOutDate = queryDate;
    }

    this.loadMonthData();
    this.loadRequests();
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
        this.prefillTimesFromSelectedRecord();
      },
      error: () => {
        this.monthRecords.set([]);
        this.calendarLoading.set(false);
      },
    });
  }

  private loadRequests(): void {
    this.loadingRequests.set(true);
    this.regularizationService.getRegularizations({ self: true }).subscribe({
      next: (data) => {
        this.requests.set(Array.isArray(data) ? data : []);
        this.loadingRequests.set(false);
      },
      error: () => {
        this.requests.set([]);
        this.loadingRequests.set(false);
      },
    });
  }

  private prefillTimesFromSelectedRecord(): void {
    const rec = this.selectedDay()?.record;
    if (!rec) return;
    const inVal = toTimeInputValue(rec.check_in);
    const outVal = toTimeInputValue(rec.check_out);
    if (inVal) this.checkInTime = inVal;
    if (outVal) this.checkOutTime = outVal;
  }

  previousMonth(): void {
    const c = this.monthCursor();
    this.monthCursor.set(new Date(c.getFullYear(), c.getMonth() - 1, 1));
    this.loadMonthData();
  }

  nextMonth(): void {
    if (this.isCurrentMonth()) return;
    const c = this.monthCursor();
    this.monthCursor.set(new Date(c.getFullYear(), c.getMonth() + 1, 1));
    this.loadMonthData();
  }

  jumpToToday(): void {
    const now = new Date();
    this.monthCursor.set(new Date(now.getFullYear(), now.getMonth(), 1));
    this.selectedIso.set(this.todayIso);
    this.checkOutDate = this.todayIso;
    this.loadMonthData();
  }

  onSelectDay(cell: SelfAttendanceDayMeta): void {
    this.selectedIso.set(cell.iso);
    this.checkOutDate = cell.iso;
    this.checkInTime = toTimeInputValue(cell.record?.check_in) || '09:00';
    this.checkOutTime = toTimeInputValue(cell.record?.check_out) || '18:00';
  }

  submitRequest(): void {
    const iso = this.selectedIso();
    if (!iso || !this.checkInTime || !this.reason.trim()) {
      this.toastService.error('Please select a date, Time In, and enter a reason.');
      return;
    }

    this.submitting.set(true);
    this.regularizationService
      .createRegularization({
        regularizationDate: iso,
        type: this.requestType,
        checkIn: this.checkInTime,
        checkOut: this.checkOutTime || undefined,
        reason: this.reason.trim(),
      })
      .subscribe({
        next: () => {
          this.toastService.success('Regularization request submitted successfully.');
          this.submitting.set(false);
          this.reason = '';
          this.loadRequests();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Failed to submit regularization request.');
          this.submitting.set(false);
        },
      });
  }

  withdraw(item: RegularizationRequest): void {
    if (this.withdrawingId() === item.id) return;
    this.withdrawingId.set(item.id);
    this.regularizationService.withdrawRegularization(item.id, 'Withdrawn by employee').subscribe({
      next: () => {
        this.toastService.success('Regularization request withdrawn.');
        this.withdrawingId.set(null);
        this.confirmWithdrawId.set(null);
        this.loadRequests();
      },
      error: (err) => {
        this.toastService.error(err?.error?.message || 'Unable to withdraw request.');
        this.withdrawingId.set(null);
      },
    });
  }

  formatDate(iso: string): string {
    return formatLongDate(iso);
  }

  formatSafeTime(val?: string | null): string {
    return formatAttendanceTimeDisplay(val);
  }

  formatType(type: string): string {
    return String(type || '').replace(/_/g, ' ');
  }

  statusBadgeClass(status: string): string {
    if (status === 'approved') return 'bg-emerald-100 text-emerald-700';
    if (status === 'rejected') return 'bg-rose-100 text-rose-700';
    if (status === 'withdrawn') return 'bg-slate-200 text-slate-700';
    return 'bg-amber-100 text-amber-800';
  }
}
