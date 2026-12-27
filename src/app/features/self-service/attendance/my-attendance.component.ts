import {
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, interval } from 'rxjs';
import {
  AttendanceRecord,
  AttendanceService,
  AttendanceStats,
  BreakRecord,
  TodayAttendance,
  formatAttendanceTimeDisplay,
} from '../../../core/services/attendance.service';
import { LeaveRequest, LeaveService } from '../../../core/services/leave.service';
import { OrganizationService } from '../../../core/services/organization.service';
import { FaceRecognitionService } from '../../../core/services/face-recognition.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { AttendancePunchComponent } from '../../attendance/components/attendance-punch.component';
import { AttendanceTopStripComponent } from './attendance-top-strip.component';
import { SelfAttendanceCalendarComponent } from './self-attendance-calendar.component';
import {
  SELF_ATTENDANCE_STATUS_STYLES,
  SelfAttendanceDayMeta,
  SelfAttendanceStatusKey,
  buildMonthCalendarCells,
  exportRecordsToCsv,
  extractCheckInOutPhotos,
  formatDecimalHours,
  formatHoursMinutes,
  formatLongDate,
  openCoordinatesInGoogleMaps,
  parseFaceMatchNumber,
  toLocalIsoDate,
  tryParseIsoDate,
} from './self-attendance.utils';

interface LocationModalState {
  title: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  timestamp: string | null;
  dateLabel: string;
}

interface ImageModalState {
  title: string;
  url: string;
  subtitle: string;
  matchPercent: number | null;
}

