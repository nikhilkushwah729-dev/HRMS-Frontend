import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TodayAttendance } from '../../../core/services/attendance.service';
import { formatShortDateHeader } from './self-attendance.utils';

export interface AttendanceStripOption {
  label: string;
  value: string;
  shortLabel: string;
}

@Component({
  selector: 'app-attendance-top-strip',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:px-5 sm:py-4">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <!-- Left: Employee Name, Title, Date (Matches Angular_Web app-attendance-top-strips) -->
        <div class="min-w-0">
          <p class="truncate text-xs font-semibold text-slate-500 sm:text-sm">
            {{ employeeName() }}
          </p>
          <div class="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h1 class="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              {{ pageTitle() }}
            </h1>
            @if (todayStatus()) {
              <span
                class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                [ngClass]="
                  todayStatus()?.is_clocked_out
                    ? 'border-sky-200 bg-sky-50 text-sky-700'
                    : todayStatus()?.is_clocked_in
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                "
              >
                <span
                  class="h-1.5 w-1.5 rounded-full"
                  [ngClass]="
                    todayStatus()?.is_clocked_out
                      ? 'bg-sky-500'
                      : todayStatus()?.is_clocked_in
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-amber-500'
                  "
                ></span>
                {{
                  todayStatus()?.is_clocked_out
                    ? 'Shift Completed'
                    : todayStatus()?.is_clocked_in
                      ? 'Clocked In'
                      : 'Not Clocked In'
                }}
              </span>
            }
          </div>
          <p class="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">
            {{ formattedToday }}
          </p>
        </div>

        <!-- Right: Quick Switch Pills + Dropdown Selector + Mark Attendance CTA -->
        <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <!-- Desktop Quick Nav Pills -->
          <div class="hidden items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 xl:flex">
            @for (opt of options; track opt.value) {
              <a
                [routerLink]="opt.value"
                class="rounded-md px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap"
                [ngClass]="
                  route === opt.value
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                "
              >
                {{ opt.shortLabel }}
              </a>
            }
          </div>

          <!-- Dropdown Selector (Exact Angular_Web UX) -->
          <div class="relative min-w-[195px]">
            <select
              [ngModel]="route"
              (ngModelChange)="onSelectRoute($event)"
              aria-label="Attendance Workspace Switcher"
              class="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-9 text-sm font-bold text-slate-800 shadow-xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            >
              @for (opt of options; track opt.value) {
                <option [value]="opt.value">{{ opt.label }}</option>
              }
            </select>
            <svg
              class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>

          <!-- Mark Attendance Punch Button -->
          @if (showPunchButton) {
            <button
              type="button"
              (click)="punchClick.emit()"
              [disabled]="Boolean(todayStatus()?.is_clocked_out)"
              class="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300"
              [ngClass]="
                todayStatus()?.is_clocked_in && !todayStatus()?.is_clocked_out
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              "
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                @if (todayStatus()?.is_clocked_in && !todayStatus()?.is_clocked_out) {
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                } @else {
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                }
              </svg>
              <span>{{
                todayStatus()?.is_clocked_out
                  ? 'Done Today'
                  : todayStatus()?.is_clocked_in
                    ? 'Time Out'
                    : 'Mark Attendance'
              }}</span>
            </button>
          }
        </div>
      </div>
    </div>
  `,
})
export class AttendanceTopStripComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  @Input() route = '/self-service/attendance';
  @Input() title?: string;
  @Input() showPunchButton = false;
  @Input() status: TodayAttendance | null = null;
  @Output() punchClick = new EventEmitter<void>();

  readonly formattedToday = formatShortDateHeader(new Date());
  readonly employeeName = signal('Employee');
  readonly todayStatus = computed(() => this.status);

  readonly options: AttendanceStripOption[] = [
    { label: 'My Attendance', shortLabel: 'My Attendance', value: '/self-service/attendance' },
    { label: 'Request Regularization', shortLabel: 'Regularization', value: '/self-service/attendance/request-regularization' },
    { label: 'My Overtime', shortLabel: 'Overtime', value: '/self-service/attendance/my-overtime' },
    { label: 'Shift Change', shortLabel: 'Shift Change', value: '/self-service/attendance/shift-change' },
  ];

  protected readonly Boolean = Boolean;

  pageTitle(): string {
    if (this.title) return this.title;
    const match = this.options.find((opt) => opt.value === this.route);
    return match?.label || 'My Attendance';
  }

  ngOnInit(): void {
    const user = this.authService.getStoredUser();
    if (user) {
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
      this.employeeName.set(fullName || user.email || 'Employee');
    }
  }

  onSelectRoute(target: string): void {
    if (target && target !== this.route) {
      void this.router.navigateByUrl(target);
    }
  }
}
