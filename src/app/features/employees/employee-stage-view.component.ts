import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { EmployeeService } from '../../core/services/employee.service';
import { User } from '../../core/models/auth.model';
import { EmployeeTopStripComponent } from './employee-top-strip.component';

@Component({
  selector: 'app-employee-stage-view',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, EmployeeTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-employee-top-strip
          [activeRoute]="stage() === 'offboarded' ? '/employees/offboarded' : '/employees/onboarded'"
          [title]="stage() === 'offboarded' ? 'Offboarded & Inactive Employees' : 'Onboarded Employees'"
          [subtitle]="
            stage() === 'offboarded'
              ? 'Exited, terminated, and inactive employee records.'
              : 'Currently active and onboarded employees across your organization.'
          "
          [badge]="filtered().length + ' employees'"
        ></app-employee-top-strip>
      </div>

      <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div class="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            placeholder="Search name, email, code, department..."
            class="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-800 outline-none focus:border-sky-500 sm:w-80"
          />
          <button
            type="button"
            (click)="load()"
            class="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        <div class="mt-3 overflow-x-auto">
          <table class="min-w-full border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-slate-100 bg-slate-50/80">
                <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Employee</th>
                <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Code</th>
                <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Department</th>
                <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  {{ stage() === 'offboarded' ? 'Status' : 'Join Date' }}
                </th>
                <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @if (loading()) {
                <tr><td colspan="5" class="px-4 py-12 text-center text-slate-400">Loading employees...</td></tr>
              } @else if (filtered().length === 0) {
                <tr><td colspan="5" class="px-4 py-12 text-center font-semibold text-slate-400">No employees found in this stage.</td></tr>
              } @else {
                @for (emp of filtered(); track emp.id) {
                  <tr class="hover:bg-slate-50/70">
                    <td class="px-4 py-3 whitespace-nowrap">
                      <p class="font-bold text-slate-900">{{ emp.firstName }} {{ emp.lastName }}</p>
                      <p class="text-[10px] font-semibold text-slate-400">{{ emp.email }}</p>
                    </td>
                    <td class="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">{{ emp.employeeCode || '—' }}</td>
                    <td class="px-4 py-3 text-slate-600 whitespace-nowrap">{{ empDept(emp) }}</td>
                    <td class="px-4 py-3 whitespace-nowrap">
                      @if (stage() === 'offboarded') {
                        <span
                          class="inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase"
                          [ngClass]="
                            emp.status === 'terminated'
                              ? 'border-rose-200 bg-rose-100 text-rose-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          "
                        >
                          {{ emp.status }}
                        </span>
                      } @else {
                        <span class="font-semibold text-slate-700">{{ formatDate(emp.joinDate) }}</span>
                      }
                    </td>
                    <td class="px-4 py-3 text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-1.5">
                        <a
                          [routerLink]="['/employees/view', emp.id]"
                          class="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >View</a>
                        <a
                          [routerLink]="['/employees/edit', emp.id]"
                          class="rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
                        >Edit</a>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class EmployeeStageViewComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly employeeService = inject(EmployeeService);

  readonly stage = signal<'onboarded' | 'offboarded'>('onboarded');
  readonly loading = signal(true);
  readonly employees = signal<User[]>([]);
  readonly search = signal('');

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const isOff = this.stage() === 'offboarded';
    return this.employees()
      .filter((e) =>
        isOff
          ? e.status === 'terminated' || e.status === 'inactive'
          : e.status === 'active' || e.status === 'on_leave' || !e.status,
      )
      .filter((e) => {
        if (!q) return true;
        return `${e.firstName || ''} ${e.lastName || ''} ${e.email || ''} ${e.employeeCode || ''} ${this.empDept(e)}`
          .toLowerCase()
          .includes(q);
      });
  });

  ngOnInit(): void {
    const mode = this.route.snapshot.data['employeeStage'];
    this.stage.set(mode === 'offboarded' ? 'offboarded' : 'onboarded');
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.employeeService
      .getEmployees()
      .pipe(catchError(() => of([])))
      .subscribe((list) => {
        this.employees.set(list || []);
        this.loading.set(false);
      });
  }

  empDept(emp: User): string {
    return (emp.department as any)?.name || (emp.department as any)?.departmentName || 'General';
  }

  formatDate(value?: string | null): string {
    if (!value) return '--';
    const parsed = new Date(String(value).slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 10);
    return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
}
