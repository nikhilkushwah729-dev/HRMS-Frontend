import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { formatAdminAttendanceDateHeader } from './admin-attendance.utils';

export interface AdminAttendanceTabOption {
  label: string;
  shortLabel: string;
  route: string;
}

@Component({
  selector: 'app-admin-attendance-top-strip',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="rounded-xl border border-slate-200/80 bg-white shadow-sm">
      <div class="flex flex-col gap-3 p-4 sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="min-w-0">
          <p class="text-[11px] font-black uppercase tracking-[0.18em] text-emerald-600">
            Attendance Management
          </p>
          <div class="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h1 class="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              {{ title }}
            </h1>
            @if (badge) {
              <span class="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                {{ badge }}
              </span>
            }
          </div>
          <p class="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">
            {{ subtitle || formattedToday }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <!-- Mobile / Tablet switcher -->
          <div class="relative min-w-[180px] xl:hidden">
            <select
              [ngModel]="activeRoute"
              (ngModelChange)="navigateTo($event)"
              aria-label="Attendance Section Switcher"
              class="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
            >
              @for (opt of tabs; track opt.route) {
                <option [value]="opt.route">{{ opt.label }}</option>
              }
            </select>
            <svg
              class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>

          @if (secondaryLabel && secondaryRoute) {
            <a
              [routerLink]="secondaryRoute"
              class="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
            >
              {{ secondaryLabel }}
            </a>
          }
          @if (ctaLabel && ctaRoute) {
            <a
              [routerLink]="ctaRoute"
              [queryParams]="ctaQueryParams || null"
              class="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-white shadow-sm transition hover:bg-emerald-700 whitespace-nowrap"
            >
              {{ ctaLabel }}
            </a>
          }
        </div>
      </div>

      <!-- Angular_Web Style Scrollable Tab Bar -->
      <div class="hidden overflow-x-auto border-t border-slate-100 px-4 sm:px-5 xl:block">
        <nav class="flex items-center gap-1" aria-label="Attendance Tabs" role="tablist">
          @for (tab of tabs; track tab.route) {
            <a
              [routerLink]="tab.route"
              role="tab"
              [attr.aria-selected]="activeRoute === tab.route"
              class="inline-flex items-center whitespace-nowrap border-b-2 px-3.5 py-3 text-xs font-bold transition-colors"
              [ngClass]="
                activeRoute === tab.route
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-900'
              "
            >
              {{ tab.shortLabel }}
            </a>
          }
        </nav>
      </div>
    </div>
  `,
})
export class AdminAttendanceTopStripComponent {
  private readonly router = inject(Router);

  @Input() activeRoute = '/attendance';
  @Input() title = 'Attendance Dashboard';
  @Input() subtitle?: string;
  @Input() badge?: string;
  @Input() ctaLabel?: string;
  @Input() ctaRoute?: string;
  @Input() ctaQueryParams?: Record<string, string>;
  @Input() secondaryLabel?: string;
  @Input() secondaryRoute?: string;

  readonly formattedToday = formatAdminAttendanceDateHeader(new Date());

  readonly tabs: AdminAttendanceTabOption[] = [
    { label: 'Attendance Dashboard', shortLabel: 'Dashboard', route: '/attendance' },
    { label: 'All Attendance', shortLabel: 'All', route: '/attendance/list/all' },
    { label: 'Late Comers', shortLabel: 'Late Comers', route: '/attendance/list/late' },
    { label: 'Early Leavers', shortLabel: 'Early Leavers', route: '/attendance/list/early' },
    { label: 'Not Reported', shortLabel: 'Not Reported', route: '/attendance/list/not-reported' },
    { label: 'Overtime / Undertime', shortLabel: 'Overtime', route: '/attendance/list/overtime' },
    { label: 'Pending Approvals', shortLabel: 'Pending', route: '/attendance/list/pending' },
    { label: 'Disapproved', shortLabel: 'Disapproved', route: '/attendance/list/disapproved' },
    { label: 'Shift Calendar', shortLabel: 'Shift Calendar', route: '/attendance/shift-calendar' },
  ];

  navigateTo(route: string): void {
    if (route && route !== this.activeRoute) {
      void this.router.navigateByUrl(route);
    }
  }
}
