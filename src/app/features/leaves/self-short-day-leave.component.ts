import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LeaveRequest,
  LeaveService,
  LeaveTypeBalance,
} from '../../core/services/leave.service';
import { ToastService } from '../../core/services/toast.service';
import { formatLocalIsoDate } from '../../core/utils/date-utils';
import { LeaveTopStripComponent } from './leave-top-strip.component';
import {
  formatDisplayDate,
  leaveStatusBadgeClass,
  leaveStatusLabel,
  matchesLeaveKind,
  stripKindPrefix,
} from './leave.utils';

@Component({
  selector: 'app-self-short-day-leave',
  standalone: true,
  imports: [CommonModule, FormsModule, LeaveTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-leave-top-strip
          mode="self"
          activeRoute="/self-service/leave/short-day"
          title="Short Day Leave"
        ></app-leave-top-strip>
      </div>

      <div class="grid grid-cols-12 gap-4">
        <!-- Left: Apply Short Day Form -->
        <div class="col-span-12 lg:col-span-5">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <h2 class="text-lg font-black text-slate-900">Apply Short Day Leave</h2>
            <p class="mt-1 text-xs font-medium text-slate-500">Request a half-day session leave (First Half or Second Half).</p>
            <hr class="my-3.5 border-slate-100" />

            <form (ngSubmit)="submit()" class="space-y-4">
              <div>
                <label class="mb-1.5 block text-xs font-bold text-slate-700">Leave Type <span class="text-rose-500">*</span></label>
                <select
                  [(ngModel)]="selectedLeaveTypeId"
                  name="leaveTypeId"
                  required
                  class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                >
                  <option [ngValue]="null">Choose leave type</option>
                  @for (lt of leaveTypes(); track lt.id) {
                    <option [ngValue]="lt.id">{{ lt.typeName }} ({{ lt.remaining }} left)</option>
                  }
                </select>
                @if (selectedBalance()) {
                  <span class="mt-2 inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    Remaining: {{ selectedBalance()!.remaining }} day(s)
                  </span>
                }
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-bold text-slate-700">Date <span class="text-rose-500">*</span></label>
                <input
                  type="date"
                  [(ngModel)]="leaveDate"
                  name="leaveDate"
                  required
                  class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-bold text-slate-700">Session <span class="text-rose-500">*</span></label>
                <div class="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    (click)="session = 'first_half'"
                    class="rounded-lg border px-3 py-2.5 text-xs font-black transition"
                    [ngClass]="
                      session === 'first_half'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    "
                  >
                    First Half (AM)
                  </button>
                  <button
                    type="button"
                    (click)="session = 'second_half'"
                    class="rounded-lg border px-3 py-2.5 text-xs font-black transition"
                    [ngClass]="
                      session === 'second_half'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    "
                  >
                    Second Half (PM)
                  </button>
                </div>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-bold text-slate-700">Reason <span class="text-rose-500">*</span></label>
                <textarea
                  [(ngModel)]="reason"
                  name="reason"
                  rows="3"
                  required
                  maxlength="500"
                  placeholder="Enter reason for short day leave..."
                  class="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                ></textarea>
              </div>

              <button
                type="submit"
                [disabled]="submitting() || !selectedLeaveTypeId || !leaveDate || !reason.trim()"
                class="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {{ submitting() ? 'Submitting...' : 'Submit Short Day Leave' }}
              </button>
            </form>
          </div>
        </div>

        <!-- Right: My Short Day Requests -->
        <div class="col-span-12 lg:col-span-7">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <h2 class="text-lg font-black text-slate-900">My Short Day Leave Requests</h2>
                <p class="text-xs font-medium text-slate-500">{{ requests().length }} record(s)</p>
              </div>
              <button
                type="button"
                (click)="loadData()"
                class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>

            <div class="mt-3 overflow-x-auto">
              <table class="min-w-full border-collapse text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-100 bg-slate-50/80">
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Date</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Type</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Session</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Reason</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                    <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @if (loading()) {
                    <tr><td colspan="6" class="px-4 py-10 text-center text-slate-400">Loading requests...</td></tr>
                  } @else if (requests().length === 0) {
                    <tr><td colspan="6" class="px-4 py-12 text-center font-semibold text-slate-400">No short day leave requests yet.</td></tr>
                  } @else {
                    @for (req of requests(); track req.id) {
                      <tr class="hover:bg-slate-50/70">
                        <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{{ formatDate(req.startDate) }}</td>
                        <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{{ req.leaveType?.typeName || 'Leave' }}</td>
                        <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">
                          {{ req.halfDaySession === 'second_half' ? 'Second Half' : 'First Half' }}
                        </td>
                        <td class="px-4 py-3 text-slate-600">{{ stripPrefix(req.reason) }}</td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusClass(req.status)">
                            {{ statusLabel(req.status) }}
                          </span>
                        </td>
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          @if (req.status === 'pending') {
                            <button
                              type="button"
                              (click)="withdraw(req.id)"
                              class="rounded-md border border-rose-200 px-2.5 py-1 text-[11px] font-black text-rose-600 hover:bg-rose-50"
                            >
                              Withdraw
                            </button>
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
        </div>
      </div>
    </div>
  `,
})
export class SelfShortDayLeaveComponent implements OnInit {
  private readonly leaveService = inject(LeaveService);
  private readonly toastService = inject(ToastService);

  readonly leaveTypes = signal<LeaveTypeBalance[]>([]);
  readonly allRequests = signal<LeaveRequest[]>([]);
  readonly loading = signal(true);
  readonly submitting = signal(false);

  selectedLeaveTypeId: number | null = null;
  leaveDate = formatLocalIsoDate(new Date());
  session: 'first_half' | 'second_half' = 'first_half';
  reason = '';

  readonly requests = computed(() =>
    this.allRequests().filter((r) => matchesLeaveKind(r, 'short-day')),
  );

  selectedBalance(): LeaveTypeBalance | undefined {
    return this.leaveTypes().find((t) => Number(t.id) === Number(this.selectedLeaveTypeId));
  }

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.leaveService.getLeaveBalances().subscribe({
      next: (types) => {
        this.leaveTypes.set(types);
        if (!this.selectedLeaveTypeId && types.length > 0) {
          this.selectedLeaveTypeId = types[0].id;
        }
      },
      error: () => this.leaveTypes.set([]),
    });

    this.leaveService.getLeaveHistory({ self: true }).subscribe({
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

  submit(): void {
    if (!this.selectedLeaveTypeId || !this.leaveDate || !this.reason.trim()) return;
    this.submitting.set(true);
    this.leaveService
      .applyLeave({
        leaveTypeId: Number(this.selectedLeaveTypeId),
        startDate: this.leaveDate,
        endDate: this.leaveDate,
        durationType: 'half_day',
        halfDaySession: this.session,
        requestKind: 'short-day',
        reason: this.reason.trim(),
      })
      .subscribe({
        next: () => {
          this.toastService.success('Short day leave request submitted.');
          this.reason = '';
          this.submitting.set(false);
          this.loadData();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Unable to submit short day leave.');
          this.submitting.set(false);
        },
      });
  }

  withdraw(id: number): void {
    if (!confirm('Withdraw this short day leave request?')) return;
    this.leaveService.withdrawLeave(id).subscribe({
      next: () => {
        this.toastService.success('Short day leave request withdrawn.');
        this.loadData();
      },
      error: (err) => this.toastService.error(err?.error?.message || 'Unable to withdraw request.'),
    });
  }

  formatDate = formatDisplayDate;
  stripPrefix = stripKindPrefix;
  statusLabel = leaveStatusLabel;
  statusClass = leaveStatusBadgeClass;
}
