import { Component, input, computed, signal, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { LanguageService } from '../../../../core/services/language.service';
import { AttendanceStats, TodayAttendance } from '../../../../core/services/attendance.service';

@Component({
  selector: 'app-ess-attendance-center',
  standalone: true,
  imports: [CommonModule, DatePipe],
  template: `
    <div class="flex h-full flex-col overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-slate-200">
      <div class="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div class="flex items-center gap-3">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-50 text-emerald-600">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </div>
          <div class="min-w-0">
            <h2 class="text-base font-black tracking-tight text-slate-900 sm:text-lg">{{ t('selfService.attendanceCenter.title') }}</h2>
            <p class="mt-0.5 text-xs font-semibold text-slate-500">{{ t('selfService.attendanceCenter.subtitle') }}</p>
          </div>
        </div>
        @if (todayStatus()?.shift?.name) {
          <span class="self-start rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-600 sm:self-auto">
            {{ todayStatus()?.shift?.name }}
          </span>
        }
      </div>

      <div class="flex flex-1 flex-col gap-3 p-4">
        <div class="rounded-md border border-slate-200 bg-slate-50 p-3.5">
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">{{ t('selfService.attendanceCenter.liveStatus') }}</p>
              <h3 class="mt-1 text-lg font-black tracking-tight text-slate-900">
                @if (todayStatus()?.is_clocked_out) {
                  Shift Completed
                } @else if (todayStatus()?.is_clocked_in) {
                  {{ t('selfService.attendanceCenter.productiveSession') }}
                } @else {
                  {{ t('selfService.readyToStart') }}
                }
              </h3>
              <div class="mt-1.5 flex items-center gap-2">
                <div
                  class="h-2.5 w-2.5 rounded-full"
                  [ngClass]="
                    todayStatus()?.is_clocked_out
                      ? 'bg-sky-500'
                      : todayStatus()?.is_clocked_in
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-slate-300'
                  "
                ></div>
                <span
                  class="text-xs font-black sm:text-sm"
                  [ngClass]="
                    todayStatus()?.is_clocked_out
                      ? 'text-sky-600'
                      : todayStatus()?.is_clocked_in
                        ? 'text-emerald-600'
                        : 'text-slate-400'
                  "
                >
                  @if (todayStatus()?.is_clocked_out) {
                    Clocked out at {{ (todayStatus()?.check_out | date:'hh:mm a') || '--:--' }}
                  } @else if (todayStatus()?.is_clocked_in) {
                    {{ t('selfService.attendanceCenter.currentlyActive') }}
                  } @else {
                    {{ t('selfService.attendanceCenter.offline') }}
                  }
                </span>
              </div>
            </div>

            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-md"
              [ngClass]="
                todayStatus()?.is_clocked_out
                  ? 'bg-sky-500 text-white'
                  : todayStatus()?.is_clocked_in
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200 text-slate-400'
              "
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div class="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
            <p class="text-[10px] font-black uppercase tracking-[0.16em] text-emerald-700">{{ t('selfService.attendanceCenter.shiftStarted') }}</p>
            <p class="mt-1 text-base font-black text-slate-900">{{ (todayStatus()?.check_in | date:'hh:mm a') || '--:--' }}</p>
          </div>
          <div class="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <p class="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">{{ t('selfService.attendanceCenter.workingHours') }}</p>
            <p class="mt-1 text-base font-black text-slate-900">{{ formattedLiveHours() }}</p>
          </div>
          <div
            class="rounded-md border px-3.5 py-2.5"
            [ngClass]="todayOvertimeHours() > 0 || monthOvertimeHours() > 0 ? 'border-teal-200 bg-teal-50/80' : 'border-slate-200 bg-slate-50'"
          >
            <p class="text-[10px] font-black uppercase tracking-[0.16em]" [ngClass]="todayOvertimeHours() > 0 || monthOvertimeHours() > 0 ? 'text-teal-700' : 'text-slate-400'">
              Overtime
            </p>
            <p class="mt-1 text-base font-black" [ngClass]="todayOvertimeHours() > 0 ? 'text-teal-700' : 'text-slate-900'">
              {{ formatCompactHours(todayOvertimeHours()) }}
            </p>
            <p class="mt-0.5 text-[10px] font-bold text-slate-500">
              Month: {{ formatCompactHours(monthOvertimeHours()) }}
            </p>
          </div>
          <div
            class="rounded-md border px-3.5 py-2.5"
            [ngClass]="todayUndertimeHours() > 0 || monthUndertimeHours() > 0 ? 'border-amber-200 bg-amber-50/80' : 'border-slate-200 bg-slate-50'"
          >
            <p class="text-[10px] font-black uppercase tracking-[0.16em]" [ngClass]="todayUndertimeHours() > 0 || monthUndertimeHours() > 0 ? 'text-amber-700' : 'text-slate-400'">
              Undertime
            </p>
            <p class="mt-1 text-base font-black" [ngClass]="todayUndertimeHours() > 0 ? 'text-amber-700' : 'text-slate-900'">
              {{ formatCompactHours(todayUndertimeHours()) }}
            </p>
            <p class="mt-0.5 text-[10px] font-bold text-slate-500">
              Month: {{ formatCompactHours(monthUndertimeHours()) }}
            </p>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; }
  `]
})
export class EssAttendanceCenterComponent implements OnInit, OnDestroy {
  private languageService = inject(LanguageService);
  todayStatus = input<TodayAttendance | null>(null);
  monthStats = input<AttendanceStats | null>(null);
  readonly t = (key: string, params?: Record<string, string | number | null | undefined>) =>
    this.languageService.t(key, params);

