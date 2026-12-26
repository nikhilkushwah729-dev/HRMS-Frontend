import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  EmployeeLeaveBalanceRow,
  LeaveRequest,
  LeaveService,
  LeaveTypeBalance,
} from '../../core/services/leave.service';
import { ToastService } from '../../core/services/toast.service';
import { formatLocalIsoDate } from '../../core/utils/date-utils';
import { LeaveTopStripComponent } from './leave-top-strip.component';
import {
  exportLeavesToCsv,
  formatDisplayDate,
  getLeaveEmployeeName,
  leaveStatusBadgeClass,
  leaveStatusLabel,
  matchesLeaveKind,
  stripKindPrefix,
} from './leave.utils';

export type AdminLeaveViewMode =
  | 'requests'
  | 'on-leave'
  | 'short-day'
  | 'time-off'
  | 'comp-off'
  | 'balances';

@Component({
  selector: 'app-admin-leave-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule, LeaveTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-leave-top-strip
          mode="admin"
          [activeRoute]="activeRoute()"
          [title]="pageTitle()"
          [subtitle]="pageSubtitle()"
          ctaLabel="Leave Settings"
          ctaRoute="/leave/settings"
        ></app-leave-top-strip>
      </div>

      <!-- Summary Stat Row (Angular_Web Style) -->
      @if (viewMode() !== 'balances' && viewMode() !== 'comp-off') {
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p class="text-[11px] font-black uppercase tracking-wider text-slate-400">Showing</p>
            <p class="mt-2 text-2xl font-black text-slate-900">{{ filteredRequests().length }}</p>
          </div>
          <div class="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
            <p class="text-[11px] font-black uppercase tracking-wider text-amber-700">Pending</p>
            <p class="mt-2 text-2xl font-black text-amber-800">{{ countByStatus('pending') }}</p>
          </div>
          <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
            <p class="text-[11px] font-black uppercase tracking-wider text-emerald-700">Approved</p>
            <p class="mt-2 text-2xl font-black text-emerald-800">{{ countByStatus('approved') }}</p>
          </div>
          <div class="rounded-xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm">
            <p class="text-[11px] font-black uppercase tracking-wider text-rose-700">Rejected</p>
            <p class="mt-2 text-2xl font-black text-rose-800">{{ countByStatus('rejected') }}</p>
          </div>
        </div>
      }

      <!-- Requests / On Leave / Short Day / Time Off Table View -->
      @if (viewMode() !== 'balances' && viewMode() !== 'comp-off') {
        <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div class="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div class="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                [ngModel]="search()"
                (ngModelChange)="search.set($event)"
                placeholder="Search employee or reason..."
                class="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 sm:w-64"
              />
              @if (viewMode() !== 'on-leave') {
                <select
                  [ngModel]="statusFilter()"
                  (ngModelChange)="statusFilter.set($event)"
                  class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Withdrawn</option>
                </select>
              }
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="loadAll()"
                class="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Refresh
              </button>
              <button
                type="button"
                (click)="exportCsv()"
                [disabled]="filteredRequests().length === 0"
                class="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-black text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Export CSV
              </button>
            </div>
          </div>

          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-100 bg-slate-50/80">
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Employee</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Leave Type</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Dates</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Days</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Reason</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                  <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @if (loading()) {
                  <tr><td colspan="7" class="px-4 py-12 text-center text-slate-400">Loading leave records...</td></tr>
                } @else if (filteredRequests().length === 0) {
                  <tr><td colspan="7" class="px-4 py-12 text-center font-semibold text-slate-400">No leave records found for this view.</td></tr>
                } @else {
                  @for (req of filteredRequests(); track req.id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{{ empName(req) }}</td>
                      <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">
                        {{ req.leaveType?.typeName || 'Leave' }}
                        @if (req.durationType === 'half_day') {
                          <span class="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            {{ req.halfDaySession === 'second_half' ? '2nd Half' : '1st Half' }}
                          </span>
                        }
                      </td>
                      <td class="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {{ formatDate(req.startDate) }}
                        @if (req.endDate && req.endDate !== req.startDate) {
                          – {{ formatDate(req.endDate) }}
                        }
                      </td>
                      <td class="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">{{ req.totalDays }}</td>
                      <td class="max-w-xs px-4 py-3 text-slate-600">
                        <p class="truncate" [title]="stripPrefix(req.reason)">{{ stripPrefix(req.reason) }}</p>
                        @if (req.status === 'rejected' && req.rejectionNote) {
                          <p class="mt-0.5 text-[11px] text-rose-600">Note: {{ req.rejectionNote }}</p>
                        }
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span class="inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusClass(req.status)">
                          {{ statusLabel(req.status) }}
                        </span>
                      </td>
                      <td class="px-4 py-3 text-right whitespace-nowrap">
                        @if (req.status === 'pending') {
                          <div class="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              (click)="approve(req)"
                              [disabled]="actingId() === req.id"
                              class="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              (click)="openRejectModal(req)"
                              [disabled]="actingId() === req.id"
                              class="rounded-md border border-rose-200 px-2.5 py-1 text-[11px] font-black text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        } @else {
                          <span class="text-slate-400">—</span>
                        }
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- Balances & Comp-Off View (Current / Previous Year + Adjust / Credit Modal) -->
      @if (viewMode() === 'balances' || viewMode() === 'comp-off') {
        <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div class="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div class="flex flex-wrap items-center gap-2.5">
              <div class="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  (click)="switchYear(currentYear)"
                  class="rounded-md px-3 py-1.5 text-xs font-black transition"
                  [ngClass]="selectedYear() === currentYear ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'"
                >
                  Current Year ({{ currentYear }})
                </button>
                <button
                  type="button"
                  (click)="switchYear(currentYear - 1)"
                  class="rounded-md px-3 py-1.5 text-xs font-black transition"
                  [ngClass]="selectedYear() === currentYear - 1 ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'"
                >
                  Previous Year ({{ currentYear - 1 }})
                </button>
              </div>
              <input
                type="text"
                [ngModel]="search()"
                (ngModelChange)="search.set($event)"
                placeholder="Search employee or department..."
                class="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 sm:w-64"
              />
            </div>

            <button
              type="button"
              (click)="loadBalances()"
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
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Department</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Allocated</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Used</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Remaining</th>
                  <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Breakdown</th>
                  <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @if (loading()) {
                  <tr><td colspan="7" class="px-4 py-12 text-center text-slate-400">Loading balances...</td></tr>
                } @else if (filteredBalances().length === 0) {
                  <tr><td colspan="7" class="px-4 py-12 text-center font-semibold text-slate-400">No employee balances found.</td></tr>
                } @else {
                  @for (row of filteredBalances(); track row.employeeId) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-3 whitespace-nowrap">
                        <p class="font-bold text-slate-900">{{ row.employeeName }}</p>
                        @if (row.employeeCode) {
                          <p class="text-[10px] font-bold uppercase text-slate-400">{{ row.employeeCode }}</p>
                        }
                      </td>
                      <td class="px-4 py-3 text-slate-600 whitespace-nowrap">{{ row.department }}</td>
                      <td class="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">{{ row.totalAllocated }}</td>
                      <td class="px-4 py-3 font-semibold text-amber-700 whitespace-nowrap">{{ row.totalUsed }}</td>
                      <td class="px-4 py-3 font-black text-emerald-700 whitespace-nowrap">{{ row.totalRemaining }}</td>
                      <td class="px-4 py-3">
                        <div class="flex flex-wrap gap-1.5">
                          @for (b of row.balances; track b.leaveTypeId) {
                            <span
                              class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold"
                              [style.background]="b.color + '1A'"
                              [style.color]="b.color"
                            >
                              {{ b.typeName }}: {{ b.remaining }}/{{ b.total }}
                            </span>
                          }
                        </div>
                      </td>
                      <td class="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          (click)="openAdjustModal(row)"
                          class="rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-700"
                        >
                          {{ viewMode() === 'comp-off' ? 'Grant Comp-Off' : 'Adjust Balance' }}
                        </button>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- Reject Reason Modal -->
      @if (rejectTarget()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
            <h3 class="text-lg font-black text-slate-900">Reject Leave Request</h3>
            <p class="mt-1 text-xs text-slate-500">{{ empName(rejectTarget()!) }}</p>
            <textarea
              [(ngModel)]="rejectionNote"
              rows="3"
              placeholder="Reason for rejection (optional)..."
              class="mt-4 w-full rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-rose-500"
            ></textarea>
            <div class="mt-4 flex justify-end gap-2">
              <button type="button" (click)="rejectTarget.set(null)" class="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">
                Cancel
              </button>
              <button type="button" (click)="confirmReject()" class="rounded-lg bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700">
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Adjust Balance / Grant Comp-Off Modal -->
      @if (adjustTarget()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div class="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
            <h3 class="text-lg font-black text-slate-900">
              {{ viewMode() === 'comp-off' ? 'Grant Comp-Off Credit' : 'Adjust Leave Balance' }}
            </h3>
            <p class="mt-1 text-xs font-semibold text-slate-500">
              {{ adjustTarget()!.employeeName }} · Year {{ selectedYear() }}
            </p>
            <div class="mt-4 space-y-3">
              <div>
                <label class="mb-1 block text-xs font-bold text-slate-700">Leave Type</label>
                <select
                  [(ngModel)]="adjustLeaveTypeId"
                  class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
                >
                  @for (lt of leaveTypes(); track lt.id) {
                    <option [ngValue]="lt.id">{{ lt.typeName }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="mb-1 block text-xs font-bold text-slate-700">Days Adjustment (+ to add, - to deduct)</label>
                <input
                  type="number"
                  step="0.5"
                  [(ngModel)]="adjustDays"
                  class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label class="mb-1 block text-xs font-bold text-slate-700">Reason <span class="text-rose-500">*</span></label>
                <input
                  type="text"
                  [(ngModel)]="adjustReason"
                  [placeholder]="viewMode() === 'comp-off' ? 'Worked on weekend / holiday' : 'Annual balance adjustment'"
                  class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div class="mt-5 flex justify-end gap-2">
              <button type="button" (click)="adjustTarget.set(null)" class="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">
                Cancel
              </button>
              <button
                type="button"
                (click)="confirmAdjust()"
                [disabled]="savingAdjust() || !adjustLeaveTypeId || !adjustReason.trim() || !adjustDays"
                class="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {{ savingAdjust() ? 'Saving...' : 'Save Adjustment' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminLeaveWorkspaceComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly leaveService = inject(LeaveService);
  private readonly toastService = inject(ToastService);

  readonly currentYear = new Date().getFullYear();
  readonly viewMode = signal<AdminLeaveViewMode>('requests');
  readonly selectedYear = signal(this.currentYear);
  readonly loading = signal(true);
  readonly actingId = signal<number | null>(null);
  readonly savingAdjust = signal(false);

  readonly allRequests = signal<LeaveRequest[]>([]);
  readonly balanceRows = signal<EmployeeLeaveBalanceRow[]>([]);
  readonly leaveTypes = signal<LeaveTypeBalance[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal('all');

  readonly rejectTarget = signal<LeaveRequest | null>(null);
  rejectionNote = '';

  readonly adjustTarget = signal<EmployeeLeaveBalanceRow | null>(null);
  adjustLeaveTypeId: number | null = null;
  adjustDays = 1;
  adjustReason = '';

  readonly activeRoute = computed(() => {
    switch (this.viewMode()) {
      case 'on-leave':
        return '/leave/on-leave';
      case 'short-day':
        return '/leave/short-day';
      case 'time-off':
        return '/leave/time-off';
      case 'comp-off':
        return '/leave/comp-off';
      case 'balances':
        return '/leave/balances';
      default:
        return '/leave/requests';
    }
  });

  readonly pageTitle = computed(() => {
    switch (this.viewMode()) {
      case 'on-leave':
        return 'On Leave Today';
      case 'short-day':
        return 'Short Day Leave';
      case 'time-off':
        return 'Time Off Requests';
      case 'comp-off':
        return 'Comp-Off Management';
      case 'balances':
        return 'Leave Balances';
      default:
        return 'Leave Applications';
    }
  });

  readonly pageSubtitle = computed(() => {
    switch (this.viewMode()) {
      case 'on-leave':
        return 'Employees with approved leave covering today.';
      case 'short-day':
        return 'Review and approve half-day session leave requests.';
      case 'time-off':
        return 'Review short-duration personal time off requests.';
      case 'comp-off':
        return 'Grant compensatory off credits for weekend or holiday work.';
      case 'balances':
        return 'Current & previous year employee leave quota and adjustments.';
      default:
        return 'Review, filter, approve, or reject employee leave requests.';
    }
  });

  readonly modeFilteredRequests = computed(() => {
    const mode = this.viewMode();
    const today = formatLocalIsoDate(new Date());
    return this.allRequests().filter((req) => {
      if (mode === 'on-leave') {
        const s = String(req.startDate || '').slice(0, 10);
        const e = String(req.endDate || req.startDate || '').slice(0, 10);
        return req.status === 'approved' && s <= today && e >= today;
      }
      if (mode === 'short-day') return matchesLeaveKind(req, 'short-day');
      if (mode === 'time-off') return matchesLeaveKind(req, 'time-off');
      return true;
    });
  });

  readonly filteredRequests = computed(() => {
    const q = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.modeFilteredRequests().filter((req) => {
      if (this.viewMode() !== 'on-leave' && status !== 'all' && req.status !== status) return false;
      if (!q) return true;
      return [getLeaveEmployeeName(req), req.leaveType?.typeName, stripKindPrefix(req.reason)]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  });

  readonly filteredBalances = computed(() => {
    const q = this.search().trim().toLowerCase();
    if (!q) return this.balanceRows();
    return this.balanceRows().filter((r) =>
      `${r.employeeName} ${r.employeeCode} ${r.department}`.toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    const mode = (this.route.snapshot.data['leaveViewMode'] as AdminLeaveViewMode) || 'requests';
    this.viewMode.set(mode);
    const statusParam = this.route.snapshot.queryParamMap.get('status');
    if (statusParam) this.statusFilter.set(statusParam);
    this.loadAll();
  }

  loadAll(): void {
    this.loading.set(true);
    this.leaveService.getLeaveTypes().subscribe({
      next: (res) => this.leaveTypes.set(res?.data || []),
      error: () => this.leaveTypes.set([]),
    });

    if (this.viewMode() === 'balances' || this.viewMode() === 'comp-off') {
      this.loadBalances();
      return;
    }

    this.leaveService.getLeaveHistory().subscribe({
      next: (rows) => {
        this.allRequests.set(rows || []);
        this.loading.set(false);
      },
      error: () => {
        this.allRequests.set([]);
        this.loading.set(false);
      },
    });
  }

  loadBalances(): void {
    this.loading.set(true);
    this.leaveService.getAllEmployeeBalances(this.selectedYear()).subscribe({
      next: (rows) => {
        this.balanceRows.set(rows || []);
        this.loading.set(false);
      },
      error: () => {
        this.balanceRows.set([]);
        this.loading.set(false);
      },
    });
  }

  switchYear(year: number): void {
    this.selectedYear.set(year);
    this.loadBalances();
  }

  countByStatus(status: string): number {
    return this.modeFilteredRequests().filter((r) => r.status === status).length;
  }

  approve(req: LeaveRequest): void {
    this.actingId.set(req.id);
    this.leaveService.updateLeaveStatus(req.id, 'approved').subscribe({
      next: () => {
        this.toastService.success('Leave request approved.');
        this.actingId.set(null);
        this.loadAll();
      },
      error: (err) => {
        this.toastService.error(err?.error?.message || 'Unable to approve request.');
        this.actingId.set(null);
      },
    });
  }

  openRejectModal(req: LeaveRequest): void {
    this.rejectTarget.set(req);
    this.rejectionNote = '';
  }

  confirmReject(): void {
    const target = this.rejectTarget();
    if (!target) return;
    this.actingId.set(target.id);
    this.leaveService.updateLeaveStatus(target.id, 'rejected', this.rejectionNote.trim() || undefined).subscribe({
      next: () => {
        this.toastService.success('Leave request rejected.');
        this.rejectTarget.set(null);
        this.actingId.set(null);
        this.loadAll();
      },
      error: (err) => {
        this.toastService.error(err?.error?.message || 'Unable to reject request.');
        this.actingId.set(null);
      },
    });
  }

  openAdjustModal(row: EmployeeLeaveBalanceRow): void {
    this.adjustTarget.set(row);
    const compOffType = this.leaveTypes().find((t) => t.typeName.toLowerCase().includes('comp'));
    this.adjustLeaveTypeId = (this.viewMode() === 'comp-off' && compOffType?.id) || this.leaveTypes()[0]?.id || null;
    this.adjustDays = 1;
    this.adjustReason = this.viewMode() === 'comp-off' ? 'Comp-off credit for extra workday' : '';
  }

  confirmAdjust(): void {
    const target = this.adjustTarget();
    if (!target || !this.adjustLeaveTypeId || !this.adjustReason.trim()) return;
    this.savingAdjust.set(true);
    this.leaveService
      .adjustLeaveBalance({
        employeeId: target.employeeId,
        leaveTypeId: Number(this.adjustLeaveTypeId),
        year: this.selectedYear(),
        adjustment: Number(this.adjustDays),
        reason: this.adjustReason.trim(),
      })
      .subscribe({
        next: () => {
          this.toastService.success('Leave balance updated successfully.');
          this.adjustTarget.set(null);
          this.savingAdjust.set(false);
          this.loadBalances();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Unable to adjust leave balance.');
          this.savingAdjust.set(false);
        },
      });
  }

  exportCsv(): void {
    exportLeavesToCsv(this.filteredRequests(), `leave-${this.viewMode()}-${formatLocalIsoDate(new Date())}.csv`);
    this.toastService.success('Leave report exported to CSV.');
  }

  empName = getLeaveEmployeeName;
  formatDate = formatDisplayDate;
  stripPrefix = stripKindPrefix;
  statusLabel = leaveStatusLabel;
  statusClass = leaveStatusBadgeClass;
}
