import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LeaveRequest, LeaveService, LeaveTypeBalance } from '../../core/services/leave.service';
import { OrganizationService } from '../../core/services/organization.service';
import { ToastService } from '../../core/services/toast.service';
import { LeaveTopStripComponent } from './leave-top-strip.component';
import {
  formatDisplayDate,
  leaveStatusBadgeClass,
  leaveStatusLabel,
  matchesLeaveKind,
  stripKindPrefix,
} from './leave.utils';

interface HolidayItem {
  id: number;
  name: string;
  date: string;
  type: string;
}

@Component({
  selector: 'app-self-flexi-holiday',
  standalone: true,
  imports: [CommonModule, FormsModule, LeaveTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-4 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-leave-top-strip
          mode="self"
          activeRoute="/self-service/leave/flexi-holiday"
          title="Flexi Holiday"
        ></app-leave-top-strip>
      </div>

      <div class="grid grid-cols-12 gap-4">
        <!-- Available Holidays -->
        <div class="col-span-12 lg:col-span-6">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div>
                <h2 class="text-lg font-black text-slate-900">Optional / Flexi Holidays</h2>
                <p class="text-xs font-medium text-slate-500">Pick an optional holiday from your organization calendar.</p>
              </div>
              <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-black text-slate-600">
                {{ optionalHolidays().length }}
              </span>
            </div>

            <div class="mt-3 space-y-2.5">
              @if (loading()) {
                <p class="py-10 text-center text-sm text-slate-400">Loading holiday calendar...</p>
              } @else if (optionalHolidays().length === 0) {
                <div class="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                  <p class="text-sm font-bold text-slate-600">No optional holidays configured yet</p>
                  <p class="mt-1 text-xs text-slate-400">Ask HR/Admin to add optional holidays in Settings → Holidays.</p>
                </div>
              } @else {
                @for (h of optionalHolidays(); track h.id) {
                  <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50/70">
                    <div>
                      <p class="text-sm font-black text-slate-900">{{ h.name }}</p>
                      <p class="mt-0.5 text-xs font-semibold text-slate-500">
                        {{ formatDate(h.date) }} ·
                        <span class="uppercase">{{ h.type }}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      (click)="applyHoliday(h)"
                      [disabled]="submittingId() === h.id || alreadyApplied(h.date)"
                      class="rounded-lg px-3.5 py-1.5 text-xs font-black transition disabled:cursor-not-allowed"
                      [ngClass]="
                        alreadyApplied(h.date)
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      "
                    >
                      {{
                        alreadyApplied(h.date)
                          ? 'Requested'
                          : submittingId() === h.id
                            ? 'Applying...'
                            : 'Apply'
                      }}
                    </button>
                  </div>
                }
              }
            </div>
          </div>
        </div>

        <!-- My Flexi Requests -->
        <div class="col-span-12 lg:col-span-6">
          <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div>
                <h2 class="text-lg font-black text-slate-900">My Flexi Holiday Requests</h2>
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
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Holiday</th>
                    <th class="px-4 py-3 text-[11px] font-black uppercase tracking-wider text-slate-500">Status</th>
                    <th class="px-4 py-3 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @if (requests().length === 0) {
                    <tr><td colspan="4" class="px-4 py-12 text-center font-semibold text-slate-400">No flexi holiday requests submitted yet.</td></tr>
                  } @else {
                    @for (req of requests(); track req.id) {
                      <tr class="hover:bg-slate-50/70">
                        <td class="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{{ formatDate(req.startDate) }}</td>
                        <td class="px-4 py-3 text-slate-700">{{ stripPrefix(req.reason) }}</td>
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
export class SelfFlexiHolidayComponent implements OnInit {
  private readonly leaveService = inject(LeaveService);
  private readonly orgService = inject(OrganizationService);
  private readonly toastService = inject(ToastService);

  readonly leaveTypes = signal<LeaveTypeBalance[]>([]);
  readonly holidays = signal<HolidayItem[]>([]);
  readonly allRequests = signal<LeaveRequest[]>([]);
  readonly loading = signal(true);
  readonly submittingId = signal<number | null>(null);

  readonly optionalHolidays = computed(() => {
    const all = this.holidays();
    const opt = all.filter((h) => String(h.type || '').toLowerCase().includes('opt'));
    return opt.length > 0 ? opt : all;
  });

  readonly requests = computed(() =>
    this.allRequests().filter((r) => matchesLeaveKind(r, 'flexi')),
  );

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.leaveService.getLeaveBalances().subscribe({
      next: (types) => this.leaveTypes.set(types || []),
      error: () => this.leaveTypes.set([]),
    });

    this.orgService.getHolidays().subscribe({
      next: (items) => {
        const mapped = (items || []).map((h: any) => ({
          id: Number(h.id || 0),
          name: String(h.name || 'Holiday'),
          date: String(h.date || h.holidayDate || h.holiday_date || '').slice(0, 10),
          type: String(h.type || 'optional'),
        }));
        this.holidays.set(mapped.filter((h) => Boolean(h.date)));
        this.loading.set(false);
      },
      error: () => {
        this.holidays.set([]);
        this.loading.set(false);
      },
    });

    this.leaveService.getLeaveHistory({ self: true }).subscribe({
      next: (rows) => this.allRequests.set(rows || []),
      error: () => this.allRequests.set([]),
    });
  }

  alreadyApplied(date: string): boolean {
    return this.requests().some(
      (r) => String(r.startDate || '').slice(0, 10) === date && r.status !== 'rejected' && r.status !== 'cancelled',
    );
  }

  applyHoliday(h: HolidayItem): void {
    const leaveTypeId = this.leaveTypes()[0]?.id;
    if (!leaveTypeId) {
      this.toastService.error('No leave types configured yet.');
      return;
    }
    this.submittingId.set(h.id);
    this.leaveService
      .applyLeave({
        leaveTypeId,
        startDate: h.date,
        endDate: h.date,
        durationType: 'full_day',
        reason: `[Flexi Holiday] ${h.name}`,
      })
      .subscribe({
        next: () => {
          this.toastService.success(`Flexi holiday request submitted for ${h.name}.`);
          this.submittingId.set(null);
          this.loadData();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Unable to apply flexi holiday.');
          this.submittingId.set(null);
        },
      });
  }

  withdraw(id: number): void {
    if (!confirm('Withdraw this flexi holiday request?')) return;
    this.leaveService.withdrawLeave(id).subscribe({
      next: () => {
        this.toastService.success('Flexi holiday request withdrawn.');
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