  private timer: any;
  private elapsedSeconds = signal<number>(0);

  ngOnInit() {
    this.startTimer();
  }

  ngOnDestroy() {
    this.stopTimer();
  }

  private startTimer() {
    this.timer = setInterval(() => {
      if (this.todayStatus()?.is_clocked_in && !this.todayStatus()?.is_clocked_out) {
        this.elapsedSeconds.update((s) => s + 1);
      }
    }, 1000);
  }

  private stopTimer() {
    if (this.timer) clearInterval(this.timer);
  }

  liveHoursNumeric = computed(() => {
    this.elapsedSeconds();
    const status = this.todayStatus();
    if (!status?.check_in) return Number(status?.total_work_hours || 0);
    if (status.is_clocked_out) {
      return Number(status.total_work_hours || 0);
    }
    const checkInTime = new Date(status.check_in).getTime();
    if (!Number.isFinite(checkInTime)) return Number(status.total_work_hours || 0);
    const diffMs = Math.max(0, Date.now() - checkInTime);
    return diffMs / (1000 * 60 * 60);
  });

  todayOvertimeHours = computed(() => {
    const status = this.todayStatus();
    const expected = Number(status?.expected_hours || 9);
    const explicit = Number(status?.overtime_hours || 0);
    if (status?.is_clocked_out) return explicit;
    const live = this.liveHoursNumeric();
    return live > expected ? parseFloat((live - expected).toFixed(2)) : explicit;
  });

  todayUndertimeHours = computed(() => {
    const status = this.todayStatus();
    if (!status?.is_clocked_out) return Number(status?.undertime_hours || 0);
    const expected = Number(status?.expected_hours || 9);
    const explicit = status?.undertime_hours;
    if (explicit !== undefined && explicit !== null) return Number(explicit);
    const worked = Number(status?.total_work_hours || 0);
    return worked < expected ? parseFloat((expected - worked).toFixed(2)) : 0;
  });

  monthOvertimeHours = computed(() => Number(this.monthStats()?.overtime_hours || 0));
  monthUndertimeHours = computed(() => Number(this.monthStats()?.undertime_hours || 0));

  formattedLiveHours = computed(() => this.formatTime(this.liveHoursNumeric()));

  formatCompactHours(hours: number): string {
    const safe = Number.isFinite(hours) ? Math.max(hours, 0) : 0;
    const wholeHours = Math.floor(safe);
    const minutes = Math.round((safe - wholeHours) * 60);
    if (minutes === 60) {
      return `${wholeHours + 1}h 00m`;
    }
    return `${wholeHours}h ${minutes.toString().padStart(2, '0')}m`;
  }

  private formatTime(h: number): string {
    const safe = Number.isFinite(h) ? Math.max(h, 0) : 0;
    const hrs = Math.floor(safe);
    const mins = Math.floor((safe - hrs) * 60);
    const secs = Math.floor(((safe - hrs) * 60 - mins) * 60);
    return `${hrs.toString().padStart(2, '0')}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
  }

  formattedWorkHours = computed(() => {
    return this.formatCompactHours(this.todayStatus()?.total_work_hours || 0);
  });
}
