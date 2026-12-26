import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

export interface EmployeeStripOption {
  label: string;
  shortLabel: string;
  route: string;
}

@Component({
  selector: 'app-employee-top-strip',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="rounded-xl border border-slate-200/80 bg-white shadow-sm">
      <div class="flex flex-col gap-3 p-4 sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="min-w-0">
          <p class="text-[11px] font-black uppercase tracking-[0.18em] text-sky-600">
            Employee Management
          </p>
          <div class="mt-0.5 flex flex-wrap items-center gap-2.5">
            <h1 class="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              {{ title }}
            </h1>
            @if (badge) {
              <span class="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                {{ badge }}
              </span>
            }
          </div>
          @if (subtitle) {
            <p class="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">{{ subtitle }}</p>
          }
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="relative min-w-[180px] lg:hidden">
            <select
              [ngModel]="activeRoute"
              (ngModelChange)="navigateTo($event)"
              aria-label="Employee Section Switcher"
              class="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-xs font-bold text-slate-800 outline-none focus:border-sky-500"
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
            routerLink="/employees/invitations"
            class="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
          >
            Invite Staff
          </a>
          <a
            routerLink="/employees/add"
            class="inline-flex items-center justify-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-white shadow-sm transition hover:bg-slate-800 whitespace-nowrap"
          >
            + Add Employee
          </a>
        </div>
      </div>

      <div class="hidden overflow-x-auto border-t border-slate-100 px-4 sm:px-5 lg:block">
        <nav class="flex items-center gap-1" aria-label="Employee Tabs" role="tablist">
          @for (tab of tabs; track tab.route) {
            <a
              [routerLink]="tab.route"
              role="tab"
              [attr.aria-selected]="activeRoute === tab.route"
              class="inline-flex items-center whitespace-nowrap border-b-2 px-3.5 py-3 text-xs font-bold transition-colors"
              [ngClass]="
                activeRoute === tab.route
                  ? 'border-sky-600 text-sky-700'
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
export class EmployeeTopStripComponent {
  private readonly router = inject(Router);

  @Input() activeRoute = '/employees/dashboard';
  @Input() title = 'Employee Dashboard';
  @Input() subtitle?: string;
  @Input() badge?: string;

  readonly tabs: EmployeeStripOption[] = [
    { label: 'Employee Dashboard', shortLabel: 'Dashboard', route: '/employees/dashboard' },
    { label: 'All Employees', shortLabel: 'Directory', route: '/employees' },
    { label: 'Onboarded Employees', shortLabel: 'Onboarded', route: '/employees/onboarded' },
    { label: 'Offboarded / Exits', shortLabel: 'Offboarded', route: '/employees/offboarded' },
    { label: 'Invitations', shortLabel: 'Invitations', route: '/employees/invitations' },
  ];

  navigateTo(route: string): void {
    if (route && route !== this.activeRoute) {
      void this.router.navigateByUrl(route);
    }
  }
}
