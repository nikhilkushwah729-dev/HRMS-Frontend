import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import {
  VisitDashboardResponse,
  VisitDashboardSummary,
  VisitManagementService,
  VisitRecord,
} from '../../../core/services/visit-management.service';
import { VisitTopStripComponent } from '../visit-top-strip.component';

@Component({
  selector: 'app-visit-dashboard',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink, VisitTopStripComponent],
  template: `
    <div class="mx-auto max-w-[1440px] space-y-5 px-3 py-3 sm:px-4 sm:py-4">
      <div class="sticky top-0 z-20">
        <app-visit-top-strip
          activeRoute="/visit-management/dashboard"
          title="Visit Dashboard"
          subtitle="Live field visits, host activity, upcoming schedules, and overdue follow-ups."
        ></app-visit-top-strip>
      </div>

      <!-- Live KPI Cards -->
      <section class="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div class="rounded-xl border border-teal-200 bg-teal-50/70 p-5 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-teal-700">Today's Visits</p>
          <p class="mt-2.5 text-3xl font-black text-teal-900">{{ loading() ? '…' : summary().todaysVisits }}</p>
        </div>
        <div class="rounded-xl border border-sky-200 bg-sky-50/70 p-5 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-sky-700">In Progress</p>
          <p class="mt-2.5 text-3xl font-black text-sky-900">{{ loading() ? '…' : summary().inProgress }}</p>
        </div>
        <div class="rounded-xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-amber-700">Pending Approval</p>
          <p class="mt-2.5 text-3xl font-black text-amber-900">{{ loading() ? '…' : summary().pendingApproval }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p class="text-[11px] font-black uppercase tracking-wider text-slate-500">Total Visits</p>
          <p class="mt-2.5 text-3xl font-black text-slate-900">{{ loading() ? '…' : summary().total }}</p>
        </div>
      </section>

      <section class="grid gap-4 lg:grid-cols-12">
        <!-- Upcoming Visits -->
        <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-8">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 class="text-base font-black text-slate-900">Upcoming & Recent Visits</h2>
            <a routerLink="/visit-management" class="text-xs font-black text-teal-600 hover:underline">Manage All →</a>
          </div>
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-100 bg-slate-50/80">
                  <th class="px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Visit / Client</th>
                  <th class="px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Host</th>
                  <th class="px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Scheduled</th>
                  <th class="px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @if (loading()) {
                  <tr><td colspan="4" class="px-4 py-10 text-center text-slate-400">Loading live visit data...</td></tr>
                } @else if (upcomingVisits().length === 0) {
                  <tr><td colspan="4" class="px-4 py-10 text-center font-semibold text-slate-400">No upcoming visits scheduled.</td></tr>
                } @else {
                  @for (visit of upcomingVisits(); track visit.id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-3 whitespace-nowrap">
                        <p class="font-bold text-slate-900">{{ visit.title }}</p>
                        <p class="text-[10px] font-semibold text-slate-400">{{ visit.client?.name || visit.visitor?.fullName || 'General Visit' }}</p>
                      </td>
                      <td class="px-4 py-3 text-slate-600 whitespace-nowrap">{{ visit.host?.name || '—' }}</td>
                      <td class="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{{ visit.scheduledStart | date:'medium' }}</td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        <span class="inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase" [ngClass]="statusClass(visit.status)">
                          {{ (visit.status || '').replace('_', ' ') }}
                        </span>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </div>

        <!-- Host Leaderboard & Follow-ups -->
        <div class="space-y-4 lg:col-span-4">
          <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h2 class="border-b border-slate-100 pb-3 text-base font-black text-slate-900">Top Hosts</h2>
            <div class="mt-3 space-y-2.5">
              @if (hostBreakdown().length === 0) {
                <p class="py-6 text-center text-xs font-semibold text-slate-400">No host activity recorded yet.</p>
              } @else {
                @for (item of hostBreakdown(); track item.hostName) {
                  <div class="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs">
                    <span class="font-bold text-slate-800">{{ item.hostName }}</span>
                    <span class="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-black text-teal-800">{{ item.count }} visits</span>
                  </div>
                }
              }
            </div>
          </div>

          <div class="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h2 class="border-b border-slate-100 pb-3 text-base font-black text-slate-900">Due Follow-Ups</h2>
            <p class="mt-2 text-2xl font-black text-rose-600">{{ summary().overdueFollowUps }}</p>
            <p class="mt-1 text-xs font-medium text-slate-500">Overdue follow-up tasks across active visits</p>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class VisitDashboardComponent implements OnInit {
  private readonly visitService = inject(VisitManagementService);

  readonly loading = signal(true);
  readonly summary = signal<VisitDashboardSummary>({
    total: 0,
    planned: 0,
    inProgress: 0,
    completed: 0,
    pendingApproval: 0,
    todaysVisits: 0,
    overdueFollowUps: 0,
    upcomingReminders: 0,
  });
  readonly upcomingVisits = signal<VisitRecord[]>([]);
  readonly hostBreakdown = signal<Array<{ hostName: string; count: number }>>([]);

  ngOnInit(): void {
    this.visitService
      .getDashboard()
      .pipe(catchError(() => of(null as VisitDashboardResponse | null)))
      .subscribe((res) => {
        if (res) {
          this.summary.set(res.summary || this.summary());
          this.upcomingVisits.set(res.upcomingVisits || []);
          this.hostBreakdown.set(res.hostBreakdown || []);
        }
        this.loading.set(false);
      });
  }

  statusClass(status?: string): string {
    if (status === 'completed') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    if (status === 'in_progress') return 'bg-sky-100 text-sky-700 border-sky-200';
    if (status === 'rejected') return 'bg-rose-100 text-rose-700 border-rose-200';
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }
}
