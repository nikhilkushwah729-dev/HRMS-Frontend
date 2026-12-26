import { Component, Input, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { formatShortLeaveDate } from './leave.utils';

export interface LeaveStripOption {
  label: string;
  shortLabel: string;
  route: string;
}

@Component({
  selector: 'app-leave-top-strip',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:px-5 sm:py-4">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="min-w-0">
          <p class="truncate text-xs font-semibold text-slate-500 sm:text-sm">
            {{ mode === 'admin' ? 'Leave Management' : employeeName() }}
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

        <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <div class="hidden items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 xl:flex">
            @for (opt of options(); track opt.route) {
              <a
                [routerLink]="opt.route"
                class="rounded-md px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap"
                [ngClass]="
                  activeRoute === opt.route
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                "
              >
                {{ opt.shortLabel }}
              </a>
            }
          </div>

          <div class="relative min-w-[195px]">
            <select
              [ngModel]="activeRoute"
              (ngModelChange)="navigateTo($event)"
              aria-label="Leave Workspace Switcher"
              class="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-9 text-sm font-bold text-slate-800 shadow-xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            >
              @for (opt of options(); track opt.route) {
                <option [value]="opt.route">{{ opt.label }}</option>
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

          @if (ctaLabel && ctaRoute) {
            <a
              [routerLink]="ctaRoute"
              class="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-sm transition hover:bg-emerald-700 whitespace-nowrap"
            >
              {{ ctaLabel }}
            </a>
          }
        </div>
      </div>
    </div>
  `,
})
export class LeaveTopStripComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  @Input() mode: 'self' | 'admin' = 'self';
  @Input() activeRoute = '/self-service/leave';
  @Input() title = 'My Leave';
  @Input() subtitle?: string;
  @Input() badge?: string;
  @Input() ctaLabel?: string;
  @Input() ctaRoute?: string;

  readonly formattedToday = formatShortLeaveDate(new Date());

  readonly employeeName = computed(() => {
    const user = this.authService.getStoredUser();
    const full = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
    return full || user?.email || 'Employee Self Service';
  });

  readonly selfOptions: LeaveStripOption[] = [
    { label: 'My Leave', shortLabel: 'My Leave', route: '/self-service/leave' },
    { label: 'Apply Leave', shortLabel: 'Apply', route: '/self-service/leave/apply' },
    { label: 'Short Day Leave', shortLabel: 'Short Day', route: '/self-service/leave/short-day' },
    { label: 'Time Off', shortLabel: 'Time Off', route: '/self-service/leave/time-off' },
    { label: 'Flexi Holiday', shortLabel: 'Flexi Holiday', route: '/self-service/leave/flexi-holiday' },
  ];

  readonly adminOptions: LeaveStripOption[] = [
    { label: 'Leave Dashboard', shortLabel: 'Dashboard', route: '/leave' },
    { label: 'Leave Requests', shortLabel: 'Requests', route: '/leave/requests' },
    { label: 'On Leave Today', shortLabel: 'On Leave', route: '/leave/on-leave' },
    { label: 'Short Day Leave', shortLabel: 'Short Day', route: '/leave/short-day' },
    { label: 'Time Off', shortLabel: 'Time Off', route: '/leave/time-off' },
    { label: 'Comp-Off', shortLabel: 'Comp-Off', route: '/leave/comp-off' },
    { label: 'Leave Balances', shortLabel: 'Balances', route: '/leave/balances' },
  ];

  options(): LeaveStripOption[] {
    return this.mode === 'admin' ? this.adminOptions : this.selfOptions;
  }

  navigateTo(route: string): void {
    if (route && route !== this.activeRoute) {
      void this.router.navigateByUrl(route);
    }
  }
}
