import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  RegularizationRequest,
  RegularizationService,
} from '../../core/services/regularization.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { formatAttendanceTimeDisplay } from '../../core/services/attendance.service';

@Component({
  selector: 'app-my-regularization-requests',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="p-4 sm:p-5">
      <div class="overflow-hidden rounded-md border border-slate-200">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-100">
            <thead class="bg-slate-50/80">
              <tr>
                <th class="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Date</th>
                <th class="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Type</th>
                <th class="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Time In</th>
                <th class="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Time Out</th>
                <th class="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Reason</th>
                <th class="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Status</th>
                <th class="px-5 py-3 text-right text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 bg-white">
              @for (item of rows(); track item.id) {
                <tr class="hover:bg-slate-50/70">
                  <td class="px-5 py-4 text-sm text-slate-700 whitespace-nowrap">{{ formatDate(item.regularizationDate) }}</td>
                  <td class="px-5 py-4 text-sm font-semibold text-slate-900 whitespace-nowrap">{{ formatType(item.type) }}</td>
                  <td class="px-5 py-4 text-sm font-semibold text-slate-800 font-mono whitespace-nowrap">{{ formatPunchTime(item.checkIn) }}</td>
                  <td class="px-5 py-4 text-sm font-semibold text-slate-800 font-mono whitespace-nowrap">{{ formatPunchTime(item.checkOut) }}</td>
                  <td class="px-5 py-4 text-sm text-slate-600">
                    <p>{{ item.reason }}</p>
                    @if ((item.status === 'rejected' || item.status === 'withdrawn') && item.rejectionNote) {
                      <p class="mt-0.5 text-xs text-slate-400">{{ item.rejectionNote }}</p>
                    }
                  </td>
                  <td class="px-5 py-4"><span [class]="statusClass(item.status)">{{ formatStatus(item.status) }}</span></td>
                  <td class="px-5 py-4 text-right">
                    @if (item.status === 'pending') {
                      @if (confirmWithdrawId() === item.id) {
                        <div class="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            (click)="confirmWithdraw(item)"
                            [disabled]="withdrawingId() === item.id"
                            class="rounded-md bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            {{ withdrawingId() === item.id ? 'Withdrawing...' : 'Confirm' }}
                          </button>
                          <button
                            type="button"
                            (click)="cancelConfirmWithdraw()"
                            [disabled]="withdrawingId() === item.id"
                            class="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Keep
                          </button>
                        </div>
                      } @else {
                        <button
                          type="button"
                          (click)="askWithdraw(item.id)"
                          [disabled]="withdrawingId() === item.id"
                          class="rounded-md border border-rose-200 px-3 py-1.5 text-xs font-black text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                        >
                          Withdraw
                        </button>
                      }
                    } @else {
                      <span class="text-xs font-medium text-slate-400">No action</span>
                    }
                  </td>
                </tr>
              }
              @if (rows().length === 0) {
                <tr>
                  <td colspan="7" class="px-5 py-12 text-center text-sm text-slate-500">No requests found for this category.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class MyRegularizationRequestsComponent implements OnInit {
  private readonly regularizationService = inject(RegularizationService);
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly toastService = inject(ToastService);

  readonly items = signal<RegularizationRequest[]>([]);
  readonly withdrawingId = signal<number | null>(null);
  readonly confirmWithdrawId = signal<number | null>(null);
  readonly title = signal('Regularization Requests');
  readonly subtitle = signal(
    'Your attendance correction requests, exactly separated from admin approval queues.',
  );
  readonly ctaLabel = signal('New Request');
  readonly ctaRoute = signal('/self-service/attendance');
  readonly requestType = signal('');

  private readonly currentEmployeeId = Number(
    this.authService.getStoredUser()?.employeeId ??
      this.authService.getStoredUser()?.id ??
      0,
  );

  readonly rows = computed(() =>
    [...this.items()]
      .filter((item) => !this.currentEmployeeId || item.employeeId === this.currentEmployeeId)
      .filter((item) =>
        this.requestType() ? item.type === this.requestType() : true,
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
  );

  ngOnInit(): void {
    const data = this.route.snapshot.data;
    this.title.set(data['title'] || 'Regularization Requests');
    this.subtitle.set(
      data['subtitle'] ||
        'Your attendance correction requests, exactly separated from admin approval queues.',
    );
    this.ctaLabel.set(data['ctaLabel'] || 'New Request');
    this.ctaRoute.set(data['ctaRoute'] || '/self-service/attendance');
    this.requestType.set(data['requestType'] || '');

    this.loadRequests();
  }

  private loadRequests(): void {
    this.regularizationService.getRegularizations({ self: true }).subscribe({
      next: (data) => this.items.set(data),
      error: () => this.items.set([]),
    });
  }

  askWithdraw(id: number): void {
    this.confirmWithdrawId.set(id);
  }

  cancelConfirmWithdraw(): void {
    this.confirmWithdrawId.set(null);
  }

  confirmWithdraw(item: RegularizationRequest): void {
    if (item.status !== 'pending' || this.withdrawingId() === item.id) return;
    this.withdrawingId.set(item.id);

    this.regularizationService.withdrawRegularization(item.id, 'Withdrawn by employee').subscribe({
      next: (updated) => {
        this.items.update((list) =>
          list.map((entry) => (entry.id === item.id ? { ...entry, ...updated, status: 'withdrawn' } : entry)),
        );
        this.withdrawingId.set(null);
        this.confirmWithdrawId.set(null);
        this.toastService.success('Attendance request withdrawn successfully.');
      },
      error: (err) => {
        this.withdrawingId.set(null);
        this.toastService.error(err?.error?.message || 'Unable to withdraw attendance request.');
      },
    });
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  formatPunchTime(value?: string | null): string {
    return formatAttendanceTimeDisplay(value);
  }

  formatType(type: string): string {
    return type.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  }

  formatStatus(status: string): string {
    return status === 'withdrawn' ? 'Withdrawn' : status;
  }

  statusClass(status: string): string {
    const base =
      'inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] ';

    switch (status) {
      case 'approved':
        return `${base} bg-emerald-100 text-emerald-700`;
      case 'rejected':
        return `${base} bg-rose-100 text-rose-700`;
      case 'withdrawn':
        return `${base} bg-slate-200 text-slate-700`;
      default:
        return `${base} bg-amber-100 text-amber-700`;
    }
  }
}
