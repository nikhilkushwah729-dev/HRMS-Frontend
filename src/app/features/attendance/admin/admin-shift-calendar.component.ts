import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of, catchError } from 'rxjs';
import { AttendanceService, AttendanceShift } from '../../../core/services/attendance.service';
import { EmployeeService } from '../../../core/services/employee.service';
import { User } from '../../../core/models/auth.model';
import { buildLocalIsoDate } from '../../../core/utils/date-utils';
import { AdminAttendanceTopStripComponent } from './admin-attendance-top-strip.component';

interface CalendarDayColumn {
  day: number;
  iso: string;
  weekday: string;
  isWeekend: boolean;
}

@Component({
  selector: 'app-admin-shift-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminAttendanceTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-admin-attendance-top-strip
          activeRoute="/attendance/shift-calendar"
          title="Shift Calendar"
          subtitle="Monthly employee shift roster grid across your active organization."
          ctaLabel="Bulk Assign Shifts"
          ctaRoute="/attendance/workspace"
          [ctaQueryParams]="{ view: 'shift-planner' }"
        ></app-admin-attendance-top-strip>
      </div>

      <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <!-- Toolbar -->
        <div class="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                (click)="shiftMonth(-1)"
                class="rounded-md px-2.5 py-1 text-sm font-black text-slate-700 hover:bg-white"
                aria-label="Previous Month"
              >&lsaquo;</button>
              <span class="min-w-[140px] px-2 text-center text-xs font-black text-slate-900">
                {{ monthLabel() }}
              </span>
              <button
                type="button"
                (click)="shiftMonth(1)"
                class="rounded-md px-2.5 py-1 text-sm font-black text-slate-700 hover:bg-white"
                aria-label="Next Month"
              >&rsaquo;</button>
            </div>

            <button
              type="button"
              (click)="goToday()"
              class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Today
            </button>

            <input
              type="text"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              placeholder="Search employee..."
              class="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500 sm:w-56"
            />
          </div>

          <!-- Shift Legend -->
          <div class="flex flex-wrap items-center gap-2">
            @for (shift of shifts(); track shift.id; let idx = $index) {
              <span
                class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black"
                [ngClass]="shiftBadgeClass(idx)"
              >
                <span class="h-1.5 w-1.5 rounded-full bg-current"></span>
                {{ shift.name }} ({{ shift.start_time.slice(0, 5) }}–{{ shift.end_time.slice(0, 5) }})
              </span>
            }
          </div>
        </div>

        <!-- Scrollable Employee x Day Roster Grid -->
        <div class="mt-3 overflow-x-auto">
          <table class="min-w-max border-collapse text-left text-[11px]">
            <thead>
              <tr class="bg-slate-50">
                <th class="sticky left-0 z-10 min-w-[200px] border-b border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Employee
                </th>
                @for (col of dayColumns(); track col.iso) {
                  <th
                    class="min-w-[42px] border-b border-r border-slate-100 px-1 py-2 text-center"
                    [ngClass]="col.isWeekend ? 'bg-slate-100/80 text-slate-400' : 'text-slate-600'"
                  >
                    <div class="text-[9px] font-bold uppercase">{{ col.weekday }}</div>
                    <div class="text-xs font-black">{{ col.day }}</div>
                  </th>
                }
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @if (loading()) {
                <tr>
                  <td [attr.colspan]="dayColumns().length + 1" class="px-4 py-12 text-center text-slate-400">
                    Loading shift calendar...
                  </td>
                </tr>
              } @else if (filteredEmployees().length === 0) {
                <tr>
                  <td [attr.colspan]="dayColumns().length + 1" class="px-4 py-12 text-center font-semibold text-slate-400">
                    No active employees found.
                  </td>
                </tr>
              } @else {
                @for (emp of filteredEmployees(); track emp.id) {
                  <tr class="hover:bg-slate-50/60">
                    <td class="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2.5">
                      <p class="font-bold text-slate-900 whitespace-nowrap">{{ emp.firstName }} {{ emp.lastName }}</p>
                      <p class="text-[10px] font-semibold text-slate-400">{{ emp.employeeCode || emp.email }}</p>
                    </td>
                    @for (col of dayColumns(); track col.iso) {
                      <td
                        class="border-r border-slate-100 px-1 py-1.5 text-center"
                        [ngClass]="col.isWeekend ? 'bg-slate-50/80' : ''"
                      >
                        @if (shiftCodeFor(emp, col.iso); as cell) {
                          <span
                            class="inline-block rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
                            [ngClass]="cell.cls"
                            [title]="cell.label"
                          >
                            {{ cell.short }}
                          </span>
                        } @else if (col.isWeekend) {
                          <span class="text-[9px] font-bold text-slate-300">W</span>
                        } @else {
                          <span class="text-[9px] font-semibold text-slate-300">·</span>
                        }
                      </td>
                    }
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
export class AdminShiftCalendarComponent implements OnInit {
  private readonly attendanceService = inject(AttendanceService);
  private readonly employeeService = inject(EmployeeService);

  readonly loading = signal(true);
  readonly monthCursor = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly search = signal('');
  readonly employees = signal<User[]>([]);
  readonly shifts = signal<AttendanceShift[]>([]);
  readonly assignments = signal<any[]>([]);

  private readonly palette = [
    'bg-emerald-100 text-emerald-800',
    'bg-sky-100 text-sky-800',
    'bg-violet-100 text-violet-800',
    'bg-amber-100 text-amber-800',
    'bg-rose-100 text-rose-800',
    'bg-teal-100 text-teal-800',
  ];

  readonly monthLabel = computed(() =>
    this.monthCursor().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
  );

  readonly dayColumns = computed<CalendarDayColumn[]>(() => {
    const base = this.monthCursor();
    const year = base.getFullYear();
    const month = base.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const cols: CalendarDayColumn[] = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(year, month, day);
      const dow = d.getDay();
      cols.push({
        day,
        iso: buildLocalIsoDate(year, month, day),
        weekday: labels[dow],
        isWeekend: dow === 0 || dow === 6,
      });
    }
    return cols;
  });

  readonly filteredEmployees = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.employees()
      .filter((e) => e.status === 'active' || !e.status)
      .filter((e) => {
        if (!q) return true;
        return `${e.firstName || ''} ${e.lastName || ''} ${e.employeeCode || ''} ${e.email || ''}`
          .toLowerCase()
          .includes(q);
      });
  });

  private readonly assignmentIndex = computed(() => {
    const index = new Map<string, { short: string; label: string; cls: string }>();
    const shifts = this.shifts();
    const cols = this.dayColumns();
    if (cols.length === 0) return index;

    const monthStart = cols[0].iso;
    const monthEnd = cols[cols.length - 1].iso;

    for (const a of this.assignments()) {
      const empId = Number(a.employeeId ?? a.employee_id ?? 0);
      const shiftName = String(a.newShift ?? a.shiftName ?? a.shift_name ?? 'Shift');
      if (!empId) continue;

      const rawFrom = String(a.effectiveFrom ?? a.effective_from ?? a.scheduleDate ?? a.scheduledate ?? '').slice(0, 10);
      const rawTo = String(a.effectiveTo ?? a.effective_to ?? '').slice(0, 10);
      const from = /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? rawFrom : monthStart;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(rawTo) ? rawTo : monthEnd;
      if (from > monthEnd || to < monthStart) continue;

      const shiftIdx = Math.max(
        0,
        shifts.findIndex((s) => s.name.toLowerCase() === shiftName.toLowerCase()),
      );
      const short = shiftName
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'SH';
      const entry = {
        short,
        label: `${shiftName} (${a.timeIn || ''}–${a.timeOut || ''})`,
        cls: this.shiftBadgeClass(shiftIdx),
      };

      for (const col of cols) {
        if (col.iso >= from && col.iso <= to) {
          const key = `${empId}:${col.iso}`;
          if (!index.has(key)) {
            index.set(key, entry);
          }
        }
      }
    }
    return index;
  });

  ngOnInit(): void {
    this.loadData();
  }

  shiftMonth(delta: number): void {
    const curr = this.monthCursor();
    this.monthCursor.set(new Date(curr.getFullYear(), curr.getMonth() + delta, 1));
    this.loadData();
  }

  goToday(): void {
    const now = new Date();
    this.monthCursor.set(new Date(now.getFullYear(), now.getMonth(), 1));
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    const cols = this.dayColumns();
    const fromDate = cols[0]?.iso;
    const toDate = cols[cols.length - 1]?.iso;

    forkJoin({
      employees: this.employeeService.getEmployees().pipe(catchError(() => of([]))),
      shifts: this.attendanceService.getShifts().pipe(catchError(() => of([]))),
      history: this.attendanceService
        .getShiftPlannerHistory({ fromDate, toDate, start: 0, end: 500 })
        .pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ employees, shifts, history }) => {
        this.employees.set(employees || []);
        this.shifts.set(shifts || []);
        const rows = Array.isArray(history)
          ? history
          : Array.isArray(history?.rows)
            ? history.rows
            : Array.isArray(history?.data)
              ? history.data
              : [];
        this.assignments.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  shiftBadgeClass(idx: number): string {
    return this.palette[idx % this.palette.length];
  }

  shiftCodeFor(emp: User, iso: string): { short: string; label: string; cls: string } | null {
    const empId = Number(emp.employeeId ?? emp.id ?? 0);
    return this.assignmentIndex().get(`${empId}:${iso}`) || null;
  }
}
