import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of, catchError } from 'rxjs';
import {
  AttendanceRecord,
  AttendanceService,
  AttendanceShift,
  formatAttendanceTimeDisplay,
} from '../../../core/services/attendance.service';
import { EmployeeService } from '../../../core/services/employee.service';
import { RegularizationRequest, RegularizationService } from '../../../core/services/regularization.service';
import { User } from '../../../core/models/auth.model';
import { formatLocalIsoDate } from '../../../core/utils/date-utils';
import { AdminAttendanceTopStripComponent } from './admin-attendance-top-strip.component';
import { computeLateMinutes, getAttendanceEmployeeName } from './admin-attendance.utils';

interface LeaderboardRow {
  employeeId: number;
  employeeName: string;
  department: string;
  onTimeDays: number;
  totalDays: number;
  score: number;
}

@Component({
  selector: 'app-admin-attendance-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, AdminAttendanceTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-5 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-admin-attendance-top-strip
          activeRoute="/attendance"
          title="Attendance Dashboard"
          [badge]="totalActiveEmployees() + ' active'"
          secondaryLabel="Full Register"
          secondaryRoute="/attendance/register"
          ctaLabel="Shift Planner"
          ctaRoute="/attendance/workspace"
          [ctaQueryParams]="{ view: 'shift-planner' }"
        ></app-admin-attendance-top-strip>
      </div>

      <!-- Angular_Web 4 Clickable Stat Cards -->
      <section class="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <a
          routerLink="/attendance/list/all"
          class="group rounded-xl border border-emerald-200 bg-emerald-50/80 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-emerald-700">Present Today</p>
          <p class="mt-2.5 text-3xl font-black text-emerald-900">{{ loading() ? '…' : presentToday() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-emerald-700/80 group-hover:underline">View all attendance →</p>
        </a>

        <a
          routerLink="/attendance/list/not-reported"
          class="group rounded-xl border border-orange-200 bg-orange-50/80 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-orange-700">Not Reported</p>
          <p class="mt-2.5 text-3xl font-black text-orange-900">{{ loading() ? '…' : notReportedToday() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-orange-700/80 group-hover:underline">Check missing punches →</p>
        </a>

        <a
          routerLink="/attendance/list/late"
          class="group rounded-xl border border-rose-200 bg-rose-50/80 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-rose-700">Late Comers</p>
          <p class="mt-2.5 text-3xl font-black text-rose-900">{{ loading() ? '…' : lateToday() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-rose-700/80 group-hover:underline">Review late entries →</p>
        </a>

        <a
          routerLink="/attendance/list/pending"
          class="group rounded-xl border border-sky-200 bg-sky-50/80 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <p class="text-[11px] font-black uppercase tracking-wider text-sky-700">Pending Approvals</p>
          <p class="mt-2.5 text-3xl font-black text-sky-900">{{ loading() ? '…' : pendingCount() }}</p>
          <p class="mt-1.5 text-xs font-semibold text-sky-700/80 group-hover:underline">Open approval queue →</p>
        </a>
      </section>

      <!-- Leaderboard + Average Attendance Rate (Exact Angular_Web Layout) -->
      <section class="grid gap-4 lg:grid-cols-12">
        <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-8">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 class="text-base font-black text-slate-900">On Time Leaderboard</h2>
              <p class="text-xs font-medium text-slate-500">Top punctuality across the last 30 days</p>
            </div>
            <span class="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black text-slate-600">
              {{ leaderboard().length }} ranked
            </span>
          </div>

          <div class="mt-4 space-y-3">
            @if (loading()) {
              <p class="py-10 text-center text-sm text-slate-400">Calculating punctuality rankings...</p>
            } @else if (leaderboard().length === 0) {
              <p class="py-10 text-center text-sm font-semibold text-slate-400">No attendance punches recorded yet.</p>
            } @else {
              @for (item of leaderboard(); track item.employeeId; let idx = $index) {
                <div class="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                  <span
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black"
                    [ngClass]="
                      idx === 0
                        ? 'bg-amber-400 text-amber-950'
                        : idx === 1
                          ? 'bg-slate-300 text-slate-900'
                          : idx === 2
                            ? 'bg-orange-200 text-orange-900'
                            : 'bg-slate-200 text-slate-700'
                    "
                  >
                    {{ idx + 1 }}
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <p class="truncate text-sm font-bold text-slate-900">{{ item.employeeName }}</p>
                      <span class="shrink-0 text-xs font-black text-emerald-700">{{ item.score }}%</span>
                    </div>
                    <div class="mt-1 flex items-center gap-2">
                      <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                        <div class="h-full rounded-full bg-emerald-500" [style.width.%]="item.score"></div>
                      </div>
                      <span class="shrink-0 text-[10px] font-bold text-slate-500">
                        {{ item.onTimeDays }}/{{ item.totalDays }} on time
                      </span>
                    </div>
                  </div>
                </div>
              }
            }
          </div>
        </div>

        <!-- Average Attendance Rate -->
        <div class="flex flex-col rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-4">
          <h2 class="border-b border-slate-100 pb-3 text-base font-black text-slate-900">Average Attendance Rate</h2>
          <div class="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <div
              class="flex h-28 w-28 items-center justify-center rounded-full border-[10px]"
              [ngClass]="attendanceRate() >= 75 ? 'border-emerald-500 bg-emerald-50/40' : 'border-amber-400 bg-amber-50/40'"
            >
              <span class="text-2xl font-black text-slate-900">{{ attendanceRate() }}%</span>
            </div>
            <p class="mt-4 text-sm font-bold text-slate-800">
              {{ presentToday() }} of {{ totalActiveEmployees() }} employees reported today
            </p>
            <p
              class="mt-1 text-xs font-black"
              [ngClass]="rateDelta() >= 0 ? 'text-emerald-600' : 'text-rose-600'"
            >
              {{ rateDelta() >= 0 ? '+' : '' }}{{ rateDelta() }}% vs yesterday
            </p>
          </div>
        </div>
      </section>

      <!-- Today's Live Activity + Operations Grid -->
      <section class="grid gap-4 lg:grid-cols-12">
        <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-7">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 class="text-base font-black text-slate-900">Recent Punches Today</h2>
            <a routerLink="/attendance/list/all" class="text-xs font-black text-emerald-600 hover:underline">See All →</a>
          </div>
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-100 bg-slate-50/80">
                  <th class="px-3 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Employee</th>
                  <th class="px-3 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">In</th>
                  <th class="px-3 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Out</th>
                  <th class="px-3 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Shift</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @if (todayRecords().length === 0) {
                  <tr><td colspan="4" class="px-3 py-8 text-center text-slate-400">No punches recorded today yet.</td></tr>
                } @else {
                  @for (rec of todayRecords().slice(0, 6); track rec.id) {
                    <tr>
                      <td class="px-3 py-2.5 font-bold text-slate-900">{{ empName(rec) }}</td>
                      <td class="px-3 py-2.5 font-semibold text-emerald-700">{{ formatTime(rec.check_in) }}</td>
                      <td class="px-3 py-2.5 font-semibold text-slate-600">{{ formatTime(rec.check_out) }}</td>
                      <td class="px-3 py-2.5 text-slate-500">{{ rec.shift_name || 'General' }}</td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 class="border-b border-slate-100 pb-3 text-base font-black text-slate-900">Operations Workspace</h2>
          <div class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            @for (link of quickLinks; track link.title) {
              <a
                [routerLink]="link.route"
                [queryParams]="link.queryParams || null"
                class="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-emerald-300 hover:bg-emerald-50/40"
              >
                <p class="text-xs font-black text-slate-900">{{ link.title }}</p>
                <p class="mt-0.5 text-[11px] font-medium text-slate-500">{{ link.desc }}</p>
              </a>
            }
          </div>
        </div>
      </section>
    </div>
  `,
})
export class AdminAttendanceDashboardComponent implements OnInit {
  private readonly attendanceService = inject(AttendanceService);
  private readonly employeeService = inject(EmployeeService);
  private readonly regularizationService = inject(RegularizationService);

  readonly loading = signal(true);
  readonly employees = signal<User[]>([]);
  readonly shifts = signal<AttendanceShift[]>([]);
  readonly records = signal<AttendanceRecord[]>([]);
  readonly regularizations = signal<RegularizationRequest[]>([]);

  readonly todayIso = formatLocalIsoDate(new Date());
  readonly yesterdayIso = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return formatLocalIsoDate(d);
  })();

  readonly quickLinks = [
    { title: 'Attendance Register', desc: 'Photo, biometric & full review', route: '/attendance/register' },
    { title: 'Shift Calendar', desc: 'Monthly employee shift grid', route: '/attendance/shift-calendar' },
    { title: 'Shift Planner', desc: 'Bulk org shift assignment', route: '/attendance/workspace', queryParams: { view: 'shift-planner' } },
    { title: 'Regularizations', desc: 'Missed punch & corrections', route: '/attendance/regularizations' },
    { title: 'Geofence Controls', desc: 'Zones & location checks', route: '/attendance/geofence' },
    { title: 'Integrations & Reports', desc: 'Biometric & Excel exports', route: '/attendance/reports' },
  ];

  readonly totalActiveEmployees = computed(
    () => this.employees().filter((e) => e.status === 'active' || !e.status).length,
  );

  readonly todayRecords = computed(() =>
    this.records().filter((r) => r.date === this.todayIso),
  );

  readonly yesterdayRecords = computed(() =>
    this.records().filter((r) => r.date === this.yesterdayIso),
  );

  readonly presentToday = computed(
    () => this.todayRecords().filter((r) => ['present', 'late', 'half_day'].includes(r.status)).length,
  );

  readonly lateToday = computed(() => {
    const shifts = this.shifts();
    return this.todayRecords().filter(
      (r) => r.is_late || r.status === 'late' || computeLateMinutes(r, shifts) > 0,
    ).length;
  });

  readonly notReportedToday = computed(() => {
    const reported = new Set(this.todayRecords().map((r) => Number(r.employee_id)));
    return this.employees()
      .filter((e) => e.status === 'active' || !e.status)
      .filter((e) => !reported.has(Number(e.employeeId ?? e.id))).length;
  });

  readonly pendingCount = computed(
    () => this.regularizations().filter((r) => r.status === 'pending').length,
  );

  readonly attendanceRate = computed(() => {
    const total = this.totalActiveEmployees();
    if (!total) return 0;
    return Math.min(100, Math.round((this.presentToday() / total) * 100));
  });

  readonly rateDelta = computed(() => {
    const total = this.totalActiveEmployees();
    if (!total) return 0;
    const yPresent = this.yesterdayRecords().filter((r) =>
      ['present', 'late', 'half_day'].includes(r.status),
    ).length;
    const yRate = Math.min(100, Math.round((yPresent / total) * 100));
    return this.attendanceRate() - yRate;
  });

  readonly leaderboard = computed<LeaderboardRow[]>(() => {
    const shifts = this.shifts();
    const map = new Map<number, LeaderboardRow>();
    for (const r of this.records()) {
      const id = Number(r.employee_id);
      const entry = map.get(id) || {
        employeeId: id,
        employeeName: getAttendanceEmployeeName(r),
        department: r.employee?.department || 'General',
        onTimeDays: 0,
        totalDays: 0,
        score: 0,
      };
      entry.totalDays += 1;
      const isLate = r.is_late || r.status === 'late' || computeLateMinutes(r, shifts) > 0;
      if (!isLate && r.status !== 'absent') entry.onTimeDays += 1;
      map.set(id, entry);
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        score: item.totalDays ? Math.round((item.onTimeDays / item.totalDays) * 100) : 0,
      }))
      .sort((a, b) => b.score - a.score || b.onTimeDays - a.onTimeDays)
      .slice(0, 6);
  });

  ngOnInit(): void {
    const start = new Date();
    start.setDate(start.getDate() - 30);
    forkJoin({
      employees: this.employeeService.getEmployees().pipe(catchError(() => of([]))),
      shifts: this.attendanceService.getShifts().pipe(catchError(() => of([]))),
      records: this.attendanceService
        .getAllAttendance({ startDate: formatLocalIsoDate(start), endDate: this.todayIso })
        .pipe(catchError(() => of([]))),
      regularizations: this.regularizationService.getRegularizations().pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ employees, shifts, records, regularizations }) => {
        this.employees.set(employees || []);
        this.shifts.set(shifts || []);
        this.records.set(records || []);
        this.regularizations.set(regularizations || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  empName = getAttendanceEmployeeName;
  formatTime = formatAttendanceTimeDisplay;
}
