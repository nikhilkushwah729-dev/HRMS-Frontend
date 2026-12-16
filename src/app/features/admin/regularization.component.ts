import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import {
  RegularizationService,
  RegularizationRequest,
} from '../../core/services/regularization.service';
import { ToastService } from '../../core/services/toast.service';
import { PermissionService } from '../../core/services/permission.service';
import { AuthService } from '../../core/services/auth.service';
import {
  AiEmployeeAssistantService,
  AiAnomalyResponse,
} from '../../core/services/ai-employee-assistant.service';
import {
  UiSelectAdvancedComponent,
  SelectOption,
} from '../../core/components/ui/ui-select-advanced.component';

type StatusFilter = '' | 'pending' | 'approved' | 'rejected' | 'withdrawn';

interface StatusTabConfig {
  label: string;
  value: StatusFilter;
  dotClass: string;
}

@Component({
  selector: 'app-regularization',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, UiSelectAdvancedComponent],
  template: `
    <div class="mx-auto max-w-7xl space-y-6 pb-10">
      <!-- Hero Header -->
      <section class="app-module-hero">
        <div
          class="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"
        >
          <div class="max-w-2xl space-y-3">
            <div class="flex flex-wrap items-center gap-2.5">
              <span class="app-page-header-chip">Attendance Control</span>
              <span
                class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold"
                [ngClass]="
                  pendingCount() > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                "
              >
                <span
                  class="h-1.5 w-1.5 rounded-full"
                  [ngClass]="
                    pendingCount() > 0
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-emerald-500'
                  "
                ></span>
                {{
                  pendingCount() > 0
                    ? pendingCount() + ' pending review'
                    : 'Queue clear'
                }}
              </span>
            </div>

            <div>
              <h1 class="app-module-title">Regularization requests</h1>
              <p class="app-module-text mt-2">
                Review missed punches, timing corrections, and attendance
                exceptions from one approval workspace.
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                (click)="openModal()"
                class="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-4 w-4"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fill-rule="evenodd"
                    d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                    clip-rule="evenodd"
                  />
                </svg>
                New Request
              </button>

              <button
                type="button"
                (click)="loadRegularizations()"
                [disabled]="loading"
                class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-4 w-4 text-slate-500"
                  [class.animate-spin]="loading"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M16 21v-5h5" />
                </svg>
                {{ loading ? 'Refreshing...' : 'Refresh' }}
              </button>
            </div>
          </div>

          <!-- Highlight Summary Panel -->
          <div class="app-module-highlight w-full lg:w-[300px] lg:shrink-0">
            <div class="flex items-center justify-between gap-2">
              <p class="app-module-highlight-label">Open approvals</p>
              <span
                class="inline-flex h-8 w-8 items-center justify-center rounded-lg"
                [ngClass]="
                  pendingCount() > 0
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                "
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                >
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </span>
            </div>

            <p class="app-module-highlight-value mt-3 tabular-nums">
              {{ pendingCount() }}
            </p>

            <div
              class="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3 text-xs text-slate-600"
            >
              <span>Total requests in view</span>
              <span class="font-bold text-slate-900 tabular-nums">
                {{ regularizations.length }}
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- KPI Overview Strip (Click to Filter) -->
      <section class="app-stat-grid">
        <button
          type="button"
          (click)="setStatusFilter('')"
          class="app-stat-card text-left transition hover:-translate-y-0.5 hover:shadow-md"
          [ngClass]="
            !filters.status
              ? 'ring-2 ring-slate-900/15 border-slate-300'
              : 'border-slate-200/80'
          "
        >
          <div class="flex items-center justify-between">
            <span class="app-stat-label">Total Requests</span>
            <span
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </span>
          </div>
          <p class="app-stat-value mt-3 tabular-nums">
            {{ allRegularizations.length }}
          </p>
          <p class="mt-1.5 text-xs text-slate-500">All recorded requests</p>
        </button>

        <button
          type="button"
          (click)="setStatusFilter('pending')"
          class="app-stat-card text-left transition hover:-translate-y-0.5 hover:shadow-md"
          [ngClass]="
            filters.status === 'pending'
              ? 'ring-2 ring-amber-500/30 border-amber-300'
              : 'border-slate-200/80'
          "
        >
          <div class="flex items-center justify-between">
            <span class="app-stat-label text-amber-700">Pending</span>
            <span
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
          </div>
          <p class="app-stat-value mt-3 text-amber-700 tabular-nums">
            {{ pendingCount() }}
          </p>
          <p class="mt-1.5 text-xs text-slate-500">Awaiting manager action</p>
        </button>

        <button
          type="button"
          (click)="setStatusFilter('approved')"
          class="app-stat-card text-left transition hover:-translate-y-0.5 hover:shadow-md"
          [ngClass]="
            filters.status === 'approved'
              ? 'ring-2 ring-emerald-500/30 border-emerald-300'
              : 'border-slate-200/80'
          "
        >
          <div class="flex items-center justify-between">
            <span class="app-stat-label text-emerald-700">Approved</span>
            <span
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
              >
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </span>
          </div>
          <p class="app-stat-value mt-3 text-emerald-700 tabular-nums">
            {{ approvedCount() }}
          </p>
          <p class="mt-1.5 text-xs text-slate-500">Approved time logs</p>
        </button>

        <button
          type="button"
          (click)="setStatusFilter('rejected')"
          class="app-stat-card text-left transition hover:-translate-y-0.5 hover:shadow-md"
          [ngClass]="
            filters.status === 'rejected'
              ? 'ring-2 ring-rose-500/30 border-rose-300'
              : 'border-slate-200/80'
          "
        >
          <div class="flex items-center justify-between">
            <span class="app-stat-label text-rose-700">Rejected</span>
            <span
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </span>
          </div>
          <p class="app-stat-value mt-3 text-rose-700 tabular-nums">
            {{ rejectedCount() }}
          </p>
          <p class="mt-1.5 text-xs text-slate-500">Declined corrections</p>
        </button>
      </section>

      <!-- Filters & Quick Status Tabs -->
      <section class="app-surface-card rounded-xl p-5 space-y-4">
        <div
          class="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <!-- Status Tabs -->
          <div class="inline-flex flex-wrap gap-1.5 rounded-lg bg-slate-100/90 p-1">
            @for (tab of statusTabs; track tab.value) {
              <button
                type="button"
                (click)="setStatusFilter(tab.value)"
                class="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition"
                [ngClass]="
                  (filters.status || '') === tab.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                "
              >
                <span class="h-1.5 w-1.5 rounded-full" [ngClass]="tab.dotClass"></span>
                <span>{{ tab.label }}</span>
                <span
                  class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 tabular-nums"
                >
                  {{ getStatusCount(tab.value) }}
                </span>
              </button>
            }
          </div>

          <div class="flex items-center gap-2">
            @if (hasActiveFilters()) {
              <button
                type="button"
                (click)="resetFilters()"
                class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
                Reset filters
              </button>
            }
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <!-- Search -->
          <div class="lg:col-span-2">
            <label
              class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
              >Search</label
            >
            <div class="relative">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                [(ngModel)]="filters.search"
                (ngModelChange)="scheduleApplyFilters()"
                placeholder="Search employee name, email, or reason..."
                class="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm text-slate-700 shadow-sm transition placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/10"
              />
              @if (filters.search) {
                <button
                  type="button"
                  (click)="filters.search = ''; applyFilters()"
                  class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              }
            </div>
          </div>

          <!-- Type -->
          <div>
            <label
              class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
              >Request Type</label
            >
            <app-ui-select-advanced
              [(ngModel)]="filters.type"
              (ngModelChange)="applyFilters()"
              [options]="typeFilterOptions"
              placeholder="All Types"
              size="sm"
              [searchable]="false"
              [showFooter]="false"
            ></app-ui-select-advanced>
          </div>

          <!-- Date From -->
          <div>
            <label
              class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
              >Date From</label
            >
            <input
              type="date"
              [(ngModel)]="filters.startDate"
              (change)="applyFilters()"
              class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm transition focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/10"
            />
          </div>

          <!-- Date To -->
          <div>
            <label
              class="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
              >Date To</label
            >
            <input
              type="date"
              [(ngModel)]="filters.endDate"
              (change)="applyFilters()"
              class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm transition focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/10"
            />
          </div>
        </div>
      </section>

      <!-- Table Card -->
      <section class="app-surface-card overflow-hidden rounded-xl">
        <div
          class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4"
        >
          <div class="flex items-center gap-2.5">
            <h2 class="text-sm font-bold text-slate-900">Approval Queue</h2>
            <span
              class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums"
            >
              {{ regularizations.length }}
              {{ regularizations.length === 1 ? 'request' : 'requests' }}
            </span>
          </div>

          @if (regularizations.length > 0) {
            <p class="text-xs text-slate-500 tabular-nums">
              Page {{ currentPage }} of {{ totalPages() }}
            </p>
          }
        </div>

        @if (loading) {
          <div class="flex flex-col items-center justify-center gap-3 py-20">
            <div
              class="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900"
            ></div>
            <p class="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
              Loading regularization requests...
            </p>
          </div>
        } @else if (regularizations.length === 0) {
          <!-- Empty State -->
          <div
            class="flex flex-col items-center justify-center px-6 py-16 text-center"
          >
            <div
              class="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 shadow-sm"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-7 w-7"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <path d="m9 16 2 2 4-4" />
              </svg>
            </div>
            <h3 class="mt-4 text-base font-bold text-slate-900">
              {{
                hasActiveFilters()
                  ? 'No matching requests found'
                  : 'No regularization requests yet'
              }}
            </h3>
            <p class="mt-1.5 max-w-md text-sm text-slate-500">
              {{
                hasActiveFilters()
                  ? 'No regularization entries match your current filter selection. Try adjusting or clearing your filters.'
                  : 'When employees submit missed punch or timing correction requests, they will appear here for review.'
              }}
            </p>
            <div class="mt-5 flex flex-wrap items-center justify-center gap-3">
              @if (hasActiveFilters()) {
                <button
                  type="button"
                  (click)="resetFilters()"
                  class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                >
                  Clear Filters
                </button>
              }
              <button
                type="button"
                (click)="openModal()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-4 w-4"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fill-rule="evenodd"
                    d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                    clip-rule="evenodd"
                  />
                </svg>
                New Request
              </button>
            </div>
          </div>
        } @else {
          <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-slate-200">
              <thead class="bg-slate-50/90">
                <tr>
                  <th
                    class="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Date
                  </th>
                  <th
                    class="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Employee
                  </th>
                  <th
                    class="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Type
                  </th>
                  <th
                    class="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Check In
                  </th>
                  <th
                    class="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Check Out
                  </th>
                  <th
                    class="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Reason
                  </th>
                  <th
                    class="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Status
                  </th>
                  <th
                    class="px-5 py-3.5 text-right text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 bg-white">
                @for (req of paginatedRegularizations(); track req.id) {
                  <tr class="transition-colors hover:bg-slate-50/80">
                    <td class="whitespace-nowrap px-5 py-4">
                      <div class="text-sm font-semibold text-slate-900">
                        {{ req.regularizationDate | date: 'dd MMM yyyy' }}
                      </div>
                      <div class="text-xs text-slate-400">
                        {{ req.regularizationDate | date: 'EEE' }}
                      </div>
                    </td>

                    <td class="whitespace-nowrap px-5 py-4">
                      <div class="flex items-center gap-3">
                        <div
                          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white"
                        >
                          {{ getEmployeeInitials(req) }}
                        </div>
                        <div class="min-w-0">
                          <div class="truncate text-sm font-semibold text-slate-900">
                            {{ getEmployeeName(req) }}
                          </div>
                          @if (req.employee?.email) {
                            <div class="truncate text-xs text-slate-500">
                              {{ req.employee?.email }}
                            </div>
                          }
                        </div>
                      </div>
                    </td>

                    <td class="whitespace-nowrap px-5 py-4 text-sm">
                      <span [class]="getTypeClass(req.type)">
                        {{ formatType(req.type) }}
                      </span>
                    </td>

                    <td class="whitespace-nowrap px-5 py-4">
                      @if (req.checkIn) {
                        <span
                          class="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 tabular-nums"
                        >
                          {{ req.checkIn }}
                        </span>
                      } @else {
                        <span class="text-sm text-slate-400">—</span>
                      }
                    </td>

                    <td class="whitespace-nowrap px-5 py-4">
                      @if (req.checkOut) {
                        <span
                          class="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 tabular-nums"
                        >
                          {{ req.checkOut }}
                        </span>
                      } @else {
                        <span class="text-sm text-slate-400">—</span>
                      }
                    </td>

                    <td class="max-w-xs px-5 py-4">
                      <p
                        class="truncate text-sm text-slate-700"
                        [title]="req.reason"
                      >
                        {{ req.reason }}
                      </p>
                      @if ((req.status === 'rejected' || req.status === 'withdrawn') && req.rejectionNote) {
                        <p
                          class="mt-0.5 truncate text-xs"
                          [class]="req.status === 'withdrawn' ? 'text-slate-500' : 'text-rose-600'"
                          [title]="req.rejectionNote"
                        >
                          Note: {{ req.rejectionNote }}
                        </p>
                      }
                    </td>

                    <td class="whitespace-nowrap px-5 py-4">
                      <span [class]="getStatusClass(req.status)">
                        <span
                          class="h-1.5 w-1.5 rounded-full"
                          [ngClass]="{
                            'bg-amber-500': req.status === 'pending',
                            'bg-emerald-500': req.status === 'approved',
                            'bg-rose-500': req.status === 'rejected',
                            'bg-slate-400': req.status === 'withdrawn',
                          }"
                        ></span>
                        {{ req.status | titlecase }}
                      </span>
                    </td>

                    <td class="whitespace-nowrap px-5 py-4 text-right text-sm">
                      @if (req.status === 'pending') {
                        <div class="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            (click)="runAiAudit(req)"
                            class="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-700 transition hover:bg-purple-100"
                          >
                            AI Audit
                          </button>

                          @if (canWithdraw(req)) {
                            @if (confirmWithdrawId === req.id) {
                              <button
                                type="button"
                                (click)="withdrawRequest(req)"
                                [disabled]="processingId === req.id"
                                class="rounded-md bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
                              >
                                {{ processingId === req.id ? 'Withdrawing...' : 'Confirm' }}
                              </button>
                              <button
                                type="button"
                                (click)="cancelWithdrawPrompt()"
                                [disabled]="processingId === req.id"
                                class="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                              >
                                Keep
                              </button>
                            } @else {
                              <button
                                type="button"
                                (click)="askWithdrawPrompt(req.id)"
                                [disabled]="processingId === req.id"
                                class="rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                              >
                                Withdraw
                              </button>
                            }
                          }

                          @if (isAdmin) {
                            <button
                              type="button"
                              (click)="approveRequest(req)"
                              [disabled]="processingId === req.id"
                              class="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                            >
                              {{
                                processingId === req.id ? 'Saving...' : 'Approve'
                              }}
                            </button>

                            <button
                              type="button"
                              (click)="openRejectModal(req)"
                              [disabled]="processingId === req.id"
                              class="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          }
                        </div>
                      } @else {
                        <span class="text-xs font-medium text-slate-400">
                          {{ req.status === 'withdrawn' ? 'Withdrawn' : 'Reviewed' }}
                        </span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Pagination Footer -->
          <div
            class="flex flex-col items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-3.5 sm:flex-row"
          >
            <div class="text-xs font-medium text-slate-600 tabular-nums">
              Showing
              <span class="font-semibold text-slate-900">
                {{ (currentPage - 1) * pageSize + 1 }}
              </span>
              to
              <span class="font-semibold text-slate-900">
                {{ Math.min(currentPage * pageSize, totalItems) }}
              </span>
              of
              <span class="font-semibold text-slate-900">{{ totalItems }}</span>
              entries
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="goToPage(currentPage - 1)"
                [disabled]="currentPage === 1"
                class="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                (click)="goToPage(currentPage + 1)"
                [disabled]="currentPage * pageSize >= totalItems"
                class="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        }
      </section>
    </div>

    <!-- AI Audit Modal -->
    @if (showAiAuditModal) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        (click)="closeAiAuditModal()"
      >
        <div
          class="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          (click)="$event.stopPropagation()"
        >
          <div
            class="flex items-center justify-between border-b border-slate-100 pb-3"
          >
            <div class="flex items-center gap-2 text-purple-700">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path
                  d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"
                />
              </svg>
              <h3 class="text-lg font-bold text-slate-900">
                AI Attendance Anomaly Audit
              </h3>
            </div>
            <button
              type="button"
              (click)="closeAiAuditModal()"
              class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close modal"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          @if (aiAuditLoading) {
            <div class="flex flex-col items-center space-y-3 py-8">
              <div
                class="h-8 w-8 animate-spin rounded-full border-4 border-purple-200 border-t-purple-600"
              ></div>
              <p class="text-xs font-semibold text-slate-600">
                Running AI Geofence & Pattern Audit...
              </p>
            </div>
          } @else if (aiAuditResult) {
            <div class="space-y-4">
              <div
                class="flex items-center justify-between rounded-xl p-3.5"
                [ngClass]="{
                  'border border-emerald-200 bg-emerald-50 text-emerald-800':
                    aiAuditResult.riskLevel === 'low',
                  'border border-amber-200 bg-amber-50 text-amber-800':
                    aiAuditResult.riskLevel === 'medium',
                  'border border-rose-200 bg-rose-50 text-rose-800':
                    aiAuditResult.riskLevel === 'high',
                }"
              >
                <span class="text-xs font-bold uppercase tracking-wider">
                  Risk Level
                </span>
                <span
                  class="rounded-full px-3 py-1 text-xs font-extrabold uppercase"
                  [ngClass]="{
                    'bg-emerald-200 text-emerald-900':
                      aiAuditResult.riskLevel === 'low',
                    'bg-amber-200 text-amber-900':
                      aiAuditResult.riskLevel === 'medium',
                    'bg-rose-200 text-rose-900':
                      aiAuditResult.riskLevel === 'high',
                  }"
                >
                  {{ aiAuditResult.riskLevel }} Risk
                </span>
              </div>

              <div>
                <p
                  class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  Detected Indicators
                </p>
                <ul class="space-y-1.5 text-xs text-slate-700">
                  @for (flag of aiAuditResult.flags; track flag) {
                    <li class="flex items-start gap-2">
                      <span class="font-bold text-purple-600">•</span>
                      <span>{{ flag }}</span>
                    </li>
                  }
                </ul>
              </div>

              <div class="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p
                  class="text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  AI Recommendation
                </p>
                <p class="mt-1 text-xs font-semibold text-slate-800">
                  {{ aiAuditResult.recommendation }}
                </p>
              </div>
            </div>
          }

          <div class="flex justify-end pt-2">
            <button
              type="button"
              (click)="closeAiAuditModal()"
              class="rounded-lg bg-slate-900 px-5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              Close Audit
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Reject Request Modal -->
    @if (rejectTarget) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-sm"
        (click)="closeRejectModal()"
      >
        <div
          class="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          (click)="$event.stopPropagation()"
        >
          <div
            class="flex items-start justify-between border-b border-slate-100 px-6 py-4"
          >
            <div>
              <h3 class="text-base font-bold text-slate-900">
                Reject Regularization Request
              </h3>
              <p class="mt-0.5 text-xs text-slate-500">
                {{ getEmployeeName(rejectTarget) }} ·
                {{ rejectTarget.regularizationDate | date: 'dd MMM yyyy' }}
              </p>
            </div>
            <button
              type="button"
              (click)="closeRejectModal()"
              class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close modal"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div class="p-6">
            <label
              class="mb-1.5 block text-xs font-bold uppercase tracking-[0.14em] text-slate-500"
            >
              Rejection Reason (Optional)
            </label>
            <textarea
              [(ngModel)]="rejectionReason"
              rows="3"
              placeholder="Explain why this regularization request is being rejected..."
              class="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-700 focus:border-rose-500 focus:outline-none focus:ring-4 focus:ring-rose-500/10"
            ></textarea>
          </div>

          <div
            class="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4"
          >
            <button
              type="button"
              (click)="closeRejectModal()"
              class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="confirmReject()"
              [disabled]="processingId === rejectTarget.id"
              class="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
            >
              {{
                processingId === rejectTarget.id
                  ? 'Rejecting...'
                  : 'Confirm Rejection'
              }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Create/Edit Regularization Modal -->
    @if (showModal) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-sm"
        (click)="closeModal()"
      >
        <div
          class="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          (click)="$event.stopPropagation()"
        >
          <div
            class="flex items-start justify-between border-b border-slate-100 px-6 py-5"
          >
            <div>
              <h3 class="text-lg font-bold text-slate-900">
                {{ editingId ? 'Update' : 'New' }} Regularization Request
              </h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Submit a punch timing correction or attendance exception log.
              </p>
            </div>
            <button
              type="button"
              (click)="closeModal()"
              class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close modal"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div class="space-y-4 p-6">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-sm font-medium text-slate-700">
                  Date <span class="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  [(ngModel)]="formData.regularizationDate"
                  required
                  class="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/10"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-sm font-medium text-slate-700">
                  Type <span class="text-rose-500">*</span>
                </label>
                <app-ui-select-advanced
                  [(ngModel)]="formData.type"
                  [options]="typeFormOptions"
                  size="sm"
                  [searchable]="false"
                  [showFooter]="false"
                  [allowClear]="false"
                  [required]="true"
                ></app-ui-select-advanced>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-sm font-medium text-slate-700">
                  Check In Time
                </label>
                <input
                  type="time"
                  [(ngModel)]="formData.checkIn"
                  class="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/10"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-sm font-medium text-slate-700">
                  Check Out Time
                </label>
                <input
                  type="time"
                  [(ngModel)]="formData.checkOut"
                  class="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/10"
                />
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-slate-700">
                Reason <span class="text-rose-500">*</span>
              </label>
              <textarea
                [(ngModel)]="formData.reason"
                rows="3"
                required
                class="w-full rounded-md border border-slate-200 px-3.5 py-2.5 text-sm text-slate-700 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/10"
                placeholder="Reason for regularization..."
              ></textarea>
            </div>
          </div>

          <div
            class="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4"
          >
            <button
              type="button"
              (click)="closeModal()"
              class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="saveRegularization()"
              [disabled]="saving"
              class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {{ saving ? 'Saving...' : 'Submit Request' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class RegularizationComponent implements OnInit, OnDestroy {
  private regularizationService = inject(RegularizationService);
  private toastService = inject(ToastService);
  private route = inject(ActivatedRoute);
  private aiAssistant = inject(AiEmployeeAssistantService);
  private permissionService = inject(PermissionService);
  private authService = inject(AuthService);
  private filterDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  allRegularizations: RegularizationRequest[] = [];
  regularizations: RegularizationRequest[] = [];
  loading = false;
  saving = false;
  processingId: number | null = null;
  showModal = false;
  editingId: number | null = null;
  isAdmin = this.permissionService.hasPermission(this.authService.getStoredUser(), 'attendance.approve');
  Math = Math;

  currentPage = 1;
  pageSize = 10;
  totalItems = 0;

  rejectTarget: RegularizationRequest | null = null;
  rejectionReason = '';
  confirmWithdrawId: number | null = null;
  readonly currentUserId = Number(
    this.authService.getStoredUser()?.employeeId ??
      this.authService.getStoredUser()?.id ??
      0,
  );

  showAiAuditModal = false;
  aiAuditLoading = false;
  aiAuditResult: AiAnomalyResponse['data'] | null = null;

  filters = {
    search: '',
    status: '' as StatusFilter | null,
    type: '' as string | null,
    startDate: '',
    endDate: '',
  };

  formData = {
    regularizationDate: '',
    type: 'late_arrival',
    checkIn: '',
    checkOut: '',
    reason: '',
  };

  readonly statusTabs: StatusTabConfig[] = [
    { label: 'All', value: '', dotClass: 'bg-slate-400' },
    { label: 'Pending', value: 'pending', dotClass: 'bg-amber-500' },
    { label: 'Approved', value: 'approved', dotClass: 'bg-emerald-500' },
    { label: 'Rejected', value: 'rejected', dotClass: 'bg-rose-500' },
    { label: 'Withdrawn', value: 'withdrawn', dotClass: 'bg-slate-400' },
  ];

  typeFilterOptions: SelectOption[] = [
    { label: 'All Types', value: '' },
    { label: 'Late Arrival', value: 'late_arrival' },
    { label: 'Early Departure', value: 'early_departure' },
    { label: 'Missed Punch', value: 'missed_punch' },
    { label: 'Overtime', value: 'overtime' },
    { label: 'Other', value: 'other' },
  ];

  typeFormOptions: SelectOption[] = [
    { label: 'Late Arrival', value: 'late_arrival' },
    { label: 'Early Departure', value: 'early_departure' },
    { label: 'Missed Punch', value: 'missed_punch' },
    { label: 'Overtime', value: 'overtime' },
    { label: 'Other', value: 'other' },
  ];

  ngOnInit() {
    const filterType = this.route.snapshot.data['filterType'];
    if (filterType) {
      this.filters.type = filterType;
    }
    const qp = this.route.snapshot.queryParamMap;
    const employeeParam = qp.get('employee') || qp.get('search');
    const dateParam = qp.get('date');
    const typeParam = qp.get('type');
    if (employeeParam) {
      this.filters.search = employeeParam;
    }
    if (dateParam) {
      this.filters.startDate = dateParam;
      this.filters.endDate = dateParam;
    }
    if (typeParam) {
      this.filters.type = typeParam;
    }
    this.loadRegularizations();
  }

  ngOnDestroy() {
    if (this.filterDebounceTimer) {
      clearTimeout(this.filterDebounceTimer);
    }
  }

  scheduleApplyFilters() {
    if (this.filterDebounceTimer) {
      clearTimeout(this.filterDebounceTimer);
    }
    this.filterDebounceTimer = setTimeout(() => this.applyFilters(), 200);
  }

  pendingCount(): number {
    return this.allRegularizations.filter((item) => item.status === 'pending')
      .length;
  }

  approvedCount(): number {
    return this.allRegularizations.filter((item) => item.status === 'approved')
      .length;
  }

  rejectedCount(): number {
    return this.allRegularizations.filter((item) => item.status === 'rejected')
      .length;
  }

  getStatusCount(status: StatusFilter): number {
    if (!status) return this.allRegularizations.length;
    return this.allRegularizations.filter((item) => item.status === status)
      .length;
  }

  setStatusFilter(status: StatusFilter) {
    this.filters.status = status;
    this.applyFilters();
  }

  hasActiveFilters(): boolean {
    return Boolean(
      this.filters.search.trim() ||
        this.filters.status ||
        this.filters.type ||
        this.filters.startDate ||
        this.filters.endDate,
    );
  }

  resetFilters() {
    this.filters = {
      search: '',
      status: '',
      type: '',
      startDate: '',
      endDate: '',
    };
    this.applyFilters();
  }

  loadRegularizations() {
    this.loading = true;
    this.regularizationService.getRegularizations().subscribe({
      next: (data) => {
        this.allRegularizations = [...data].sort(
          (a, b) =>
            new Date(b.regularizationDate || b.createdAt).getTime() -
            new Date(a.regularizationDate || a.createdAt).getTime(),
        );
        this.applyFilters();
        this.loading = false;
      },
      error: () => {
        this.toastService.error('Failed to load regularization requests');
        this.loading = false;
      },
    });
  }

  applyFilters() {
    this.regularizations = this.filterData(this.allRegularizations);
    this.totalItems = this.regularizations.length;
    this.currentPage = 1;
  }

  filterData(data: RegularizationRequest[]): RegularizationRequest[] {
    const query = this.filters.search.trim().toLowerCase();
    return data.filter((item) => {
      if (this.filters.status && item.status !== this.filters.status) {
        return false;
      }
      if (this.filters.type && item.type !== this.filters.type) {
        return false;
      }
      if (
        this.filters.startDate &&
        item.regularizationDate < this.filters.startDate
      ) {
        return false;
      }
      if (
        this.filters.endDate &&
        item.regularizationDate > this.filters.endDate
      ) {
        return false;
      }
      if (query) {
        const haystack = [
          this.getEmployeeName(item),
          item.employee?.email ?? '',
          item.reason ?? '',
          this.formatType(item.type),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }

  paginatedRegularizations(): RegularizationRequest[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.regularizations.slice(start, start + this.pageSize);
  }

  totalPages(): number {
    return Math.max(1, Math.ceil(this.totalItems / this.pageSize));
  }

  goToPage(page: number) {
    const maxPage = this.totalPages();
    this.currentPage = Math.min(Math.max(1, page), maxPage);
  }

  openModal() {
    this.editingId = null;
    this.formData = {
      regularizationDate: new Date().toISOString().split('T')[0],
      type: 'late_arrival',
      checkIn: '',
      checkOut: '',
      reason: '',
    };
    this.showModal = true;
  }

  closeModal() {
    this.showModal = false;
  }

  saveRegularization() {
    if (!this.formData.regularizationDate || !this.formData.reason.trim()) {
      this.toastService.error('Please fill all required fields');
      return;
    }

    this.saving = true;
    const request = {
      regularizationDate: this.formData.regularizationDate,
      type: this.formData.type,
      checkIn: this.formData.checkIn || undefined,
      checkOut: this.formData.checkOut || undefined,
      reason: this.formData.reason.trim(),
    };

    const operation = this.editingId
      ? this.regularizationService.updateRegularization(this.editingId, request)
      : this.regularizationService.createRegularization(request);

    operation.subscribe({
      next: () => {
        this.toastService.success(
          'Regularization request submitted successfully',
        );
        this.saving = false;
        this.closeModal();
        this.loadRegularizations();
      },
      error: () => {
        this.toastService.error('Failed to submit regularization request');
        this.saving = false;
      },
    });
  }

  approveRequest(req: RegularizationRequest) {
    this.processRequest(req, 'approved');
  }

  openRejectModal(req: RegularizationRequest) {
    this.rejectTarget = req;
    this.rejectionReason = '';
  }

  closeRejectModal() {
    this.rejectTarget = null;
    this.rejectionReason = '';
  }

  confirmReject() {
    if (!this.rejectTarget) return;
    const reason = this.rejectionReason.trim() || undefined;
    this.processRequest(this.rejectTarget, 'rejected', reason, () => {
      this.closeRejectModal();
    });
  }

  private processRequest(
    req: RegularizationRequest,
    action: 'approved' | 'rejected',
    reason?: string,
    onSuccess?: () => void,
  ) {
    this.processingId = req.id;
    this.regularizationService
      .processRegularization(req.id, action, reason)
      .subscribe({
        next: () => {
          this.processingId = null;
          this.toastService.success(`Request ${action} successfully`);
          onSuccess?.();
          this.loadRegularizations();
        },
        error: () => {
          this.processingId = null;
          this.toastService.error(`Failed to ${action} request`);
        },
      });
  }

  canWithdraw(req: RegularizationRequest): boolean {
    return (
      req.status === 'pending' &&
      this.currentUserId > 0 &&
      Number(req.employeeId) === this.currentUserId
    );
  }

  askWithdrawPrompt(id: number) {
    this.confirmWithdrawId = id;
  }

  cancelWithdrawPrompt() {
    this.confirmWithdrawId = null;
  }

  withdrawRequest(req: RegularizationRequest) {
    if (!this.canWithdraw(req) || this.processingId === req.id) return;
    this.processingId = req.id;
    this.regularizationService
      .withdrawRegularization(req.id, 'Withdrawn by employee')
      .subscribe({
        next: () => {
          this.processingId = null;
          this.confirmWithdrawId = null;
          this.toastService.success('Attendance request withdrawn successfully');
          this.loadRegularizations();
        },
        error: (err) => {
          this.processingId = null;
          this.toastService.error(
            err?.error?.message || 'Failed to withdraw request',
          );
        },
      });
  }

  getEmployeeName(req: RegularizationRequest): string {
    const fullName = [req.employee?.firstName, req.employee?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    return fullName || `Employee #${req.employeeId}`;
  }

  getEmployeeInitials(req: RegularizationRequest): string {
    const first = req.employee?.firstName?.[0] ?? '';
    const last = req.employee?.lastName?.[0] ?? '';
    const initials = (first + last).toUpperCase();
    return initials || 'EM';
  }

  formatType(type: string): string {
    const types: Record<string, string> = {
      late_arrival: 'Late Arrival',
      early_departure: 'Early Departure',
      missed_punch: 'Missed Punch',
      overtime: 'Overtime',
      other: 'Other',
    };
    return types[type] || type;
  }

  getTypeClass(type: string): string {
    const classes: Record<string, string> = {
      late_arrival:
        'inline-flex rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-700',
      early_departure:
        'inline-flex rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-xs font-semibold text-orange-700',
      missed_punch:
        'inline-flex rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-indigo-700',
      overtime:
        'inline-flex rounded-full bg-cyan-50 border border-cyan-200 px-2.5 py-0.5 text-xs font-semibold text-cyan-700',
      other:
        'inline-flex rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700',
    };
    return (
      classes[type] ||
      'inline-flex rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700'
    );
  }

  getStatusClass(status: string): string {
    const classes: Record<string, string> = {
      pending:
        'inline-flex items-center gap-1.5 rounded-full bg-amber-100/80 px-2.5 py-1 text-xs font-semibold text-amber-800',
      approved:
        'inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 px-2.5 py-1 text-xs font-semibold text-emerald-800',
      rejected:
        'inline-flex items-center gap-1.5 rounded-full bg-rose-100/80 px-2.5 py-1 text-xs font-semibold text-rose-800',
      withdrawn:
        'inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700',
    };
    return (
      classes[status] ||
      'inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700'
    );
  }

  runAiAudit(req: RegularizationRequest) {
    this.showAiAuditModal = true;
    this.aiAuditLoading = true;
    this.aiAuditResult = null;

    this.aiAssistant
      .detectAttendanceAnomalies({
        checkInTime: req.checkIn,
        checkOutTime: req.checkOut,
        isLate: req.type === 'late_arrival',
        reason: req.reason,
      })
      .subscribe({
        next: (res: AiAnomalyResponse) => {
          this.aiAuditLoading = false;
          if (res?.data) {
            this.aiAuditResult = res.data;
          }
        },
        error: () => {
          this.aiAuditLoading = false;
          this.toastService.error('Failed to run AI Audit.');
        },
      });
  }

  closeAiAuditModal() {
    this.showAiAuditModal = false;
    this.aiAuditResult = null;
  }
}
