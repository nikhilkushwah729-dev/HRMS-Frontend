import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

export interface PayrollStripOption {
  label: string;
  shortLabel: string;
  route: string;
}

@Component({
  selector: 'app-payroll-top-strip',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="rounded-xl border border-slate-200/80 bg-white shadow-sm">
      <div class="flex flex-col gap-3 p-4 sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="min-w-0">
          <p class="text-[11px] font-black uppercase tracking-[0.18em] text-fuchsia-600">
            Payroll Management
          </p>
          <h1 class="mt-0.5 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
            {{ title }}
          </h1>
          @if (subtitle) {
            <p class="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">{{ subtitle }}</p>
          }
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="relative min-w-[180px] lg:hidden">
            <select
              [ngModel]="activeRoute"
              (ngModelChange)="navigateTo($event)"
              aria-label="Payroll Section Switcher"
              class="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-xs font-bold text-slate-800 outline-none focus:border-fuchsia-500"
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

          <a
            routerLink="/payroll/structure"
            class="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
          >
            Salary Structure
          </a>
          <a
            routerLink="/payroll/process"
            class="inline-flex items-center justify-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-white shadow-sm transition hover:bg-slate-800 whitespace-nowrap"
          >
            Process Payroll
          </a>
        </div>
      </div>

      <div class="hidden overflow-x-auto border-t border-slate-100 px-4 sm:px-5 lg:block">
        <nav class="flex items-center gap-1" aria-label="Payroll Tabs" role="tablist">
          @for (tab of tabs; track tab.route) {
            <a
              [routerLink]="tab.route"
              role="tab"
              [attr.aria-selected]="activeRoute === tab.route"
              class="inline-flex items-center whitespace-nowrap border-b-2 px-3.5 py-3 text-xs font-bold transition-colors"
              [ngClass]="
                activeRoute === tab.route
                  ? 'border-fuchsia-600 text-fuchsia-700'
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
export class PayrollTopStripComponent {
  private readonly router = inject(Router);

  @Input() activeRoute = '/payroll/manage';
  @Input() title = 'Payroll Dashboard';
  @Input() subtitle?: string;

  readonly tabs: PayrollStripOption[] = [
    { label: 'Payroll Dashboard', shortLabel: 'Dashboard', route: '/payroll/manage' },
    { label: 'Process Payroll', shortLabel: 'Process Payroll', route: '/payroll/process' },
    { label: 'Salary Structure', shortLabel: 'Salary Structure', route: '/payroll/structure' },
    { label: 'Reports Center', shortLabel: 'Reports', route: '/reports-center' },
    { label: 'My Payroll', shortLabel: 'My Payslips', route: '/self-service/payroll' },
  ];

  navigateTo(route: string): void {
    if (route && route !== this.activeRoute) {
      void this.router.navigateByUrl(route);
    }
  }
}