@Component({
  selector: 'app-my-attendance',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DatePipe,
    RouterLink,
    AttendanceTopStripComponent,
    SelfAttendanceCalendarComponent,
    AttendancePunchComponent,
  ],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <!-- Sticky Top Strip (Matches Angular_Web app-attendance-top-strips) -->
      <div class="sticky top-0 z-20">
        <app-attendance-top-strip
          route="/self-service/attendance"
          title="My Attendance"
          [showPunchButton]="true"
          [status]="todayStatus()"
          (punchClick)="openPunchModal()"
        ></app-attendance-top-strip>
      </div>

      <!-- Compact Live Shift & Break Status Bar -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <div>
            <p class="text-[10px] font-black uppercase tracking-wider text-slate-400">Today Time In</p>
            <p class="mt-0.5 text-base font-black text-slate-900">{{ formatSafeTime(todayStatus()?.check_in) }}</p>
          </div>
          <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
          </span>
        </div>

        <div class="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <div>
            <p class="text-[10px] font-black uppercase tracking-wider text-slate-400">Today Time Out</p>
            <p class="mt-0.5 text-base font-black text-slate-900">{{ formatSafeTime(todayStatus()?.check_out) }}</p>
          </div>
          <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          </span>
        </div>

        <div class="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <div>
            <p class="text-[10px] font-black uppercase tracking-wider text-slate-400">Logged Today</p>
            <p class="mt-0.5 text-base font-black text-slate-900">{{ formatHours(liveWorkHours()) }}</p>
            @if (todayStatus()?.shift?.name) {
              <p class="text-[11px] font-semibold text-slate-500">{{ todayStatus()?.shift?.name }}</p>
            }
          </div>
          <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </span>
        </div>

        <div class="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <div class="min-w-0">
            <p class="text-[10px] font-black uppercase tracking-wider text-slate-400">Breaks & Actions</p>
            <p class="mt-0.5 text-sm font-black text-slate-900">
              {{ todayStatus()?.break_time_minutes || 0 }} min
              <span class="ml-1 text-xs font-semibold text-slate-400">({{ todayBreaks().length }})</span>
            </p>
          </div>
          <button
            type="button"
            (click)="toggleBreak()"
            [disabled]="breakProcessing() || !todayStatus()?.is_clocked_in || Boolean(todayStatus()?.is_clocked_out)"
            class="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-40"
            [ngClass]="
              isOnBreak()
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            "
          >
            {{ isOnBreak() ? 'End Break' : 'Start Break' }}
          </button>
        </div>
      </div>

      <!-- Main 12-Col Grid: Calendar (7) + Details/Summary Panel (5) -->
      <div class="grid grid-cols-12 items-start gap-4">
        <!-- Left: Attendance Calendar -->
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

        <!-- Right: Attendance Details / Break Logs OR Full Attendance Summary -->
        <div class="col-span-12 flex flex-col gap-4 lg:col-span-5">
          @if (!fullView()) {
            <!-- Attendance Details Card -->
            @if (!showBreakLogs()) {
              <div class="flex flex-col rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <h2 class="text-lg font-black text-slate-900">Attendance Details</h2>
                    @if (selectedDay()) {
                      <p class="mt-0.5 text-sm font-semibold text-slate-500">
                        {{ formatSelectedDate(selectedDay()!.iso) }}
                      </p>
                    }
                  </div>
                  <div class="flex shrink-0 items-center gap-2">
                    @if (selectedDay()?.isToday && todayBreaks().length > 0) {
                      <button
                        type="button"
                        (click)="showBreakLogs.set(true)"
                        class="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
                      >
                        Break Logs ({{ todayBreaks().length }})
                      </button>
                    }
                    <button
                      type="button"
                      (click)="fullView.set(true)"
                      title="Expand Attendance Summary"
                      class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                        <polyline points="15 3 21 3 21 9" />
                        <polyline points="9 21 3 21 3 15" />
                        <line x1="21" y1="3" x2="14" y2="10" />
                        <line x1="3" y1="21" x2="10" y2="14" />
                      </svg>
                    </button>
                  </div>
                </div>

                <hr class="my-3.5 border-slate-100" />

                @if (selectedDay(); as day) {
                  <!-- Status Heading -->
                  <div class="text-center">
                    <span
                      class="inline-flex items-center gap-1.5 rounded-full border px-4 py-1 text-sm font-black"
                      [ngClass]="day.badgeBgClass"
                    >
                      <span class="h-2 w-2 rounded-full" [ngClass]="day.dotClass"></span>
                      {{ day.statusLabel }}
                    </span>
                    @if (day.holidayName) {
                      <p class="mt-1.5 text-sm font-bold text-sky-700">{{ day.holidayName }}</p>
                    }
                    @if (day.leave) {
                      <p class="mt-1.5 text-xs font-semibold text-violet-700">
                        {{ day.leave.leaveType?.typeName || 'Approved Leave' }}
                        @if (day.leave.reason) {
                          <span> — {{ day.leave.reason }}</span>
                        }
                      </p>
                    }
                  </div>

                  <!-- Absent / Weekly Off / Holiday empty state -->
                  @if (day.statusKey === 'absent' || day.statusKey === 'weekend' || day.statusKey === 'holiday' || (day.statusKey === 'upcoming' && !day.record) || (day.statusKey === 'unmarked' && !day.record)) {
                    <div class="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center">
                      <div
                        class="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
                        [ngClass]="{
                          'bg-rose-100 text-rose-600': day.statusKey === 'absent',
                          'bg-slate-200 text-slate-600': day.statusKey === 'weekend' || day.statusKey === 'unmarked' || day.statusKey === 'upcoming',
                          'bg-sky-100 text-sky-600': day.statusKey === 'holiday'
                        }"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                          <rect x="3" y="4" width="18" height="18" rx="2" />
                          <line x1="16" y1="2" x2="16" y2="6" />
                          <line x1="8" y1="2" x2="8" y2="6" />
                          <line x1="3" y1="10" x2="21" y2="10" />
                        </svg>
                      </div>
                      <p class="mt-3 text-sm font-bold text-slate-700">
                        @if (day.statusKey === 'absent') {
                          No attendance recorded for this day.
                        } @else if (day.statusKey === 'weekend') {
                          This is a scheduled weekly off.
                        } @else if (day.statusKey === 'holiday') {
                          Holiday assigned by the organization.
                        } @else if (day.statusKey === 'upcoming') {
                          Upcoming workday — no logs yet.
                        } @else {
                          No attendance punch recorded yet.
                        }
                      </p>
                      @if (todayStatus()?.shift) {
                        <p class="mt-2 text-xs font-semibold text-slate-500">
                          Shift Timing: {{ todayStatus()?.shift?.start_time }} – {{ todayStatus()?.shift?.end_time }}
                        </p>
                      }
                    </div>
                  } @else {
                    <!-- Time In ------ Time Out Timeline -->
                    <div class="mt-5 flex items-center justify-between gap-2">
                      <div class="text-left">
                        <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Time In</p>
                        <p class="mt-0.5 text-lg font-black text-slate-900">
                          {{ formatSafeTime(day.record?.check_in) }}
                        </p>
                      </div>
                      <div class="flex flex-1 items-center justify-center gap-1.5 px-2">
                        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                        <span class="h-px flex-1 border-t-2 border-dashed border-slate-300"></span>
                        <span class="h-1.5 w-1.5 rounded-full bg-rose-500"></span>
                      </div>
                      <div class="text-right">
                        <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Time Out</p>
                        <p class="mt-0.5 text-lg font-black text-slate-900">
                          {{ formatSafeTime(day.record?.check_out) }}
                        </p>
                      </div>
                    </div>

                    <!-- Logged Hours & Overtime / Undertime -->
                    <div class="mt-4 grid grid-cols-2 gap-3">
                      <div class="rounded-lg bg-slate-50 p-3">
                        <p class="text-[11px] font-bold text-slate-500">Logged Hours</p>
                        <p class="mt-1 text-base font-black text-slate-900">
                          {{ formatHours(day.record?.work_hours) }}
                        </p>
                      </div>
                      <div class="rounded-lg bg-slate-50 p-3">
                        <p class="text-[11px] font-bold text-slate-500">
                          {{ (day.record?.undertime_hours || 0) > 0 ? 'Undertime' : 'Overtime' }}
                        </p>
                        <p
                          class="mt-1 text-base font-black"
                          [ngClass]="
                            (day.record?.undertime_hours || 0) > 0
                              ? 'text-rose-600'
                              : (day.record?.overtime_hours || 0) > 0
                                ? 'text-emerald-600'
                                : 'text-slate-700'
                          "
                        >
                          {{
                            (day.record?.undertime_hours || 0) > 0
                              ? '-' + formatHours(day.record?.undertime_hours)
                              : formatHours(day.record?.overtime_hours)
                          }}
                        </p>
                      </div>
                    </div>

                    <!-- Location Details -->
                    <div class="mt-4 border-t border-slate-100 pt-3.5">
                      <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cyan-50 text-cyan-600">
                              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 21s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11z"/><circle cx="12" cy="10" r="3"/></svg>
                            </span>
                            <p class="text-xs font-bold text-slate-800">Punch Location</p>
                          </div>
                          <p class="mt-1.5 break-words text-xs leading-5 text-slate-500">
                            {{ day.record?.location_address || (day.record?.latitude ? day.record?.latitude + ', ' + day.record?.longitude : 'Location not captured for this date.') }}
                          </p>
                        </div>
                        @if (day.record?.latitude || day.record?.location_address) {
                          <button
                            type="button"
                            (click)="openInMaps(day.record?.latitude, day.record?.longitude, day.record?.location_address)"
                            class="shrink-0 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-[11px] font-bold text-cyan-700 transition hover:bg-cyan-100"
                          >
                            View on Map
                          </button>
                        }
                      </div>
                    </div>

                    <!-- Selfie Photos & Face Match % -->
                    @let photos = getDayPhotos(day.record);
                    @let matchPct = getMatchPercent(day.record);
                    @if (photos.inPhoto || photos.outPhoto) {
                      <div class="mt-4 border-t border-slate-100 pt-3.5">
                        <div class="flex items-center justify-between">
                          <p class="text-xs font-bold text-slate-800">Selfie Proof</p>
                          @if (matchPct !== null) {
                            <span
                              class="rounded-full px-2 py-0.5 text-[10px] font-black"
                              [ngClass]="matchPct < 50 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'"
                            >
                              {{ matchPct }}% Matched
                            </span>
                          }
                        </div>
                        <div class="mt-2.5 grid grid-cols-2 gap-3">
                          <button
                            *ngIf="photos.inPhoto"
                            type="button"
                            (click)="openImageModal('Time In Selfie', photos.inPhoto!, day.iso, matchPct)"
                            class="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                          >
                            <img [src]="photos.inPhoto" alt="Time In Selfie" class="h-24 w-full object-cover transition group-hover:scale-105" />
                            <span class="absolute inset-x-0 bottom-0 bg-emerald-600/90 py-0.5 text-[10px] font-black uppercase text-white">Time In</span>
                          </button>
                          <button
                            *ngIf="photos.outPhoto"
                            type="button"
                            (click)="openImageModal('Time Out Selfie', photos.outPhoto!, day.iso, matchPct)"
                            class="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                          >
                            <img [src]="photos.outPhoto" alt="Time Out Selfie" class="h-24 w-full object-cover transition group-hover:scale-105" />
                            <span class="absolute inset-x-0 bottom-0 bg-rose-600/90 py-0.5 text-[10px] font-black uppercase text-white">Time Out</span>
                          </button>
                        </div>
                      </div>
                    }
                  }

                  <!-- Quick Actions -->
                  <div class="mt-auto grid grid-cols-2 gap-2.5 pt-4">
                    <a
                      [routerLink]="['/self-service/attendance/request-regularization']"
                      [queryParams]="{ date: day.isFuture ? null : day.iso }"
                      class="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-700 transition hover:bg-emerald-100"
                    >
                      Regularize
                    </a>
                    <a
                      routerLink="/self-service/leave/apply"
                      class="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-700 transition hover:bg-slate-50"
                    >
                      Apply Leave
                    </a>
                  </div>
                } @else {
                  <div class="flex flex-1 flex-col items-center justify-center py-12 text-center">
                    <div class="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                        <rect x="3" y="4" width="18" height="18" rx="2" />
                        <path d="M16 2v4M8 2v4M3 10h18" />
                      </svg>
                    </div>
                    <p class="mt-3 text-sm font-bold text-slate-700">Select a date to continue</p>
                    <p class="mt-1 max-w-[240px] text-xs text-slate-500">
                      Click any date on the calendar to inspect punch times, photos, locations, and hours.
                    </p>
                  </div>
                }
              </div>
            } @else {
              <!-- Break Logs Sub-View (Mirrors Angular_Web Interim Records) -->
              <div class="flex flex-1 flex-col rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div class="flex items-center gap-3">
                  <button
                    type="button"
                    (click)="showBreakLogs.set(false)"
                    class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100"
                    aria-label="Back to details"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <div>
                    <h2 class="text-lg font-black text-slate-900">Break / Interim Records</h2>
                    <p class="text-xs font-semibold text-slate-500">{{ formatSelectedDate(todayIso) }}</p>
                  </div>
                </div>
                <hr class="my-3.5 border-slate-100" />
                <div class="space-y-2.5 overflow-y-auto">
                  @for (brk of todayBreaks(); track brk.id; let i = $index) {
                    <div class="rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <div class="flex items-center justify-between">
                        <span class="text-xs font-black text-slate-800 capitalize">Record {{ i + 1 }} · {{ brk.type || 'Break' }}</span>
                        <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">
                          {{ brk.duration_minutes ? brk.duration_minutes + ' min' : 'Active' }}
                        </span>
                      </div>
                      <div class="mt-2 flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Start: <strong class="text-slate-900">{{ formatSafeTime(brk.start_time) }}</strong></span>
                        <span>End: <strong class="text-slate-900">{{ brk.end_time ? formatSafeTime(brk.end_time) : 'Ongoing' }}</strong></span>
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Monthly Overtime / Undertime Highlight Card (Full-width Balanced Layout) -->
            <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
              <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div class="flex items-center gap-3.5 min-w-0">
                  <div
                    class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                    [ngClass]="monthlyNetBalance().isUndertime ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </div>
                  <div class="min-w-0">
                    <p
                      class="text-[11px] font-black uppercase tracking-wider"
                      [ngClass]="monthlyNetBalance().isUndertime ? 'text-rose-600' : 'text-emerald-600'"
                    >
                      Net {{ monthlyNetBalance().isUndertime ? 'Undertime' : 'Overtime' }}
                    </p>
                    <p class="mt-0.5 text-2xl font-black tracking-tight text-slate-900">
                      {{ monthlyNetBalance().formatted }}
                    </p>
                    <p class="text-[11px] font-semibold text-slate-400">This month balance</p>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2.5 sm:min-w-[190px]">
                  <div class="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-center">
                    <p class="text-[10px] font-black uppercase tracking-wider text-emerald-700">Overtime</p>
                    <p class="mt-0.5 text-sm font-black text-emerald-900">{{ formatDecimal(monthlySummary().overtimeHours) }}</p>
                  </div>
                  <div class="rounded-lg border border-rose-200/80 bg-rose-50/70 px-3 py-2 text-center">
                    <p class="text-[10px] font-black uppercase tracking-wider text-rose-700">Undertime</p>
                    <p class="mt-0.5 text-sm font-black text-rose-900">{{ formatDecimal(monthlySummary().undertimeHours) }}</p>
                  </div>
                </div>
              </div>
            </div>
          } @else {
            <!-- Full View Attendance Summary Accordion Panel (Matches Angular_Web fullView) -->
            <div class="flex flex-1 flex-col rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
              <div class="flex items-center justify-between gap-3 pb-3">
                <div>
                  <h2 class="text-lg font-black text-slate-900">Attendance Summary</h2>
                  <p class="text-xs font-semibold text-slate-500">{{ monthLabel() }}</p>
                </div>
                <button
                  type="button"
                  (click)="fullView.set(false)"
                  title="Collapse to Attendance Details"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                    <polyline points="4 14 10 14 10 20" />
                    <polyline points="20 10 14 10 14 4" />
                    <line x1="14" y1="10" x2="21" y2="3" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                </button>
              </div>

              <div class="space-y-2.5">
                <div class="flex items-center justify-between rounded-lg border-2 border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-700">
                  <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-emerald-600"></span>Present</span>
                  <span>{{ padCount(monthlySummary().present) }} Days</span>
                </div>

                <div class="flex items-center justify-between rounded-lg border-2 border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-700">
                  <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-rose-600"></span>Absent</span>
                  <span>{{ padCount(monthlySummary().absent) }} Days</span>
                </div>

                <!-- Expandable Weekly Off -->
                <div class="overflow-hidden rounded-lg border-2 border-slate-200 bg-slate-50">
                  <button
                    type="button"
                    (click)="toggleAccordion('weeklyOff')"
                    class="flex w-full items-center justify-between px-3.5 py-2.5 text-sm font-bold text-slate-700"
                  >
                    <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-slate-400"></span>Weekly Off</span>
                    <span class="flex items-center gap-2">
                      <span>{{ padCount(monthlySummary().weekend) }} Days</span>
                      <svg class="h-3.5 w-3.5 transition-transform" [class.rotate-90]="openAccordion() === 'weeklyOff'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
                    </span>
                  </button>
                  @if (openAccordion() === 'weeklyOff') {
                    <div class="border-t border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600">
                      Scheduled Saturdays & Sundays: <strong class="text-slate-900">{{ padCount(monthlySummary().weekend) }}</strong>
                    </div>
                  }
                </div>

                <!-- Expandable Leave -->
                <div class="overflow-hidden rounded-lg border-2 border-amber-200 bg-amber-50">
                  <button
                    type="button"
                    (click)="toggleAccordion('leave')"
                    class="flex w-full items-center justify-between px-3.5 py-2.5 text-sm font-bold text-amber-800"
                  >
                    <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-amber-500"></span>Leave</span>
                    <span class="flex items-center gap-2">
                      <span>{{ padCount(monthlySummary().leaveFull + monthlySummary().leaveHalf) }} Days</span>
                      <svg class="h-3.5 w-3.5 transition-transform" [class.rotate-90]="openAccordion() === 'leave'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
                    </span>
                  </button>
                  @if (openAccordion() === 'leave') {
                    <div class="flex items-center justify-between border-t border-amber-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600">
                      <span>Full Day: <strong class="text-slate-900">{{ padCount(monthlySummary().leaveFull) }}</strong></span>
                      <span>Half Day: <strong class="text-slate-900">{{ padCount(monthlySummary().leaveHalf) }}</strong></span>
                    </div>
                  }
                </div>

                <div class="flex items-center justify-between rounded-lg border-2 border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-sm font-bold text-amber-700">
                  <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-amber-400"></span>Late Arrivals</span>
                  <span>{{ padCount(monthlySummary().late) }} Days</span>
                </div>

                <div class="flex items-center justify-between rounded-lg border-2 border-orange-200 bg-orange-50 px-3.5 py-2.5 text-sm font-bold text-orange-700">
                  <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-orange-500"></span>Half Day</span>
                  <span>{{ padCount(monthlySummary().halfDay) }} Days</span>
                </div>

                <div class="flex items-center justify-between rounded-lg border-2 border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm font-bold text-sky-700">
                  <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-sky-500"></span>Holiday</span>
                  <span>{{ padCount(monthlySummary().holiday) }} Days</span>
                </div>

                <div class="flex items-center justify-between rounded-lg border-2 border-violet-200 bg-violet-50 px-3.5 py-2.5 text-sm font-bold text-violet-700">
                  <span class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-violet-600"></span>Total Worked</span>
                  <span>{{ formatDecimal(monthlySummary().totalHours) }}</span>
                </div>
              </div>
            </div>
          }
        </div>

        <!-- Bottom: Attendance Records Data Table (col-span-12) -->
        <div class="col-span-12">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 class="text-lg font-black text-slate-900">Attendance Records</h2>
                <p class="mt-0.5 text-xs font-medium text-slate-500">
                  Showing {{ filteredRecords().length }} record(s) for {{ recordsScope() === 'month' ? monthLabel() : 'all loaded history' }}
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <!-- Search -->
                <div class="relative min-w-[180px] flex-1 sm:flex-initial">
                  <svg class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                  <input
                    type="text"
                    [ngModel]="searchQuery()"
                    (ngModelChange)="onSearchChange($event)"
                    placeholder="Search date, shift, status..."
                    class="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white"
                  />
                </div>

                <!-- Status Filter -->
                <select
                  [ngModel]="statusFilter()"
                  (ngModelChange)="onStatusFilterChange($event)"
                  class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-emerald-500"
                >
                  <option value="">All Status</option>
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="half_day">Half Day</option>
                  <option value="absent">Absent</option>
                  <option value="on_leave">On Leave</option>
                  <option value="holiday">Holiday</option>
                  <option value="weekend">Weekly Off</option>
                </select>

                <!-- Scope Switch -->
                <button
                  type="button"
                  (click)="toggleRecordsScope()"
                  class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-white"
                >
                  {{ recordsScope() === 'month' ? 'This Month' : 'All Records' }}
                </button>

                <!-- Export CSV -->
                <button
                  type="button"
                  (click)="exportCsv()"
                  [disabled]="filteredRecords().length === 0"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-40"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Export CSV
                </button>

                <!-- Print -->
                <button
                  type="button"
                  (click)="printRecords()"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                  Print
                </button>
              </div>
            </div>

            <div class="mt-4 overflow-x-auto">
              <table class="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-100 bg-slate-50/80">
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Shift</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Time In</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Time Out</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Photos (In / Out)</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Logged Hrs</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">OT / UT</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                    <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @if (recordsLoading()) {
                    @for (s of [1, 2, 3, 4, 5]; track s) {
                      <tr class="animate-pulse">
                        <td class="px-4 py-3.5"><div class="h-3 w-20 rounded bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="h-3 w-20 rounded bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="h-3 w-16 rounded bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="h-3 w-16 rounded bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="h-8 w-16 rounded bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="h-3 w-14 rounded bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="h-3 w-14 rounded bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="h-5 w-16 rounded-full bg-slate-200"></div></td>
                        <td class="px-4 py-3.5"><div class="ml-auto h-6 w-16 rounded bg-slate-200"></div></td>
                      </tr>
                    }
                  } @else if (paginatedRecords().length === 0) {
                    <tr>
                      <td colspan="9" class="px-4 py-12 text-center text-sm font-semibold text-slate-400">
                        No attendance records match the current filter.
                      </td>
                    </tr>
                  } @else {
                    @for (rec of paginatedRecords(); track rec.id) {
                      <tr class="transition-colors hover:bg-slate-50/70">
                        <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                          {{ rec.date | date:'dd MMM yyyy' }}
                        </td>
                        <td class="px-4 py-3 text-slate-600 whitespace-nowrap" [attr.title]="rec.shift_name || 'Assigned Shift'">
                          {{ rec.shift_name || todayStatus()?.shift?.name || 'General' }}
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <div class="flex items-center gap-1.5">
                            <span class="font-bold text-slate-900">{{ formatSafeTime(rec.check_in) }}</span>
                            @if (rec.latitude || rec.location_address) {
                              <button
                                type="button"
                                (click)="openLocationModal(rec, 'in')"
                                title="View Time In Location"
                                class="text-cyan-600 transition hover:text-cyan-800"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 21s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11z"/><circle cx="12" cy="10" r="3"/></svg>
                              </button>
                            }
                          </div>
                          @if (rec.is_late) {
                            <span class="text-[10px] font-black uppercase text-amber-600">Late</span>
                          }
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <div class="flex items-center gap-1.5">
                            <span class="font-bold text-slate-900">{{ formatSafeTime(rec.check_out) }}</span>
                            @if (rec.check_out && (rec.latitude || rec.location_address)) {
                              <button
                                type="button"
                                (click)="openLocationModal(rec, 'out')"
                                title="View Time Out Location"
                                class="text-cyan-600 transition hover:text-cyan-800"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 21s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11z"/><circle cx="12" cy="10" r="3"/></svg>
                              </button>
                            }
                          </div>
                        </td>
                        <td class="px-4 py-3">
                          @let rPhotos = getDayPhotos(rec);
                          @let rMatch = getMatchPercent(rec);
                          <div class="flex items-center gap-1.5">
                            @if (rPhotos.inPhoto) {
                              <button
                                type="button"
                                (click)="openImageModal('Time In Photo', rPhotos.inPhoto!, rec.date, rMatch)"
                                class="relative h-9 w-9 overflow-hidden rounded-md border border-slate-200 transition hover:scale-105"
                              >
                                <img [src]="rPhotos.inPhoto" alt="In" class="h-full w-full object-cover" />
                                <span class="absolute inset-x-0 bottom-0 bg-emerald-600/90 text-[7px] font-black text-white text-center">IN</span>
                              </button>
                            } @else {
                              <span class="flex h-9 w-9 items-center justify-center rounded-md border border-dashed border-slate-200 text-[9px] font-bold text-slate-300">IN</span>
                            }
                            @if (rPhotos.outPhoto) {
                              <button
                                type="button"
                                (click)="openImageModal('Time Out Photo', rPhotos.outPhoto!, rec.date, rMatch)"
                                class="relative h-9 w-9 overflow-hidden rounded-md border border-slate-200 transition hover:scale-105"
                              >
                                <img [src]="rPhotos.outPhoto" alt="Out" class="h-full w-full object-cover" />
                                <span class="absolute inset-x-0 bottom-0 bg-rose-600/90 text-[7px] font-black text-white text-center">OUT</span>
                              </button>
                            } @else {
                              <span class="flex h-9 w-9 items-center justify-center rounded-md border border-dashed border-slate-200 text-[9px] font-bold text-slate-300">OUT</span>
                            }
                            @if (rMatch !== null) {
                              <span
                                class="ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                                [ngClass]="rMatch < 50 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'"
                              >
                                {{ rMatch }}%
                              </span>
                            }
                          </div>
                        </td>
                        <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                          {{ formatHours(rec.work_hours) }}
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          @if ((rec.undertime_hours || 0) > 0) {
                            <span class="font-bold text-rose-600">-{{ formatHours(rec.undertime_hours) }}</span>
                          } @else if ((rec.overtime_hours || 0) > 0) {
                            <span class="font-bold text-emerald-600">+{{ formatHours(rec.overtime_hours) }}</span>
                          } @else {
                            <span class="text-slate-400">00h 00m</span>
                          }
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span
                            class="inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black capitalize"
                            [ngClass]="getStatusBadgeClass(rec.status)"
                          >
                            {{ formatStatusText(rec.status) }}
                          </span>
                        </td>
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          <a
                            [routerLink]="['/self-service/attendance/request-regularization']"
                            [queryParams]="{ date: rec.date }"
                            class="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            Regularize
                          </a>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>

            <!-- Pagination Footer -->
            @if (!recordsLoading() && filteredRecords().length > 0) {
              <div class="mt-4 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 sm:flex-row">
                <div class="flex items-center gap-2">
                  <span>Show</span>
                  <select
                    [ngModel]="pageSize()"
                    (ngModelChange)="onPageSizeChange($event)"
                    class="rounded-md border border-slate-200 bg-white px-2 py-1 font-bold text-slate-700 outline-none"
                  >
                    <option [ngValue]="10">10</option>
                    <option [ngValue]="25">25</option>
                    <option [ngValue]="50">50</option>
                  </select>
                  <span>of {{ filteredRecords().length }} entries</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    [disabled]="currentPage() === 1"
                    (click)="currentPage.set(currentPage() - 1)"
                    class="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span class="px-2 font-black text-slate-800">{{ currentPage() }} / {{ totalPages() }}</span>
                  <button
                    type="button"
                    [disabled]="currentPage() >= totalPages()"
                    (click)="currentPage.set(currentPage() + 1)"
                    class="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    </div>

    <!-- Image Preview Lightbox Modal -->
    @if (imageModal(); as img) {
      <div class="fixed inset-0 z-[10050] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
        <div class="fixed inset-0" (click)="imageModal.set(null)"></div>
        <div class="relative z-10 w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 class="text-sm font-black text-slate-900">{{ img.title }}</h3>
              <p class="text-[11px] font-medium text-slate-500">{{ img.subtitle }}</p>
            </div>
            <button type="button" (click)="imageModal.set(null)" class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="flex flex-col items-center bg-slate-950 p-4">
            <img [src]="img.url" [alt]="img.title" class="max-h-[60vh] w-auto rounded-lg object-contain" />
          </div>
          @if (img.matchPercent !== null) {
            <div class="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-xs">
              <span class="font-semibold text-slate-500">Face Match Score</span>
              <span class="font-black" [ngClass]="img.matchPercent < 50 ? 'text-rose-600' : 'text-emerald-600'">
                {{ img.matchPercent }}% Matched
              </span>
            </div>
          }
        </div>
      </div>
    }

    <!-- Location Details Modal -->
    @if (locationModal(); as loc) {
      <div class="fixed inset-0 z-[10050] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
        <div class="fixed inset-0" (click)="locationModal.set(null)"></div>
        <div class="relative z-10 w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div>
              <h3 class="text-sm font-black text-slate-900">{{ loc.title }}</h3>
              <p class="text-[11px] font-medium text-slate-500">{{ loc.dateLabel }}</p>
            </div>
            <button type="button" (click)="locationModal.set(null)" class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="space-y-4 p-5">
            <div class="flex items-start gap-3">
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-50 text-cyan-600">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 21s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11z"/><circle cx="12" cy="10" r="3"/></svg>
              </span>
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-900">Address</p>
                <p class="mt-0.5 break-words text-sm text-slate-600">{{ loc.address || 'Coordinates recorded' }}</p>
              </div>
            </div>
            @if (loc.latitude !== null && loc.longitude !== null) {
              <div class="rounded-lg bg-slate-50 px-3.5 py-2.5">
                <p class="text-[10px] font-black uppercase tracking-wider text-slate-400">Geo Coordinates</p>
                <p class="mt-0.5 font-mono text-sm font-bold text-slate-800">{{ loc.latitude }}, {{ loc.longitude }}</p>
              </div>
            }
            <div class="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                (click)="locationModal.set(null)"
                class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                (click)="openInMaps(loc.latitude, loc.longitude, loc.address); locationModal.set(null)"
                class="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700"
              >
                Open in Google Maps
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Mark Attendance Camera Modal (Fully Responsive) -->
    @if (showPunchModal()) {
      <div class="fixed inset-0 z-[10040] flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true">
        <div class="fixed inset-0" (click)="showPunchModal.set(false)"></div>
        <div class="relative z-10 flex max-h-[96dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[92dvh] sm:max-w-4xl sm:rounded-2xl">
          <div class="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/90 px-4 py-3 sm:px-5 sm:py-3.5">
            <div class="min-w-0">
              <h3 class="truncate text-base font-black text-slate-900 sm:text-lg">Mark Attendance</h3>
              <p class="truncate text-[11px] font-medium text-slate-500 sm:text-xs">Smart camera capture &amp; location verification</p>
            </div>
            <button type="button" (click)="showPunchModal.set(false)" aria-label="Close camera modal" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-700">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
            <app-attendance-punch (punchSuccess)="onPunchSuccess()"></app-attendance-punch>
          </div>
        </div>
      </div>
    }
  `,
})
export class MyAttendanceComponent implements OnInit {
  private readonly attendanceService = inject(AttendanceService);
  private readonly leaveService = inject(LeaveService);
  private readonly orgService = inject(OrganizationService);
  private readonly faceService = inject(FaceRecognitionService);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly Boolean = Boolean;
  readonly todayIso = toLocalIsoDate(new Date());

  readonly todayStatus = signal<TodayAttendance | null>(null);
  readonly todayBreaks = signal<BreakRecord[]>([]);
  readonly monthlyStats = signal<AttendanceStats | null>(null);
  readonly monthRecords = signal<AttendanceRecord[]>([]);
  readonly allRecords = signal<AttendanceRecord[]>([]);
  readonly leaveHistory = signal<LeaveRequest[]>([]);
  readonly holidayMap = signal<Map<string, string>>(new Map());

  readonly monthCursor = signal<Date>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly selectedIso = signal<string | null>(toLocalIsoDate(new Date()));
  readonly calendarLoading = signal(true);
  readonly recordsLoading = signal(true);
  readonly fullView = signal(false);
  readonly showBreakLogs = signal(false);
  readonly openAccordion = signal<string | null>(null);
  readonly breakProcessing = signal(false);
  readonly showPunchModal = signal(false);
  readonly liveTick = signal(Date.now());

  readonly searchQuery = signal('');
  readonly statusFilter = signal('');
  readonly recordsScope = signal<'month' | 'all'>('month');
  readonly pageSize = signal(10);
  readonly currentPage = signal(1);

  readonly imageModal = signal<ImageModalState | null>(null);
  readonly locationModal = signal<LocationModalState | null>(null);

  readonly monthLabel = computed(() =>
    this.monthCursor().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  );

  readonly isOnBreak = computed(() => this.todayStatus()?.current_status === 'on_break');

  readonly liveWorkHours = computed(() => {
    const status = this.todayStatus();
    if (!status) return 0;
    const base = Number(status.total_work_hours ?? 0);
    if (status.is_clocked_in && !status.is_clocked_out && status.check_in) {
      const start = new Date(status.check_in).getTime();
      if (Number.isFinite(start)) {
        const elapsedHours = Math.max(0, (this.liveTick() - start) / (1000 * 60 * 60));
        const breakHours = Number(status.break_time_minutes ?? 0) / 60;
        return Math.max(base, elapsedHours - breakHours);
      }
    }
    return base;
  });

  readonly calendarCells = computed(() =>
    buildMonthCalendarCells({
      monthCursor: this.monthCursor(),
      records: this.monthRecords(),
      leaves: this.leaveHistory(),
      holidays: this.holidayMap(),
    }),
  );

  readonly selectedDay = computed<SelfAttendanceDayMeta | null>(() => {
    const iso = this.selectedIso();
    if (!iso) return null;
    return this.calendarCells().find((c) => c.inCurrentMonth && c.iso === iso) ?? null;
  });

  readonly monthlySummary = computed(() => {
    const cells = this.calendarCells().filter((c) => c.inCurrentMonth);
    let present = 0;
    let absent = 0;
    let late = 0;
    let halfDay = 0;
    let leaveFull = 0;
    let leaveHalf = 0;
    let holiday = 0;
    let weekend = 0;
    let totalHours = 0;
    let overtimeHours = 0;
    let undertimeHours = 0;

    for (const cell of cells) {
      if (cell.statusKey === 'present') present++;
      else if (cell.statusKey === 'late') {
        present++;
        late++;
      } else if (cell.statusKey === 'absent') absent++;
      else if (cell.statusKey === 'half_day') {
        halfDay++;
        present++;
      } else if (cell.statusKey === 'first_half' || cell.statusKey === 'second_half') leaveHalf++;
      else if (cell.statusKey === 'leave') leaveFull++;
      else if (cell.statusKey === 'holiday') holiday++;
      else if (cell.statusKey === 'weekend') weekend++;

      if (cell.record) {
        totalHours += Number(cell.record.work_hours ?? 0);
        overtimeHours += Number(cell.record.overtime_hours ?? 0);
        undertimeHours += Number(cell.record.undertime_hours ?? 0);
      }
    }

    const stats = this.monthlyStats();
    return {
      present,
      absent,
      late,
      halfDay,
      leaveFull,
      leaveHalf,
      holiday,
      weekend,
      totalHours,
      overtimeHours: Math.max(overtimeHours, Number(stats?.overtime_hours ?? 0)),
      undertimeHours: Math.max(undertimeHours, Number(stats?.undertime_hours ?? 0)),
    };
  });

  readonly monthlyNetBalance = computed(() => {
    const s = this.monthlySummary();
    const diff = s.overtimeHours - s.undertimeHours;
    const isUndertime = diff < 0;
    return {
      isUndertime,
      formatted: `${isUndertime ? '-' : ''}${formatHoursMinutes(Math.abs(diff))}`,
    };
  });

  readonly filteredRecords = computed(() => {
    const source = this.recordsScope() === 'month' ? this.monthRecords() : this.allRecords();
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter().trim().toLowerCase();

    return [...source]
      .filter((r) => {
        if (status && String(r.status || '').toLowerCase() !== status) return false;
        if (!q) return true;
        return [r.date, r.status, r.shift_name, r.location_address]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredRecords().length / this.pageSize())));

  readonly paginatedRecords = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredRecords().slice(start, start + this.pageSize());
  });

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.imageModal.set(null);
    this.locationModal.set(null);
    this.showPunchModal.set(false);
  }

  ngOnInit(): void {
    this.loadCoreData();
    this.loadMonthRecords();
    this.loadAllRecords();

    interval(30000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.liveTick.set(Date.now()));
  }

  private loadCoreData(): void {
    this.attendanceService.getTodayAttendance().subscribe({
      next: (data) => this.todayStatus.set(data),
      error: () => this.todayStatus.set(null),
    });

    this.attendanceService.getTodayBreaks().subscribe({
      next: (breaks) => this.todayBreaks.set(Array.isArray(breaks) ? breaks : []),
      error: () => this.todayBreaks.set([]),
    });

    this.attendanceService.getAttendanceStats('month').subscribe({
      next: (stats) => this.monthlyStats.set(stats),
      error: () => this.monthlyStats.set(null),
    });

    this.leaveService.getLeaveHistory().subscribe({
      next: (leaves) => this.leaveHistory.set(Array.isArray(leaves) ? leaves : []),
      error: () => this.leaveHistory.set([]),
    });

    this.orgService.getHolidays().subscribe({
      next: (holidays) => {
        const map = new Map<string, string>();
        for (const h of holidays || []) {
          const iso = tryParseIsoDate((h as any)?.date || (h as any)?.holidayDate);
          if (iso) map.set(iso, String((h as any)?.name || (h as any)?.title || 'Holiday'));
        }
        this.holidayMap.set(map);
      },
      error: () => this.holidayMap.set(new Map()),
    });
  }

  private loadMonthRecords(): void {
    this.calendarLoading.set(true);
    const cursor = this.monthCursor();
    this.attendanceService.getMonthlyAttendance(cursor.getFullYear(), cursor.getMonth() + 1).subscribe({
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

  private loadAllRecords(): void {
    this.recordsLoading.set(true);
    this.attendanceService.getAttendanceHistory().subscribe({
      next: (records) => {
        this.allRecords.set(Array.isArray(records) ? records : []);
        this.recordsLoading.set(false);
      },
      error: () => {
        this.allRecords.set([]);
        this.recordsLoading.set(false);
      },
    });
  }

  previousMonth(): void {
    const c = this.monthCursor();
    this.monthCursor.set(new Date(c.getFullYear(), c.getMonth() - 1, 1));
    this.selectedIso.set(null);
    this.showBreakLogs.set(false);
    this.currentPage.set(1);
    this.loadMonthRecords();
  }

  nextMonth(): void {
    const c = this.monthCursor();
    this.monthCursor.set(new Date(c.getFullYear(), c.getMonth() + 1, 1));
    this.selectedIso.set(null);
    this.showBreakLogs.set(false);
    this.currentPage.set(1);
    this.loadMonthRecords();
  }

  jumpToToday(): void {
    const now = new Date();
    this.monthCursor.set(new Date(now.getFullYear(), now.getMonth(), 1));
    this.selectedIso.set(toLocalIsoDate(now));
    this.showBreakLogs.set(false);
    this.currentPage.set(1);
    this.loadMonthRecords();
  }

  onSelectDay(cell: SelfAttendanceDayMeta): void {
    this.selectedIso.set(cell.iso);
    this.showBreakLogs.set(false);
  }

  toggleAccordion(key: string): void {
    this.openAccordion.update((cur) => (cur === key ? null : key));
  }

  toggleBreak(): void {
    if (this.breakProcessing()) return;
    this.breakProcessing.set(true);
    const req$ = this.isOnBreak()
      ? this.attendanceService.endBreak()
      : this.attendanceService.startBreak({ type: 'break' });

    req$.subscribe({
      next: () => {
        this.toastService.success(this.isOnBreak() ? 'Break ended.' : 'Break started.');
        this.breakProcessing.set(false);
        this.loadCoreData();
      },
      error: (err) => {
        this.toastService.error(err?.error?.message || 'Unable to update break status.');
        this.breakProcessing.set(false);
      },
    });
  }

  async openPunchModal(): Promise<void> {
    const user = this.authService.getStoredUser();
    const employeeId = Number(user?.employeeId ?? user?.id ?? 0);
    if (!employeeId) {
      this.toastService.error('User information not found.');
      return;
    }

    if (!this.orgService.isModuleEnabled('facerecognition')) {
      this.showPunchModal.set(true);
      return;
    }

    try {
      const registered = await firstValueFrom(this.faceService.hasRegisteredFace(employeeId));
      if (!registered) {
        this.toastService.info('Please register your face first to mark attendance.');
        void this.router.navigate(['/face-registration'], {
          queryParams: { returnUrl: '/self-service/attendance' },
        });
        return;
      }
      this.showPunchModal.set(true);
    } catch {
      this.toastService.info('Please register your face first to mark attendance.');
      void this.router.navigate(['/face-registration'], {
        queryParams: { returnUrl: '/self-service/attendance' },
      });
    }
  }

  private punchCloseTimer?: ReturnType<typeof setTimeout>;

  onPunchSuccess(): void {
    if (this.punchCloseTimer) clearTimeout(this.punchCloseTimer);
    this.punchCloseTimer = setTimeout(() => {
      this.punchCloseTimer = undefined;
      this.showPunchModal.set(false);
      this.loadCoreData();
      this.loadMonthRecords();
      this.loadAllRecords();
    }, 1000);
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.currentPage.set(1);
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter.set(value);
    this.currentPage.set(1);
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(Number(size) || 10);
    this.currentPage.set(1);
  }

  toggleRecordsScope(): void {
    this.recordsScope.update((s) => (s === 'month' ? 'all' : 'month'));
    this.currentPage.set(1);
  }

  exportCsv(): void {
    const rows = this.filteredRecords();
    if (!rows.length) return;
    exportRecordsToCsv(rows, `my-attendance-${this.monthLabel().replace(/\s+/g, '-').toLowerCase()}.csv`);
    this.toastService.success('Attendance records exported to CSV.');
  }

  printRecords(): void {
    window.print();
  }

  openImageModal(title: string, url: string, date: string, matchPercent: number | null): void {
    this.imageModal.set({
      title,
      url,
      subtitle: formatLongDate(date),
      matchPercent,
    });
  }

  openLocationModal(record: AttendanceRecord, type: 'in' | 'out'): void {
    this.locationModal.set({
      title: type === 'in' ? 'Time In Location' : 'Time Out Location',
      address: record.location_address || '',
      latitude: record.latitude ?? null,
      longitude: record.longitude ?? null,
      timestamp: type === 'in' ? record.check_in : record.check_out,
      dateLabel: formatLongDate(record.date),
    });
  }

  openInMaps(lat?: number | null, lng?: number | null, address?: string | null): void {
    openCoordinatesInGoogleMaps(lat, lng, address);
  }

  getDayPhotos(record: AttendanceRecord | null) {
    return extractCheckInOutPhotos(record);
  }

  getMatchPercent(record: AttendanceRecord | null): number | null {
    return parseFaceMatchNumber(record);
  }

  formatSelectedDate(iso: string): string {
    return formatLongDate(iso);
  }

  formatSafeTime(value?: string | null): string {
    return formatAttendanceTimeDisplay(value);
  }

  formatHours(hours?: number | null): string {
    return formatHoursMinutes(hours);
  }

  formatDecimal(hours?: number | null): string {
    return formatDecimalHours(hours);
  }

  padCount(count: number): string {
    return String(count || 0).padStart(2, '0');
  }

  formatStatusText(status?: string | null): string {
    return String(status || 'present').replace(/_/g, ' ');
  }

  getStatusBadgeClass(status?: string | null): string {
    const key = String(status || 'present').toLowerCase();
    const mapped: SelfAttendanceStatusKey =
      key === 'on_leave' ? 'leave' :
      key === 'half_day' ? 'half_day' :
      key === 'absent' ? 'absent' :
      key === 'late' ? 'late' :
      key === 'holiday' ? 'holiday' :
      key === 'weekend' ? 'weekend' :
      'present';
    return SELF_ATTENDANCE_STATUS_STYLES[mapped].badgeBgClass;
  }
}
