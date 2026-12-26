import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { EmployeeService } from '../../core/services/employee.service';
import { User } from '../../core/models/auth.model';
import { EmployeeTopStripComponent } from './employee-top-strip.component';

interface DeptStat {
  name: string;
  count: number;
  percent: number;
}

@Component({
  selector: 'app-employee-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, EmployeeTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-5 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-employee-top-strip
          activeRoute="/employees/dashboard"
          title="Employee Dashboard"
          subtitle="Headcount overview, department mix, recent joiners, and upcoming milestones."
          [badge]="totalCount() + ' total'"
        ></app-employee-top-strip>
      </div>

      <!-- KPI Cards -->
      <section class="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <a
          routerLink="/employees"
          class="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-slate-400">Total Headcount</p>
          <p class="mt-2.5 text-3xl font-black text-slate-900">{{ loading() ? '…' : totalCount() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-sky-600 group-hover:underline">Open directory →</p>
        </a>

        <a
          routerLink="/employees/onboarded"
          class="group rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-emerald-700">Active / Onboarded</p>
          <p class="mt-2.5 text-3xl font-black text-emerald-900">{{ loading() ? '…' : activeCount() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-emerald-700/80 group-hover:underline">View onboarded →</p>
        </a>

        <a
          routerLink="/leave/on-leave"
          class="group rounded-xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-amber-700">On Leave</p>
          <p class="mt-2.5 text-3xl font-black text-amber-900">{{ loading() ? '…' : onLeaveCount() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-amber-700/80 group-hover:underline">Check leave list →</p>
        </a>

        <a
          routerLink="/employees/offboarded"
          class="group rounded-xl border border-rose-200 bg-rose-50/70 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-rose-700">Offboarded / Inactive</p>
          <p class="mt-2.5 text-3xl font-black text-rose-900">{{ loading() ? '…' : offboardedCount() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-rose-700/80 group-hover:underline">View exits →</p>
        </a>
      </section>

      <!-- Department Distribution + Upcoming Milestones -->
      <section class="grid gap-4 lg:grid-cols-12">
        <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-7">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 class="text-base font-black text-slate-900">Department Distribution</h2>
              <p class="text-xs font-medium text-slate-500">Active headcount breakdown by department</p>
            </div>
            <span class="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black text-slate-600">
              {{ departmentStats().length }} depts
            </span>
          </div>

          <div class="mt-4 space-y-3">
            @if (loading()) {
              <p class="py-10 text-center text-sm text-slate-400">Loading department breakdown...</p>
            } @else if (departmentStats().length === 0) {
              <p class="py-10 text-center text-sm font-semibold text-slate-400">No departments assigned yet.</p>
            } @else {
              @for (dept of departmentStats(); track dept.name) {
                <div class="space-y-1">
                  <div class="flex items-center justify-between text-xs font-bold">
                    <span class="text-slate-800">{{ dept.name }}</span>
                    <span class="text-slate-500">{{ dept.count }} ({{ dept.percent }}%)</span>
                  </div>
                  <div class="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div class="h-full rounded-full bg-sky-500" [style.width.%]="dept.percent"></div>
                  </div>
                </div>
              }
            }
          </div>
        </div>

        <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 class="border-b border-slate-100 pb-3 text-base font-black text-slate-900">Upcoming Celebrations</h2>
          <div class="mt-3 space-y-2.5">
            @if (upcomingCelebrations().length === 0) {
              <div class="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                <p class="text-xs font-bold text-slate-500">No birthdays or work anniversaries in the next 30 days.</p>
              </div>
            } @else {
              @for (item of upcomingCelebrations(); track item.key) {
                <div class="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                  <div class="min-w-0">
                    <p class="truncate text-xs font-bold text-slate-900">{{ item.name }}</p>
                    <p class="text-[11px] font-medium text-slate-500">{{ item.label }}</p>
                  </div>
                  <span
                    class="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase"
                    [ngClass]="item.type === 'Birthday' ? 'bg-pink-100 text-pink-700' : 'bg-indigo-100 text-indigo-700'"
                  >
                    {{ item.dateLabel }}
                  </span>
                </div>
              }
            }
          </div>
        </div>
      </section>

      <!-- Recent Joiners -->
      <section class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 class="text-base font-black text-slate-900">Recent Joiners</h2>
          <a routerLink="/employees/onboarded" class="text-xs font-black text-sky-600 hover:underline">View All →</a>
        </div>
        <div class="mt-3 overflow-x-auto">
          <table class="min-w-full border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-slate-100 bg-slate-50/80">
                <th class="px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Employee</th>
                <th class="px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Department</th>
                <th class="px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Join Date</th>
                <th class="px-4 py-2.5 text-right text-[10px] font-black uppercase tracking-wider text-slate-500">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @if (recentJoiners().length === 0) {
                <tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">No employees found.</td></tr>
              } @else {
                @for (emp of recentJoiners(); track emp.id) {
                  <tr class="hover:bg-slate-50/70">
                    <td class="px-4 py-3 whitespace-nowrap">
                      <p class="font-bold text-slate-900">{{ emp.firstName }} {{ emp.lastName }}</p>
                      <p class="text-[10px] font-semibold text-slate-400">{{ emp.email }}</p>
                    </td>
                    <td class="px-4 py-3 text-slate-600 whitespace-nowrap">{{ empDept(emp) }}</td>
                    <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{{ formatDate(emp.joinDate) }}</td>
                    <td class="px-4 py-3 text-right whitespace-nowrap">
                      <a
                        [routerLink]="['/employees/view', emp.id]"
                        class="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        View Profile
                      </a>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class EmployeeDashboardComponent implements OnInit {
  private readonly employeeService = inject(EmployeeService);

  readonly loading = signal(true);
  readonly employees = signal<User[]>([]);

  readonly totalCount = computed(() => this.employees().length);
  readonly activeCount = computed(
    () => this.employees().filter((e) => e.status === 'active' || !e.status).length,
  );
  readonly onLeaveCount = computed(
    () => this.employees().filter((e) => e.status === 'on_leave').length,
  );
  readonly offboardedCount = computed(
    () => this.employees().filter((e) => e.status === 'terminated' || e.status === 'inactive').length,
  );

  readonly departmentStats = computed<DeptStat[]>(() => {
    const active = this.employees().filter((e) => e.status !== 'terminated' && e.status !== 'inactive');
    const total = active.length;
    if (!total) return [];
    const counts = new Map<string, number>();
    for (const emp of active) {
      const dept = this.empDept(emp);
      counts.set(dept, (counts.get(dept) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count, percent: Math.round((count / total) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  });

  readonly recentJoiners = computed(() =>
    [...this.employees()]
      .filter((e) => e.status !== 'terminated')
      .sort((a, b) => String(b.joinDate || '').localeCompare(String(a.joinDate || '')))
      .slice(0, 6),
  );

  readonly upcomingCelebrations = computed(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const horizon = todayStart + 30 * 24 * 60 * 60 * 1000;
    const events: Array<{ key: string; name: string; label: string; type: 'Birthday' | 'Anniversary'; dateLabel: string; ts: number }> = [];

    const checkDate = (raw: string | undefined, type: 'Birthday' | 'Anniversary', emp: User) => {
      if (!raw) return;
      const d = new Date(String(raw).slice(0, 10) + 'T00:00:00');
      if (Number.isNaN(d.getTime())) return;
      const next = new Date(now.getFullYear(), d.getMonth(), d.getDate());
      if (next.getTime() < todayStart) next.setFullYear(now.getFullYear() + 1);
      const ts = next.getTime();
      if (ts > horizon) return;
      const name = `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email || 'Employee';
      const label =
        type === 'Birthday'
          ? 'Birthday'
          : `${Math.max(1, next.getFullYear() - d.getFullYear())} yr Work Anniversary`;
      events.push({
        key: `${emp.id}-${type}`,
        name,
        label,
        type,
        dateLabel: next.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        ts,
      });
    };

    for (const emp of this.employees()) {
      if (emp.status === 'terminated' || emp.status === 'inactive') continue;
      checkDate(emp.dateOfBirth, 'Birthday', emp);
      checkDate(emp.joinDate, 'Anniversary', emp);
    }

    return events.sort((a, b) => a.ts - b.ts).slice(0, 6);
  });

  ngOnInit(): void {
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
