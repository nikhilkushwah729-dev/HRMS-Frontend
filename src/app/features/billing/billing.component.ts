import { Component, OnInit, OnDestroy, signal, computed, inject } from '@angular/core';
declare var Razorpay: any;
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../core/services/toast.service';
import { LanguageService } from '../../core/services/language.service';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationService } from '../../core/services/organization.service';
import {
  SubscriptionStatusPayload,
  SubscriptionService,
} from '../../core/services/subscription.service';
import { forkJoin, of, Subscription } from 'rxjs';
import { catchError, finalize, take, timeout } from 'rxjs/operators';


type CheckoutStep =
  | 'PLAN_SELECTION'
  | 'PAYMENT_SUCCESS'
  | 'BILLING_DETAILS'
  | 'INVOICE_GENERATED_SUCCESS'
  | 'INVOICE_VIEW';

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, DecimalPipe, RouterLink],
  template: `
<!-- billing.component.html -->
<div class="upgrade-plan-root min-h-screen bg-slate-50 relative overflow-hidden">
  
  <!-- Subtle Background Watermark -->
  <div class="absolute inset-0 pointer-events-none opacity-[0.03] flex items-center justify-center overflow-hidden select-none">
    <img src="/hrnexus-logo-dark.svg" alt="" aria-hidden="true" class="w-[120%] max-w-6xl -rotate-12 scale-150 object-contain" />
  </div>

  <!-- Session Expired State -->
  <div *ngIf="isSessionExpired"
    class="fixed inset-0 z-[9999] flex items-center justify-center bg-gradient-to-br from-white via-gray-50/95 to-white backdrop-blur-xl">
    <div
      class="mx-4 w-full max-w-md rounded-2xl border border-red-100 bg-white/95 px-4 py-4 text-center shadow-2xl backdrop-blur-md animate__animated animate__zoomIn">
      <div class="relative mb-8 mx-auto w-24 h-24">
        <div class="absolute inset-0 animate-ping rounded-full bg-red-100/50"></div>
        <div class="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-orange-500 shadow-xl shadow-red-500/20">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" class="text-white w-10 h-10">
            <path fill="currentColor" d="M464 256A208 208 0 1 1 48 256a208 208 0 1 1 416 0zM0 256a256 256 0 1 0 512 0A256 256 0 1 0 0 256zM232 120V256c0 8 4 15.5 10.7 20l96 64c11 7.4 25.9 4.4 33.3-6.7s4.4-25.9-6.7-33.3L280 243.2V120c0-13.3-10.7-24-24-24s-24 10.7-24 24z"/>
          </svg>
        </div>
      </div>
      <h3 class="mb-3 text-2xl font-bold text-gray-900 leading-tight">Access Link Expired</h3>
      <p class="mb-8 text-sm text-gray-600 leading-relaxed px-4">
        This upgrade link has already been used or has expired for security reasons. Please initiate a new upgrade from your dashboard.
      </p>
      <button (click)="redirectToDashboard()" class="w-full rounded-xl bg-gray-900 py-3 text-white font-semibold">Go to Dashboard</button>
    </div>
  </div>

  <!-- ===================== TRIAL EXPIRED PAYWALL ===================== -->
  <div *ngIf="isTrialExpiredPaywall"
    class="fixed inset-0 z-[9998] flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4 overflow-y-auto">

    <!-- Ambient glow -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div class="absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-rose-600/10 blur-3xl"></div>
      <div class="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-indigo-600/10 blur-3xl"></div>
    </div>

    <div class="relative w-full max-w-lg text-center">
      <!-- Lock Icon -->
      <div class="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-rose-500/10 ring-1 ring-rose-500/20">
        <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-rose-400">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
      </div>

      <!-- Badge -->
      <div class="mb-4 inline-flex items-center gap-2 rounded-full border border-rose-500/20 bg-rose-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-rose-400">
        <span class="h-1.5 w-1.5 rounded-full bg-rose-400"></span>
        Free Trial Expired
      </div>

      <h1 class="mb-3 text-3xl font-black tracking-tight text-white sm:text-4xl">
        Your trial has ended
      </h1>
      <p class="mb-8 text-base leading-relaxed text-slate-400">
        Your <span class="font-semibold text-white">0 days remaining</span> free trial has expired.
        Upgrade to a paid plan to continue using HRNexus and keep your data safe.
      </p>

      <!-- Feature highlights -->
      <div class="mb-8 grid grid-cols-3 gap-3 text-left">
        <div class="rounded-xl border border-white/5 bg-white/5 p-4">
          <div class="mb-2 text-emerald-400">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </div>
          <p class="text-xs font-semibold text-white">Employees</p>
          <p class="text-[11px] text-slate-500">Manage your team</p>
        </div>
        <div class="rounded-xl border border-white/5 bg-white/5 p-4">
          <div class="mb-2 text-blue-400">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          </div>
          <p class="text-xs font-semibold text-white">Payroll</p>
          <p class="text-[11px] text-slate-500">Automate salaries</p>
        </div>
        <div class="rounded-xl border border-white/5 bg-white/5 p-4">
          <div class="mb-2 text-amber-400">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </div>
          <p class="text-xs font-semibold text-white">Attendance</p>
          <p class="text-[11px] text-slate-500">Track & reports</p>
        </div>
      </div>

      <!-- CTA -->
      <button
        (click)="isTrialExpiredPaywall = false"
        class="group relative inline-flex w-full items-center justify-center overflow-hidden rounded-2xl bg-emerald-500 px-8 py-4 text-base font-bold text-white shadow-xl shadow-emerald-500/20 transition-all hover:bg-emerald-400 hover:scale-[1.02] active:scale-[0.98]"
      >
        <span>Choose a Plan &amp; Upgrade Now</span>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="ml-2 transition-transform group-hover:translate-x-1"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
      </button>
      <p class="mt-4 text-xs text-slate-600">
        All your data is safe. Upgrading will restore full access instantly.
      </p>
    </div>
  </div>
  <!-- ================================================================= -->

  <!-- Main Wrapper -->
  <div class="flex h-screen flex-col overflow-hidden" [ngClass]="{ 'overflow-hidden': isRedirecting }">

    <!-- Professional Header -->
    <header class="sticky top-0 z-50 flex-shrink-0 border-b border-gray-200/60 bg-white/95 shadow-sm shadow-gray-100/50 backdrop-blur-xl">
      <div class="mx-auto px-4">
        <div class="flex min-h-[64px] flex-wrap items-center justify-between gap-3 py-3 sm:min-h-[72px]">
          <div class="flex min-w-0 items-center gap-3">
            <a routerLink="/dashboard" class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m15 18-6-6 6-6"/></svg>
              <span>Dashboard</span>
            </a>
            <div class="relative shrink-0 hidden sm:block">
              <div class="flex h-11 w-auto max-w-[200px] items-center justify-center overflow-hidden">
                <img src="/hrnexus-logo-dark.svg" alt="HRNexus" class="h-full w-auto object-contain" loading="eager" />
              </div>
            </div>
            <nav class="hidden items-center gap-1 md:flex ml-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
              <a routerLink="/billing" class="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap">Billing & Plans</a>
              <a routerLink="/add-ons" class="rounded-md px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-white hover:text-slate-900 whitespace-nowrap">Add-ons</a>
              <a routerLink="/settings" class="rounded-md px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-white hover:text-slate-900 whitespace-nowrap">Settings</a>
            </nav>
          </div>

          <div class="flex items-center gap-3 sm:gap-4">
            <div class="hidden lg:flex items-center gap-2">
              <div [class]="getPlanStatusBadgeWithIcon().bgColor + ' rounded-lg border border-gray-200/50 px-3 py-1.5'">
                <div class="flex items-center gap-1.5">
                  <span [class]="getPlanStatusBadgeWithIcon().color + ' text-sm font-bold'">
                    {{ getPlanStatusBadgeWithIcon().text }}
                  </span>
                </div>
              </div>
            </div>

            <div class="hidden lg:flex flex-col items-end">
              <span class="max-w-[140px] truncate text-sm font-bold text-gray-900">{{ userInfo.name }}</span>
              <span class="max-w-[140px] truncate text-xs text-gray-500">{{ userInfo.email }}</span>
            </div>

            <div class="group relative">
              <button (click)="showUserDropdown = !showUserDropdown"
                class="flex items-center gap-1.5 sm:gap-2 rounded-lg border border-gray-200 bg-gradient-to-b from-white to-gray-50 p-1 sm:p-1.5 transition-all duration-200 hover:border-emerald-200 hover:shadow-sm">
                <div class="relative">
                  <div class="flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-white bg-gradient-to-br from-emerald-500 to-teal-500 font-bold text-white shadow-md">
                    {{ getUserInitials() }}
                  </div>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" class="text-gray-400 w-3 h-3" [ngClass]="{ 'rotate-180': showUserDropdown }">
                  <path fill="currentColor" d="M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z" />
                </svg>
              </button>

              <div *ngIf="showUserDropdown" class="absolute right-0 top-full z-50 mt-1.5 w-60 rounded-xl border border-gray-200/50 bg-white/95 py-2 shadow-lg backdrop-blur-xl">
                <div class="border-b border-gray-100 px-4 py-3">
                  <p class="truncate text-sm font-bold text-gray-900">{{ userInfo.name }}</p>
                  <div class="mt-2 flex items-center gap-2">
                    <span [class]="getPlanStatusBadge().color" class="rounded-full px-2 py-1 text-xs font-semibold">
                      {{ getPlanStatusBadge().text }}
                    </span>
                    <span class="text-xs font-medium text-gray-500">{{ getRemainingDaysDisplay() }}</span>
                  </div>
                </div>
                <div class="py-1">
                  <button (click)="forceReload(); showUserDropdown = false" class="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Refresh Data</button>
                  <button (click)="redirectToDashboard(); showUserDropdown = false" class="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Go to Dashboard</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>

    <div *ngIf="isAuthenticating && !isSessionExpired"
      class="flex-shrink-0 border-b border-emerald-100/80 bg-gradient-to-r from-emerald-50 via-white to-cyan-50 px-4 py-3">
      <div class="mx-auto flex max-w-6xl flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex items-center gap-3 text-sm font-medium text-emerald-800">
          <div class="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-sm shadow-emerald-200/60">
            <div class="absolute inset-0 rounded-2xl border border-emerald-200/80"></div>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512" class="relative h-4 w-4" fill="currentColor">
              <path d="M112 96a48 48 0 1 0 0 96 48 48 0 1 0 0-96zm0 224a80 80 0 1 1 0-160 80 80 0 1 1 0 160zm160-64c0-17.7 14.3-32 32-32l224 0c17.7 0 32 14.3 32 32s-14.3 32-32 32l-224 0c-17.7 0-32-14.3-32-32zm32-128l224 0c17.7 0 32 14.3 32 32s-14.3 32-32 32l-224 0c-17.7 0-32-14.3-32-32s14.3-32 32-32zM272 384c0-17.7 14.3-32 32-32l160 0c17.7 0 32 14.3 32 32s-14.3 32-32 32l-160 0c-17.7 0-32-14.3-32-32zM0 128C0 57.3 57.3 0 128 0l384 0c70.7 0 128 57.3 128 128l0 256c0 70.7-57.3 128-128 128L128 512C57.3 512 0 454.7 0 384L0 128zm128-64c-35.3 0-64 28.7-64 64l0 256c0 35.3 28.7 64 64 64l384 0c35.3 0 64-28.7 64-64l0-256c0-35.3-28.7-64-64-64L128 64z"/>
            </svg>
          </div>
          <div>
            <p class="font-bold">Preparing your billing workspace</p>
            <p class="text-xs font-medium text-emerald-700/80">Fetching subscription, pricing and gateway status in one go.</p>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-[11px] font-semibold text-slate-600">
          <div *ngFor="let step of getLoadingSteps(); let idx = index"
            class="rounded-2xl border px-3 py-2"
            [ngClass]="idx === 0 ? 'border-emerald-200 bg-white text-emerald-700 shadow-sm' : 'border-white/70 bg-white/70'">
            {{ step }}
          </div>
        </div>
      </div>
    </div>

    <!-- Plan Expired Banner -->
    <div *ngIf="planContext.isPlanExpired && currentStep === 'PLAN_SELECTION'"
      class="relative flex-shrink-0 overflow-hidden border-b border-amber-100/50 bg-gradient-to-r from-amber-50 via-orange-50/50 to-red-50/30 px-4 py-3 sm:py-4">
      <div class="mx-auto flex flex-col items-center justify-between gap-3 lg:flex-row">
        <div class="flex items-center gap-3">
          <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 shadow-lg text-white">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" class="w-5 h-5">
              <path fill="currentColor" d="M256 32c14.2 0 27.3 7.5 34.5 19.8l216 368c7.3 12.4 7.3 27.7 .2 40.1S486.3 480 472 480H40c-14.3 0-27.6-7.7-34.7-20.1s-7-27.8 .2-40.1l216-368C228.7 39.5 241.8 32 256 32zm0 128c-13.3 0-24 10.7-24 24V296c0 13.3 10.7 24 24 24s24-10.7 24-24V184c0-13.3-10.7-24-24-24zm32 224a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z" />
            </svg>
          </div>
          <div>
            <h3 class="text-sm font-bold text-gray-900">Your plan has expired <span class="text-amber-700">{{ planContext.daysSinceExpiry }} days ago</span></h3>
            <p class="text-xs text-gray-600">Upgrade now to restore full access to all HRMS features.</p>
          </div>
        </div>
        <button (click)="triggerExpiredPlanRedirect()" class="rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-md hover:from-amber-600 hover:to-orange-600">Upgrade Now →</button>
      </div>
    </div>

    <!-- REDIRECT LOADER OVERLAY -->
    <div *ngIf="isRedirecting" class="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/80 backdrop-blur-md px-4">
      <div class="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl border border-slate-100">
        <div class="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <div class="absolute inset-0 rounded-full border-4 border-emerald-100 border-t-emerald-600 animate-spin"></div>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="relative h-9 w-9" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        </div>
        <h2 class="text-2xl font-bold text-gray-900 tracking-tight">{{ loaderTitle }}</h2>
        <p class="mt-2 text-sm text-gray-600 leading-relaxed">{{ loaderSubtitle }}</p>

        <div class="mt-6">
          <div class="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
            <span>Progress</span>
            <span class="font-bold text-emerald-600">{{ progress }}%</span>
          </div>
          <div class="h-3 w-full overflow-hidden rounded-full bg-slate-100 p-0.5 ring-1 ring-slate-200">
            <div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300 shadow-sm" [style.width.%]="progress"></div>
          </div>
        </div>

        <div class="mt-6 flex items-center justify-center gap-2 text-xs font-medium text-slate-400">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <span>256-bit Encrypted via Razorpay</span>
        </div>

        <button
          type="button"
          (click)="cancelCheckoutAttempt()"
          class="mt-5 inline-flex items-center justify-center rounded-xl border border-slate-200 px-5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          Cancel
        </button>
      </div>
    </div>

    <!-- Main Content Area -->
    <main class="flex-1 overflow-y-auto" [ngClass]="{ 'bg-gray-50': isMinimalLayoutStep() }">
      <div class="mx-auto px-4 py-6">

        <!-- PLAN SELECTION STEP -->
        <div *ngIf="currentStep === 'PLAN_SELECTION' && isAuthenticating && !isRedirecting" class="space-y-4">
          <section class="billing-skeleton-card overflow-hidden rounded-[28px] border border-white/70 p-5 sm:p-6">
            <div class="grid gap-3 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
              <div class="space-y-3">
                <div class="skeleton h-3 w-28 rounded-full"></div>
                <div class="skeleton h-8 w-full max-w-lg rounded-2xl"></div>
                <div class="skeleton h-4 w-full max-w-2xl rounded-full"></div>
              </div>
              <div class="grid gap-3 sm:grid-cols-3">
                <div class="billing-skeleton-tile !p-3">
                  <div class="skeleton h-3 w-16 rounded-full"></div>
                  <div class="skeleton mt-3 h-6 w-20 rounded-2xl"></div>
                </div>
                <div class="billing-skeleton-tile !p-3">
                  <div class="skeleton h-3 w-20 rounded-full"></div>
                  <div class="skeleton mt-3 h-6 w-16 rounded-2xl"></div>
                </div>
                <div class="billing-skeleton-tile !p-3">
                  <div class="skeleton h-3 w-20 rounded-full"></div>
                  <div class="skeleton mt-3 h-6 w-24 rounded-2xl"></div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div id="plan-selection-area" *ngIf="currentStep === 'PLAN_SELECTION' && !isRedirecting" class="space-y-6">
          <section class="relative overflow-hidden rounded-[28px] border border-emerald-100/80 bg-[linear-gradient(135deg,rgba(255,255,255,0.96),rgba(236,253,245,0.92),rgba(239,248,255,0.94))] p-6 shadow-[0_30px_80px_-50px_rgba(16,185,129,0.45)] sm:p-8">
            <div class="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-emerald-200/40 blur-3xl"></div>
            <div class="absolute bottom-0 right-16 h-24 w-24 rounded-full bg-cyan-200/30 blur-2xl"></div>
            <div class="relative grid gap-6 lg:grid-cols-[1.25fr_0.95fr]">
              <div class="space-y-5">
                <span class="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-emerald-700">
                  Premium Billing Control
                </span>
                <div>
                  <h1 class="font-['Sora'] text-3xl font-extrabold tracking-[-0.05em] text-slate-950 sm:text-4xl">
                    Scale your HRMS plan with a cleaner, faster billing flow.
                  </h1>
                  <p class="mt-3 max-w-2xl text-sm leading-7 text-slate-600 sm:text-base">
                    Tune seats, extend duration, and activate add-ons from one focused workspace. Pricing, tax, and renewal timing stay visible while you build the right package.
                  </p>
                </div>
                <div class="grid gap-3 sm:grid-cols-3">
                  <article class="rounded-[24px] border border-white/80 bg-white/88 p-4 shadow-sm shadow-slate-200/60">
                    <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">Workspace Mode</p>
                    <p class="mt-3 text-2xl font-black tracking-[-0.04em] text-slate-950">{{ planContext.mode }}</p>
                    <p class="mt-2 text-xs text-slate-500">{{ planContext.isPlanExpired ? 'Plan needs renewal' : 'Plan currently active' }}</p>
                  </article>
                  <article class="rounded-[24px] border border-white/80 bg-white/88 p-4 shadow-sm shadow-slate-200/60">
                    <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">Access Window</p>
                    <p class="mt-3 text-2xl font-black tracking-[-0.04em] text-slate-950">{{ getRemainingDaysDisplay() }}</p>
                    <p class="mt-2 text-xs text-slate-500">Ends {{ getFormattedEndDate() }}</p>
                  </article>
                  <article class="rounded-[24px] border border-white/80 bg-white/88 p-4 shadow-sm shadow-slate-200/60">
                    <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">Currency</p>
                    <p class="mt-3 text-2xl font-black tracking-[-0.04em] text-slate-950">{{ isINR ? 'INR' : 'USD' }}</p>
                    <p class="mt-2 text-xs text-slate-500">{{ getCurrencySymbol() }} billing with live tax calculation</p>
                  </article>
                </div>
              </div>

              <aside class="rounded-[28px] border border-slate-200/70 bg-slate-950 p-5 text-white shadow-[0_24px_60px_-36px_rgba(15,23,42,0.9)]">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <p class="text-[11px] font-bold uppercase tracking-[0.24em] text-emerald-300/80">Plan Snapshot</p>
                    <h2 class="mt-2 text-2xl font-extrabold tracking-[-0.04em]">Everything finance needs, already aligned.</h2>
                  </div>
                  <div class="rounded-2xl border border-white/10 bg-white/10 px-3 py-2 text-right">
                    <p class="text-[10px] uppercase tracking-[0.2em] text-slate-300">Current Seats</p>
                    <p class="text-xl font-black">{{ targetUsers }}</p>
                  </div>
                </div>
                <div class="mt-5 grid gap-3 sm:grid-cols-2">
                  <div *ngFor="let feature of planFeatures" class="rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-slate-100">
                    {{ feature }}
                  </div>
                </div>
              </aside>
            </div>
          </section>

          <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div class="space-y-6 lg:col-span-8">
              <section class="rounded-[28px] border border-white/80 bg-white/92 p-6 shadow-[0_24px_60px_-42px_rgba(15,23,42,0.35)] backdrop-blur-xl">
                <div class="flex flex-col gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-600">Customize Subscription</p>
                    <h2 class="mt-2 text-3xl font-extrabold tracking-[-0.05em] text-gray-900">Configure Your Plan</h2>
                    <p class="mt-2 max-w-2xl text-sm text-gray-500">{{ getPlanStatusMessage() }}</p>
                  </div>
                  <div class="rounded-[24px] border border-emerald-100 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900">
                    <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-600">Projected End Date</p>
                    <p class="mt-2 text-lg font-black">{{ planEndDate || getFormattedEndDate() }}</p>
                  </div>
                </div>

                <!-- Active Plan Co-Term vs Plan Extension Switcher -->
                <div *ngIf="hasActivePlan" class="mt-5 rounded-2xl border border-emerald-200/90 bg-emerald-50/70 p-4">
                  <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-600 text-white">
                          Active Plan
                        </span>
                        <span class="text-xs font-semibold text-emerald-950">Ends {{ getFormattedEndDate() }} ({{ getRemainingDaysDisplay() }})</span>
                      </div>
                      <p class="text-xs text-slate-600 mt-1">
                        Your plan is already active. Adding add-ons is co-termed to your current expiry date with {{ getCurrencySymbol() }}0 base plan fee.
                      </p>
                    </div>
                    <div class="flex items-center gap-1.5 p-1 rounded-xl bg-white/90 border border-emerald-200 shrink-0">
                      <button type="button" (click)="setPurchaseMode('addon_only')"
                        [class]="purchaseMode === 'addon_only' ? 'bg-emerald-600 text-white font-bold shadow-sm' : 'text-slate-600 hover:text-slate-900 font-medium'"
                        class="rounded-lg px-3 py-1.5 text-xs transition-all">
                        Add-on Only (Co-term)
                      </button>
                      <button type="button" (click)="setPurchaseMode('renew_plan')"
                        [class]="purchaseMode === 'renew_plan' ? 'bg-emerald-600 text-white font-bold shadow-sm' : 'text-slate-600 hover:text-slate-900 font-medium'"
                        class="rounded-lg px-3 py-1.5 text-xs transition-all">
                        Extend Plan (+Renew)
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Plan Duration: Standard Extension Options -->
                <div class="mt-8" *ngIf="purchaseMode === 'renew_plan' || !hasActivePlan">
                  <div class="flex items-center justify-between">
                    <h3 class="text-sm font-semibold text-gray-700 uppercase tracking-wider">Plan Duration</h3>
                    <span *ngIf="hasActivePlan" class="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-medium border border-amber-200">
                      Extends end date beyond {{ getFormattedEndDate() }}
                    </span>
                  </div>
                  <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button *ngFor="let option of getDurationOptions()" (click)="selectDurationOption(option.months)"
                      [class]="durationInputValue === option.months ? 'border-emerald-500 bg-emerald-50/80 text-emerald-700 shadow-[0_18px_32px_-24px_rgba(16,185,129,0.6)]' : 'border-gray-200/80 bg-white text-gray-600'"
                      class="rounded-[24px] border p-4 text-center transition-all hover:-translate-y-0.5 hover:border-emerald-200">
                      <p class="text-lg font-bold">{{ option.label }}</p>
                      <p class="text-xs opacity-70">{{ option.months }} Months</p>
                    </button>
                  </div>
                </div>

                <!-- Plan Duration: Co-termed with Active Subscription (No Time Increase) -->
                <div class="mt-8" *ngIf="purchaseMode === 'addon_only' && hasActivePlan">
                  <div class="flex items-center justify-between">
                    <h3 class="text-sm font-semibold text-gray-700 uppercase tracking-wider">Plan Duration</h3>
                    <span class="text-xs text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-md font-bold">
                      Co-termed (Locked)
                    </span>
                  </div>
                  <div class="mt-3 rounded-[24px] border border-emerald-200 bg-gradient-to-r from-emerald-50/80 to-teal-50/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p class="text-base font-extrabold text-emerald-950">Locked to Active Subscription Period</p>
                      <p class="text-xs text-slate-600 mt-1">
                        Add-ons will run until <strong>{{ getFormattedEndDate() }}</strong> ({{ getRemainingDaysDisplay() }}).
                      </p>
                      <p class="text-[11px] text-emerald-700 font-semibold mt-1">
                        ✓ Base plan fee is {{ getCurrencySymbol() }}0 (Already active) &nbsp;&bull;&nbsp; ✓ Expiry date will NOT increase
                      </p>
                    </div>
                    <button type="button" (click)="setPurchaseMode('renew_plan')" class="text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-white border border-emerald-300 rounded-xl px-3.5 py-2 shadow-sm transition-all hover:bg-emerald-50 shrink-0">
                      Want to extend plan instead? &rarr;
                    </button>
                  </div>
                </div>

                <div class="mt-8">
                  <div class="flex items-center justify-between">
                    <h3 class="text-sm font-semibold text-gray-700 uppercase tracking-wider">User Capacity</h3>
                    <div class="flex items-center gap-2 rounded-2xl bg-gray-50 px-3 py-2 border border-gray-200">
                      <span class="text-xl font-bold text-gray-900">{{ targetUsers }}</span>
                      <span class="text-xs text-gray-500">Users</span>
                    </div>
                  </div>
                  <div class="mt-6 rounded-[24px] border border-slate-100 bg-slate-50/70 px-4 py-5">
                    <input type="range" [min]="getMinUsersForDuration()" max="10000" [value]="targetUsers"
                      (input)="targetUsers = +$any($event.target).value; updateTargetUsers()"
                      [style.background]="getSliderGradient()"
                      class="h-2 w-full cursor-pointer appearance-none rounded-full bg-gray-200 focus:outline-none" />
                    <div class="mt-2 flex justify-between text-[10px] font-bold text-gray-400 uppercase tracking-tighter">
                      <span>Min: {{ getMinUsersForDuration() }} Users</span>
                      <span>Max: 10,000 Users</span>
                    </div>
                    <div class="mt-4 grid gap-3 sm:grid-cols-3">
                      <div class="rounded-2xl border border-white bg-white px-3 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Existing Seats</p>
                        <p class="mt-2 text-lg font-black text-slate-900">{{ planContext.existingUsers || targetUsers }}</p>
                      </div>
                      <div class="rounded-2xl border border-white bg-white px-3 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Added Seats</p>
                        <p class="mt-2 text-lg font-black text-slate-900">{{ planContext.additionalUsers }}</p>
                      </div>
                      <div class="rounded-2xl border border-white bg-white px-3 py-3">
                        <p class="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Billing Cycle</p>
                        <p class="mt-2 text-lg font-black text-slate-900">{{ durationLabel }}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section class="rounded-[28px] border border-white/80 bg-white/92 p-6 shadow-[0_24px_60px_-42px_rgba(15,23,42,0.35)] backdrop-blur-xl">
                <div class="flex items-center justify-between mb-4">
                  <h2 class="text-2xl font-bold text-gray-900">Premium Add-ons</h2>
                  <span class="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-600">{{ getSelectedAddonsCount() }} Selected</span>
                </div>
                <div *ngIf="addOns.length === 0" class="rounded-[24px] border border-dashed border-slate-200 bg-slate-50/80 px-5 py-10 text-center">
                  <p class="text-sm font-semibold text-slate-700">Add-on catalog is loading from billing configuration.</p>
                  <p class="mt-2 text-sm text-slate-500">As soon as the backend shares available modules, they will appear here with pricing.</p>
                </div>
                <div *ngIf="addOns.length > 0" class="divide-y divide-gray-100">
                  <div *ngFor="let addon of addOns" class="flex items-center justify-between gap-4 py-4 group">
                    <div class="flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <h4 class="text-lg font-bold text-gray-900 group-hover:text-emerald-600 transition-colors">{{ addon.label }}</h4>
                        <span *ngIf="addon.isInstalled" class="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">Active</span>
                        <span *ngIf="addon.isLocked" class="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-600 ring-1 ring-slate-200">Locked</span>
                        <span *ngIf="addon.isNewlyAdded" class="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-blue-700 ring-1 ring-blue-200">Selected</span>
                      </div>
                      <p class="text-sm text-gray-500">{{ addon.description }}</p>
                      <p *ngIf="!addon.isInstalled" class="text-xs text-emerald-600 font-semibold mt-1">
                        {{ getCurrencySymbol() }}{{ addon.price }}/yr
                        <span *ngIf="hasActivePlan && purchaseMode === 'addon_only'" class="text-slate-500 font-normal">
                          &bull; Synchronized until {{ getFormattedEndDate() }}
                        </span>
                      </p>
                    </div>
                    <button (click)="toggleAddOn(addon)" [disabled]="addon.isLocked"
                      [title]="addon.isLocked ? 'This add-on is already active and cannot be removed from this purchase.' : (addon.selected ? 'Remove add-on' : 'Add add-on')"
                      [class]="addon.selected ? (addon.isLocked ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200 cursor-not-allowed' : 'bg-emerald-500 text-white') : 'bg-gray-100 text-gray-400'"
                      class="h-10 w-10 shrink-0 rounded-full flex items-center justify-center transition-all hover:scale-110 shadow-sm disabled:hover:scale-100">
                      <svg *ngIf="!addon.selected" xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M12 4v16m8-8H4" /></svg>
                      <svg *ngIf="addon.selected" xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" /></svg>
                    </button>
                  </div>
                </div>
              </section>
            </div>

            <div class="lg:col-span-4">
              <div class="sticky top-24 space-y-6">
                <section class="rounded-[28px] border border-slate-200/80 bg-slate-950 p-6 text-white shadow-[0_32px_80px_-44px_rgba(15,23,42,0.9)] ring-1 ring-emerald-500/10">
                  <div class="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                    <div>
                      <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-300/80">Order Summary</p>
                      <h3 class="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-white">Checkout Preview</h3>
                    </div>
                    <div class="rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-right">
                      <p class="text-[10px] uppercase tracking-[0.18em] text-slate-400">Status</p>
                      <p class="text-sm font-bold text-emerald-300">Ready</p>
                    </div>
                  </div>
                  <div class="mt-4 space-y-4">
                    <div class="flex justify-between text-sm">
                      <span class="text-slate-300">Base Plan ({{ targetUsers }} seats)</span>
                      <span class="font-bold text-white">
                        <ng-container *ngIf="purchaseMode === 'addon_only' && hasActivePlan">
                          <span class="text-emerald-400 font-bold">Included (₹0.00)</span>
                        </ng-container>
                        <ng-container *ngIf="purchaseMode !== 'addon_only' || !hasActivePlan">
                          {{ getCurrencySymbol() }}{{ planAmount | number:'1.2-2' }}
                        </ng-container>
                      </span>
                    </div>
                    <div class="flex justify-between text-sm">
                      <span class="text-slate-300">Target Expiry Date</span>
                      <span class="font-bold text-white">{{ planEndDate || getFormattedEndDate() }}</span>
                    </div>
                    <div class="flex justify-between text-sm">
                      <span class="text-slate-300">Duration</span>
                      <span class="font-bold text-white">{{ durationLabel }}</span>
                    </div>
                    <div *ngIf="getSelectedAddonsCount() > 0" class="pt-2 border-t border-dashed border-white/10">
                      <p class="text-[10px] font-bold text-slate-400 uppercase mb-2">Add-ons</p>
                      <div *ngFor="let addon of addOns">
                        <div *ngIf="addon.selected" class="flex justify-between text-sm mb-1">
                          <span class="text-slate-300 italic text-xs">
                            {{ addon.label }}
                            <span *ngIf="addon.isInstalled" class="text-emerald-400 not-italic ml-1">(Active)</span>
                          </span>
                          <span class="font-medium text-white text-xs">
                            <ng-container *ngIf="addon.isInstalled && purchaseMode === 'addon_only'">
                              <span class="text-emerald-400">Included</span>
                            </ng-container>
                            <ng-container *ngIf="!addon.isInstalled || purchaseMode !== 'addon_only'">
                              {{ getCurrencySymbol() }}{{ addon.calculatedAmount | number:'1.2-2' }}
                            </ng-container>
                          </span>
                        </div>
                      </div>
                    </div>
                    <div class="pt-4 border-t border-white/10 space-y-2">
                      <div class="flex justify-between text-sm">
                        <span class="text-slate-300">Subtotal</span>
                        <span class="font-bold text-white">{{ getCurrencySymbol() }}{{ subTotal | number:'1.2-2' }}</span>
                      </div>
                      <div class="flex justify-between text-sm">
                        <span class="text-slate-300">Tax ({{ isINR ? '18%' : '0%' }})</span>
                        <span class="font-bold text-white">{{ getCurrencySymbol() }}{{ tax | number:'1.2-2' }}</span>
                      </div>
                    </div>
                    <div class="mt-6 rounded-[24px] bg-[linear-gradient(135deg,#10b981,#0f766e)] p-4 text-white shadow-lg shadow-emerald-950/30">
                      <div class="flex items-center justify-between">
                        <span class="text-sm font-medium opacity-90">Grand Total</span>
                        <span class="text-2xl font-bold">{{ getCurrencySymbol() }}{{ grandTotal | number:'1.2-2' }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- Test Mode Credentials Guide for Razorpay -->
                  <div class="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-left text-xs text-amber-200">
                    <div class="flex items-center gap-1.5 font-bold text-amber-300 mb-1">
                      <span class="inline-flex h-2 w-2 rounded-full bg-amber-400 animate-pulse"></span>
                      <span>Razorpay Test Mode Helper</span>
                    </div>
                    <div class="space-y-1 text-[11px] text-slate-300">
                      <div>
                        <span class="font-semibold text-white">📱 UPI:</span> Select UPI &gt; Enter ID: <code class="rounded bg-black/40 px-1 py-0.5 text-amber-300 font-mono font-bold">success&#64;razorpay</code> or select QR and click "Simulate Success".
                      </div>
                      <div>
                        <span class="font-semibold text-white">💳 Card:</span> Use test card <code class="rounded bg-black/40 px-1 py-0.5 text-amber-300 font-mono font-bold">4111 1111 1111 1111</code>, Exp: <code class="rounded bg-black/40 px-1 py-0.5 text-amber-300 font-mono">12/30</code>, CVV: <code class="rounded bg-black/40 px-1 py-0.5 text-amber-300 font-mono">123</code> (Real bank cards cause "invalid token" in test mode).
                      </div>
                    </div>
                  </div>

                  <button (click)="reviewPay()" [disabled]="grandTotal <= 0 || isSubmitting"
                    class="mt-4 w-full rounded-[24px] bg-white py-4 text-lg font-bold text-slate-950 transition-all hover:bg-slate-100 hover:shadow-xl active:scale-[0.98] disabled:opacity-30">
                    {{ getPlanActionButtonText() }}
                  </button>
                  <div class="mt-4 flex items-center justify-center gap-2 text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                    Secure End-to-End Payment
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>

        <!-- PAYMENT SUCCESS STEP -->
        <div *ngIf="currentStep === 'PAYMENT_SUCCESS'" class="flex min-h-[70vh] flex-col items-center justify-center text-center">
          <div class="relative mb-8">
            <div class="absolute inset-0 animate-ping rounded-full bg-emerald-100 opacity-75"></div>
            <div class="relative h-24 w-24 rounded-full bg-emerald-500 flex items-center justify-center text-white shadow-xl">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" /></svg>
            </div>
          </div>
          <h2 class="text-4xl font-bold text-gray-900">Payment Confirmed!</h2>
          <p class="mt-3 text-lg text-gray-600 max-w-md">Your premium subscription has been successfully activated. Let's get your billing details for the invoice.</p>
          <div class="mt-10 flex flex-col sm:flex-row gap-4 w-full max-w-sm">
            <button (click)="continueToBilling()" class="flex-1 rounded-xl bg-emerald-600 py-4 text-white font-bold shadow-lg hover:bg-emerald-700">Continue to Billing</button>
            <button (click)="downloadReceipt()" class="flex-1 rounded-xl border border-gray-200 bg-white py-4 text-gray-700 font-bold hover:bg-gray-50">Save Receipt</button>
          </div>
        </div>

        <!-- BILLING DETAILS STEP -->
        <div *ngIf="currentStep === 'BILLING_DETAILS'" class="mx-auto max-w-3xl">
          <section class="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
            <h2 class="text-2xl font-bold text-gray-900">Billing Information</h2>
            <p class="text-sm text-gray-500 mt-1">Please provide accurate details for GST compliant invoice generation.</p>
            
            <form (ngSubmit)="saveAndGenerateInvoice()" class="mt-8 space-y-6">
              <div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div class="space-y-2">
                  <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">Company Name</label>
                  <input type="text" [(ngModel)]="billingDetails.companyName" name="companyName" class="w-full rounded-xl border-gray-200 bg-gray-50 p-4 focus:border-emerald-500 focus:ring-0" placeholder="e.g. Acme Corp" required />
                </div>
                <div class="space-y-2">
                  <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">Contact Person</label>
                  <input type="text" [(ngModel)]="billingDetails.contactPerson" name="contactPerson" class="w-full rounded-xl border-gray-200 bg-gray-50 p-4 focus:border-emerald-500 focus:ring-0" placeholder="e.g. John Doe" />
                </div>
              </div>

              <div class="flex items-center gap-3 p-4 rounded-xl bg-emerald-50/50 border border-emerald-100">
                <input type="checkbox" [(ngModel)]="billingDetails.hasGst" name="hasGst" id="hasGst" class="h-5 w-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500" />
                <label for="hasGst" class="text-sm font-bold text-gray-700 cursor-pointer">Include GST details on invoice</label>
              </div>

              <div *ngIf="billingDetails.hasGst" class="space-y-2">
                <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">GST Number</label>
                <input type="text" [(ngModel)]="billingDetails.gstNumber" name="gstNumber" (blur)="validateGST(billingDetails.gstNumber)" class="w-full rounded-xl border-gray-200 bg-gray-50 p-4 font-mono focus:border-emerald-500 focus:ring-0" placeholder="e.g. 23AAAAA0000A1Z5" />
              </div>

              <div class="space-y-2">
                <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">Billing Address</label>
                <textarea [(ngModel)]="billingDetails.address" name="address" rows="3" class="w-full rounded-xl border-gray-200 bg-gray-50 p-4 focus:border-emerald-500 focus:ring-0" placeholder="Full billing address..."></textarea>
              </div>

              <div class="grid grid-cols-1 gap-6 sm:grid-cols-3">
                <div class="space-y-2">
                  <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">City</label>
                  <input type="text" [(ngModel)]="billingDetails.city" name="city" class="w-full rounded-xl border-gray-200 bg-gray-50 p-4 focus:border-emerald-500 focus:ring-0" />
                </div>
                <div class="space-y-2">
                  <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">State</label>
                  <input type="text" [(ngModel)]="billingDetails.state" name="state" class="w-full rounded-xl border-gray-200 bg-gray-50 p-4 focus:border-emerald-500 focus:ring-0" />
                </div>
                <div class="space-y-2">
                  <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">ZIP Code</label>
                  <input type="text" [(ngModel)]="billingDetails.zipCode" name="zipCode" class="w-full rounded-xl border-gray-200 bg-gray-50 p-4 focus:border-emerald-500 focus:ring-0" />
                </div>
              </div>

              <button type="submit" [disabled]="isSubmitting" class="w-full rounded-xl bg-gray-900 py-4 text-white font-bold shadow-lg hover:bg-black disabled:opacity-50 transition-all">
                {{ isSubmitting ? 'Generating Invoice...' : 'Finalize & Generate Invoice' }}
              </button>
            </form>
          </section>
        </div>

        <!-- INVOICE VIEW STEP -->
        <div *ngIf="currentStep === 'INVOICE_VIEW'" class="mx-auto max-w-4xl">
          <div class="rounded-2xl border border-gray-200 bg-white shadow-2xl overflow-hidden animate__animated animate__fadeInUp">
            <div class="bg-emerald-600 p-8 text-white flex justify-between items-start">
              <div>
                <h1 class="text-3xl font-bold tracking-tight">Invoice</h1>
                <p class="mt-1 opacity-80 text-sm">Thank you for your business!</p>
              </div>
              <div class="text-right">
                <p class="text-xl font-bold">HRNexus Technology</p>
                <p class="text-xs opacity-80">Premium HRMS Solution</p>
              </div>
            </div>

            <div class="p-8">
              <div class="grid grid-cols-2 gap-12">
                <div class="space-y-4">
                  <div>
                    <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Billed To</p>
                    <p class="mt-1 text-lg font-bold text-gray-900">{{ billingDetails.companyName }}</p>
                    <p class="text-sm text-gray-500">{{ billingDetails.address }}</p>
                    <p class="text-sm text-gray-500">{{ billingDetails.city }}, {{ billingDetails.state }} - {{ billingDetails.zipCode }}</p>
                    <p *ngIf="billingDetails.hasGst" class="mt-2 text-xs font-bold text-emerald-600">GSTIN: {{ billingDetails.gstNumber }}</p>
                  </div>
                </div>
                <div class="text-right space-y-4">
                  <div class="grid grid-cols-2 gap-x-4 text-sm">
                    <p class="text-gray-400">Invoice #</p><p class="font-bold text-gray-900">{{ invoiceDetails.number }}</p>
                    <p class="text-gray-400">Date</p><p class="font-bold text-gray-900">{{ today | date:'mediumDate' }}</p>
                    <p class="text-gray-400">Status</p><p class="font-extrabold text-emerald-600 uppercase">Paid</p>
                  </div>
                </div>
              </div>

              <div class="mt-12">
                <table class="w-full text-left">
                  <thead class="border-b border-gray-100 text-xs font-bold text-gray-400 uppercase tracking-wider">
                    <tr>
                      <th class="pb-4">Description</th>
                      <th class="pb-4 text-center">Qty</th>
                      <th class="pb-4 text-right">Price</th>
                      <th class="pb-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-50">
                    <tr class="text-sm" *ngIf="purchaseMode !== 'addon_only' || planAmount > 0">
                      <td class="py-6">
                        <p class="font-bold text-gray-900">Premium Plan ({{ durationLabel }})</p>
                        <p class="text-xs text-gray-500">Access for {{ targetUsers }} users until {{ planEndDate }}</p>
                      </td>
                      <td class="py-6 text-center text-gray-900 font-medium">1</td>
                      <td class="py-6 text-right text-gray-900">{{ getCurrencySymbol() }}{{ planAmount | number:'1.2-2' }}</td>
                      <td class="py-6 text-right text-gray-900 font-bold">{{ getCurrencySymbol() }}{{ planAmount | number:'1.2-2' }}</td>
                    </tr>
                    <tr class="text-sm" *ngIf="purchaseMode === 'addon_only' && planAmount === 0">
                      <td class="py-6">
                        <p class="font-bold text-gray-900">Base Plan (Active Subscription)</p>
                        <p class="text-xs text-gray-500">Current subscription for {{ targetUsers }} users active until {{ planEndDate || getFormattedEndDate() }}</p>
                      </td>
                      <td class="py-6 text-center text-gray-900 font-medium">1</td>
                      <td class="py-6 text-right text-emerald-600 font-medium">Included</td>
                      <td class="py-6 text-right text-emerald-600 font-bold">{{ getCurrencySymbol() }}0.00</td>
                    </tr>
                    <tr *ngFor="let addon of addOns">
                      <ng-container *ngIf="addon.selected && (addon.calculatedAmount > 0 || !addon.isInstalled)">
                        <td class="py-6">
                          <p class="font-bold text-gray-900">{{ addon.label }} Add-on</p>
                          <p class="text-xs text-gray-500">{{ addon.description }}</p>
                        </td>
                        <td class="py-6 text-center text-gray-900 font-medium">1</td>
                        <td class="py-6 text-right text-gray-900">{{ getCurrencySymbol() }}{{ addon.calculatedAmount | number:'1.2-2' }}</td>
                        <td class="py-6 text-right text-gray-900 font-bold">{{ getCurrencySymbol() }}{{ addon.calculatedAmount | number:'1.2-2' }}</td>
                      </ng-container>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="mt-8 pt-8 border-t border-gray-100 flex justify-end">
                <div class="w-64 space-y-3">
                  <div class="flex justify-between text-sm">
                    <span class="text-gray-500">Subtotal</span>
                    <span class="font-bold text-gray-900">{{ getCurrencySymbol() }}{{ subTotal | number:'1.2-2' }}</span>
                  </div>
                  <div class="flex justify-between text-sm">
                    <span class="text-gray-500">Tax ({{ isINR ? '18%' : '0%' }})</span>
                    <span class="font-bold text-gray-900">{{ getCurrencySymbol() }}{{ tax | number:'1.2-2' }}</span>
                  </div>
                  <div class="pt-3 border-t border-gray-200 flex justify-between items-center">
                    <span class="text-lg font-bold text-gray-900">Total Paid</span>
                    <span class="text-2xl font-black text-emerald-600">{{ getCurrencySymbol() }}{{ grandTotal | number:'1.2-2' }}</span>
                  </div>
                </div>
              </div>
            </div>
            
            <div class="bg-gray-50 p-8 flex flex-col sm:flex-row justify-between items-center gap-4">
              <p class="text-xs text-gray-400 font-medium italic">This is a computer generated invoice and does not require a physical signature.</p>
              <button (click)="redirectToDashboard()" class="rounded-xl bg-gray-900 px-8 py-3 text-white font-bold hover:bg-black shadow-lg">Back to Home</button>
            </div>
          </div>
        </div>

      </div>
    </main>

    <!-- Footer -->
    <footer class="sticky bottom-0 z-40 border-t border-gray-100 bg-white/80 backdrop-blur-md px-6 py-4">
      <div class="mx-auto flex flex-col sm:flex-row justify-between items-center gap-2">
        <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">© 2026 HRNexus Technology</p>
        <div class="flex gap-4">
          <a href="#" class="text-[10px] font-bold text-gray-400 hover:text-emerald-600 uppercase tracking-widest transition-colors">Support</a>
          <a href="#" class="text-[10px] font-bold text-gray-400 hover:text-emerald-600 uppercase tracking-widest transition-colors">Privacy</a>
          <a href="#" class="text-[10px] font-bold text-gray-400 hover:text-emerald-600 uppercase tracking-widest transition-colors">Terms</a>
        </div>
      </div>
    </footer>
  </div>
</div>

<!-- Logout Modal -->
<div *ngIf="showLogoutModal" class="fixed inset-0 z-[10001] flex items-center justify-center p-4">
  <div class="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" (click)="showLogoutModal = false"></div>
  <div class="relative w-full max-w-sm rounded-2xl bg-white p-8 shadow-2xl animate__animated animate__zoomIn">
    <div class="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-500">
      <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
    </div>
    <h3 class="text-center text-xl font-bold text-gray-900">Session Expired</h3>
    <p class="mt-2 text-center text-sm text-gray-500">You have been logged out. Please sign in again to continue with your purchase.</p>
    <div class="mt-8 flex flex-col gap-3">
      <button (click)="performLoginRedirect()" class="w-full rounded-xl bg-gray-900 py-3.5 text-white font-bold hover:bg-black">Sign In Again</button>
      <button (click)="showLogoutModal = false" class="w-full rounded-xl py-3.5 text-gray-500 font-bold hover:bg-gray-50 transition-colors">Cancel</button>
    </div>
  </div>
</div>
  `,
  styles: [`
    :host { display: block; height: 100vh; }
    .animate-spin { animation: spin 1s linear infinite; }
    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes shimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    
    .upgrade-plan-root {
      background:
        radial-gradient(circle at top left, rgba(16, 185, 129, 0.05), transparent 18rem),
        radial-gradient(circle at top right, rgba(14, 165, 233, 0.05), transparent 20rem),
        linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
    }

    .billing-skeleton-card {
      background:
        linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(248, 250, 252, 0.95)),
        rgba(255, 255, 255, 0.9);
      box-shadow: 0 28px 70px -52px rgba(15, 23, 42, 0.34);
      backdrop-filter: blur(18px);
    }

    .billing-skeleton-tile {
      border: 1px solid rgba(255, 255, 255, 0.85);
      background: rgba(255, 255, 255, 0.82);
      border-radius: 24px;
      padding: 1rem;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7);
    }

    .skeleton {
      background: linear-gradient(90deg, rgba(226, 232, 240, 0.85) 25%, rgba(241, 245, 249, 1) 37%, rgba(226, 232, 240, 0.85) 63%);
      background-size: 400% 100%;
      animation: shimmer 1.6s ease-in-out infinite;
    }
    
    .backdrop-blur-xl {
      backdrop-filter: blur(24px) saturate(180%);
    }

    input[type='range']::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 20px;
      height: 20px;
      background: #ffffff;
      border: 2px solid #10b981;
      border-radius: 50%;
      cursor: pointer;
      box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
    }
  `]
})
export class BillingComponent implements OnInit, OnDestroy {
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly organizationService = inject(OrganizationService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly languageService = inject(LanguageService);
  private readonly authService = inject(AuthService);

  private readonly defaultAddonCatalog = [
    {
      name: 'Face Recognition',
      slug: 'face-recognition',
      key: 'facerecognition',
      description: 'Employee authentication with AI face recognition for attendance and identity verification.',
      price: 600,
    },
    {
      name: 'Geo-Fence Attendance',
      slug: 'geofence',
      key: 'geofence',
      description: 'Configure geo-fence boundaries and location-based attendance compliance.',
      price: 350,
    },
    {
      name: 'Employee GPS Tracking',
      slug: 'employee-tracking',
      key: 'employeetracking',
      description: 'Track employee location from mobile or desktop and monitor live field attendance.',
      price: 400,
    },
    {
      name: 'Shift & Roster Planner',
      slug: 'shift-planner',
      key: 'shiftplanner',
      description: 'Plan shifts, rotational rosters, and employee scheduling from the attendance workflow.',
      price: 300,
    },
    {
      name: 'Client Visit Tracking',
      slug: 'track-visit',
      key: 'trackvisits',
      description: 'Track visit schedules, travel distance, and client visit activity for field teams.',
      price: 500,
    },
    {
      name: 'Payroll & Compliance',
      slug: 'payroll',
      key: 'payroll',
      description: 'Automate salary processing, statutory deductions, tax forms, and payslip generation.',
      price: 500,
    },
    {
      name: 'Leave & Time Off',
      slug: 'leave',
      key: 'leaveandtimeoff',
      description: 'Manage annual leave, sick leave, compensatory off, and approval workflows.',
      price: 300,
    },
    {
      name: 'Timesheets & Project Hours',
      slug: 'timesheet',
      key: 'timesheet',
      description: 'Track billable hours, project milestones, and client task timesheets.',
      price: 350,
    },
    {
      name: 'Expense Management',
      slug: 'expense',
      key: 'expense',
      description: 'Employee expense claims, receipt attachments, and reimbursement approvals.',
      price: 300,
    },
  ];

  // States
  isAuthenticating = false;
  isSessionExpired = false;
  isTrialExpiredPaywall = false;
  isRedirecting = false;
  showUserDropdown = false;
  showLogoutModal = false;
  addOnsExpanded = true;
  isLoadingAddons = false;
  isFinalizingPayment = false;
  isSubmitting = false;
  legacyBillingConfigured = true;
  currentStep: CheckoutStep = 'PLAN_SELECTION';
  progress = 0;
  loaderTitle = 'Processing Your Payment';
  loaderSubtitle = 'Please wait while we securely connect to Razorpay...';
  appName = '';
  private paymentLoaderTimer: ReturnType<typeof setInterval> | null = null;

  // Data
  today = new Date();
  userInfo = { name: '', email: '', contact: '', country: '' };
  planContext = {
    mode: 'Buy' as 'Buy' | 'Upgrade',
    isPlanExpired: false,
    daysSinceExpiry: 0,
    existingUsers: 0,
    isRecentlyExpired: false,
    additionalUsers: 0,
    expiryDate: null as Date | null
  };

  durationInputValue = 12;
  targetUsers = 10;
  planFeatures = [
    'Automated Attendance Tracking',
    'Payroll Management System',
    'Leave & Holiday Management',
    'Employee Self Service Portal',
    'Mobile App with Geo-fencing',
    'Advanced Reports & Analytics'
  ];

  addOns: any[] = [];
  availablePaidPlans: any[] = [];
  billingDetails = {
    email: '',
    contactPerson: '',
    phone: '',
    companyName: '',
    address: '',
    state: '',
    city: '',
    zipCode: '',
    hasGst: false,
    gstNumber: '',
  };

  invoiceDetails = { number: 'INV-' + Date.now(), date: '' };
  invoiceData: any = null;
  isINR = true;
  preOrderData: any = null;

  // Pricing Computed
  planAmount = 0;
  subTotal = 0;
  tax = 0;
  grandTotal = 0;
  durationLabel = '12 Months';
  planEndDate = '';
  purchaseMode: 'addon_only' | 'renew_plan' = 'addon_only';
  userManuallyChoseRenew = false;

  get hasActivePlan(): boolean {
    return !this.planContext.isPlanExpired && this.getDaysRemaining() > 0;
  }

  getDaysRemaining(): number {
    if (this.planContext.isPlanExpired || !this.planContext.expiryDate) return 0;
    const now = new Date();
    const diff = this.planContext.expiryDate.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  setPurchaseMode(mode: 'addon_only' | 'renew_plan') {
    this.purchaseMode = mode;
    this.userManuallyChoseRenew = mode === 'renew_plan';
    this.calculatePricing();
  }

  ngOnInit() {
    this.loadInitialData();
    this.route.queryParamMap.subscribe(params => {
      if (params.get('step') === 'success') {
        this.currentStep = 'PAYMENT_SUCCESS';
      }
      if (params.get('reason') === 'trial_expired') {
        this.isTrialExpiredPaywall = true;
      }
    });
  }

  ngOnDestroy() {
    this.clearPaymentLoaderTimer();
    if (this.checkoutSub) {
      this.checkoutSub.unsubscribe();
      this.checkoutSub = null;
    }
    if (this.checkoutOpenTimer) {
      clearTimeout(this.checkoutOpenTimer);
      this.checkoutOpenTimer = null;
    }
  }

  private paymentLoaderMaxProgress = 40;
  private checkoutSub: Subscription | null = null;
  private checkoutOpenTimer: any = null;

  private showPaymentLoader(
    startProgress = 12,
    title = 'Processing Your Payment',
    subtitle = 'Please wait while we securely connect to Razorpay...',
    maxProgress = 40
  ) {
    this.clearPaymentLoaderTimer();
    this.isRedirecting = true;
    this.loaderTitle = title;
    this.loaderSubtitle = subtitle;
    this.progress = Math.max(8, startProgress);
    this.paymentLoaderMaxProgress = Math.max(this.progress, maxProgress);

    this.paymentLoaderTimer = setInterval(() => {
      if (this.progress >= this.paymentLoaderMaxProgress) return;
      const remaining = this.paymentLoaderMaxProgress - this.progress;
      const step = Math.max(0.4, remaining * 0.14);
      this.progress = Math.min(this.paymentLoaderMaxProgress, Math.round((this.progress + step) * 10) / 10);
    }, 180);
  }

  private setPaymentLoaderProgress(value: number, title?: string, subtitle?: string, nextMaxProgress?: number) {
    if (title) this.loaderTitle = title;
    if (subtitle) this.loaderSubtitle = subtitle;
    this.progress = Math.max(0, Math.min(100, Math.round(value * 10) / 10));
    if (nextMaxProgress !== undefined) {
      this.paymentLoaderMaxProgress = Math.max(this.progress, nextMaxProgress);
    }
  }

  private hidePaymentLoader() {
    this.clearPaymentLoaderTimer();
    if (this.checkoutOpenTimer) {
      clearTimeout(this.checkoutOpenTimer);
      this.checkoutOpenTimer = null;
    }
    this.isRedirecting = false;
    this.isSubmitting = false;
    this.progress = 0;
  }

  cancelCheckoutAttempt() {
    if (this.checkoutSub) {
      this.checkoutSub.unsubscribe();
      this.checkoutSub = null;
    }
    this.hidePaymentLoader();
    this.toastService.warning('Checkout cancelled. You can try again anytime.');
  }

  private clearPaymentLoaderTimer() {
    if (this.paymentLoaderTimer) {
      clearInterval(this.paymentLoaderTimer);
      this.paymentLoaderTimer = null;
    }
  }

  private getBrandLogoUrl() {
    return `${window.location.origin}/hrnexus-logo-dark.svg`;
  }

  private bootstrapUserContext() {
    const storedUser = this.authService.getStoredUser();
    if (!storedUser) return;

    this.userInfo.name =
      [storedUser.firstName, storedUser.lastName].filter(Boolean).join(' ').trim() ||
      storedUser.companyName ||
      storedUser.organizationName ||
      this.userInfo.name;
    this.userInfo.email = storedUser.email || this.userInfo.email;
    this.userInfo.contact = storedUser.phone || this.userInfo.contact;
    this.billingDetails.companyName =
      storedUser.companyName ||
      storedUser.organizationName ||
      this.billingDetails.companyName;
    this.billingDetails.email = storedUser.email || this.billingDetails.email;
    this.billingDetails.phone = storedUser.phone || this.billingDetails.phone;
  }

  loadInitialData() {
    this.isAuthenticating = true;
    this.bootstrapUserContext();

    // Safety timeout: If data doesn't load within 15 seconds, stop the spinner
    const safetyTimeout = setTimeout(() => {
      if (this.isAuthenticating) {
        this.isAuthenticating = false;
        this.toastService.error('Loading is taking longer than expected. Please refresh.');
      }
    }, 15000);

    forkJoin({
      status: this.subscriptionService.getStatus().pipe(
        take(1),
        timeout(8000),
        catchError(err => {
          console.error('Status fetch failed', err);
          return of({ data: null as SubscriptionStatusPayload | null, error: err });
        })
      ),
      plans: this.subscriptionService.getPlans().pipe(
        take(1),
        timeout(8000),
        catchError(err => {
          console.error('Plans fetch failed', err);
          return of([] as any[]);
        })
      ),
      addons: this.organizationService.getAddons().pipe(
        take(1),
        timeout(8000),
        catchError(err => {
          console.error('Addons fetch failed', err);
          return of([] as any[]);
        })
      )
    }).pipe(
      finalize(() => {
        this.isAuthenticating = false;
        clearTimeout(safetyTimeout);
      })
    ).subscribe({
      next: ({ status, plans, addons }) => {
        const statusPayload = (status as any)?.data === undefined ? status as SubscriptionStatusPayload | null : (status as any).data as SubscriptionStatusPayload | null;
        const statusError = (status as any)?.error;

        if (!statusPayload && statusError?.status === 401) {
          this.isSessionExpired = true;
          return;
        }

        if (!statusPayload && statusError) {
          this.toastService.warning('Billing status could not be loaded right now. Showing available billing details.');
        }

        // Populate User Info from Status
        if (statusPayload?.organization) {
          this.userInfo.name = statusPayload.organization.companyName || this.userInfo.name || 'Organization';
          this.planContext.isPlanExpired = statusPayload.organization.subscriptionStatus === 'expired';
        }

        // Handle Subscription Dates
        const endDate = statusPayload?.currentSubscription?.endDate ? new Date(statusPayload.currentSubscription.endDate) : null;
        this.planContext.expiryDate = endDate;

        if (endDate && !isNaN(endDate.getTime())) {
          const now = new Date();
          const diff = endDate.getTime() - now.getTime();
          const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
          if (days < 0) {
            this.planContext.isPlanExpired = true;
            this.planContext.daysSinceExpiry = Math.abs(days);
            this.planContext.isRecentlyExpired = this.planContext.daysSinceExpiry <= 7;
          } else {
            this.planContext.isPlanExpired = false;
            this.planContext.daysSinceExpiry = 0;
          }
        }

        // Populate billing contact from status organization
        if (statusPayload?.organization) {
          this.billingDetails.companyName = statusPayload.organization.companyName || this.billingDetails.companyName;
        }

        // Build add-on catalog
        const paidPlans: any[] = Array.isArray(plans) ? plans.filter((p: any) => !p.isTrialPlan) : [];
        this.availablePaidPlans = paidPlans;
        const topPlan = paidPlans.length > 0 ? paidPlans[paidPlans.length - 1] : null;

        const apiAddonsList = Array.isArray(addons) ? addons : [];
        const apiAddonMap = new Map<string, any>();
        apiAddonsList.forEach((a: any) => {
          const k1 = this.addonKey(a?.slug || '');
          const k2 = this.addonKey(a?.name || '');
          if (k1) apiAddonMap.set(k1, a);
          if (k2) apiAddonMap.set(k2, a);
        });

        const planLimitKeys = new Set(
          (topPlan?.limits || [])
            .filter((l: any) => l.enabled && l.key?.startsWith('module.'))
            .map((l: any) => this.addonKey(l.label || l.key.replace('module.', '')))
        );

        const requestedParam = this.route.snapshot.queryParamMap.get('addon') || this.route.snapshot.queryParamMap.get('focus') || '';
        const requestedAddonKey = this.addonKey(requestedParam);

        this.addOns = this.defaultAddonCatalog.map((catalogItem) => {
          const apiItem = apiAddonMap.get(catalogItem.key) || apiAddonMap.get(this.addonKey(catalogItem.slug));
          const isInstalled = Boolean(apiItem?.isActive || planLimitKeys.has(catalogItem.key));
          const shouldSelect = isInstalled || Boolean(
            requestedAddonKey && (catalogItem.key === requestedAddonKey || this.addonKey(catalogItem.slug) === requestedAddonKey)
          );
          const price = Number(apiItem?.price) > 0 ? Number(apiItem.price) : catalogItem.price;

          return {
            id: apiItem?.id,
            label: catalogItem.name,
            description: catalogItem.description,
            price: price,
            selected: Boolean(shouldSelect),
            isInstalled: isInstalled,
            isLocked: isInstalled,
            isNewlyAdded: Boolean(shouldSelect && !isInstalled),
            calculatedAmount: 0,
            key: catalogItem.key,
            slug: catalogItem.slug,
          };
        });

        // Detect INR from status (org country not in status payload; default to INR for India-first app)
        this.isINR = true;
        this.planContext.mode = statusPayload?.currentSubscription ? 'Upgrade' : 'Buy';

        if (this.hasActivePlan && !this.userManuallyChoseRenew) {
          this.purchaseMode = 'addon_only';
        } else if (!this.hasActivePlan) {
          this.purchaseMode = 'renew_plan';
        }

        this.calculatePricing();
      },
      error: () => {
        this.isSessionExpired = true;
        this.isAuthenticating = false;
      }
    });
  }


  calculatePricing() {
    const basePricePerUserPerMonth = this.isINR ? 50 : 2; 
    const months = this.durationInputValue;
    const userCount = this.targetUsers;
    const remainingDays = this.getDaysRemaining();
    const remainingMonths = Math.max(1, Math.round(remainingDays / 30.4));
    
    // Mode 1: Active Subscription Co-Term (Zero Base Fee, No Date Extension)
    if (this.hasActivePlan && this.purchaseMode === 'addon_only') {
      this.planAmount = 0; // Base plan is already paid for 361 days
      this.durationLabel = `${remainingDays} Days (Active Plan)`;
      // Keep exact existing end date - do NOT add months!
      this.planEndDate = this.getFormattedEndDate();

      let addonSum = 0;
      this.addOns.forEach(a => {
        if (a.selected) {
          if (a.isInstalled) {
            // Already active module is included for ₹0
            a.calculatedAmount = 0;
          } else {
            // Newly selected add-on is priced for the remaining period of the active plan
            a.calculatedAmount = Math.round(a.price * (remainingMonths / 12));
            addonSum += a.calculatedAmount;
          }
        } else {
          a.calculatedAmount = 0;
        }
      });

      this.subTotal = addonSum;
      this.tax = this.isINR ? this.subTotal * 0.18 : 0;
      this.grandTotal = this.subTotal + this.tax;
      return;
    }

    // Mode 2: Standard Plan Renewal / Extension
    this.planAmount = basePricePerUserPerMonth * userCount * months;
    
    let addonSum = 0;
    this.addOns.forEach(a => {
      if (a.selected) {
        a.calculatedAmount = a.price * (months / 12);
        addonSum += a.calculatedAmount;
      } else {
        a.calculatedAmount = 0;
      }
    });

    this.subTotal = this.planAmount + addonSum;
    this.tax = this.isINR ? this.subTotal * 0.18 : 0;
    this.grandTotal = this.subTotal + this.tax;
    this.durationLabel = months + ' Month' + (months > 1 ? 's' : '');
    
    // Calculate Plan End Date with extension
    const start = this.planContext.expiryDate && this.planContext.expiryDate > new Date() 
      ? new Date(this.planContext.expiryDate) 
      : new Date();
    start.setMonth(start.getMonth() + months);
    this.planEndDate = start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private addonStatusEnabled(value: any): boolean {
    const status = String(value ?? '').trim().toLowerCase();
    return status === '1' || status === 'true' || status === 'active' || status === 'enabled';
  }

  private addonKey(value: string): string {
    return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  private addonFallbackPrice(name: string): number {
    const key = this.addonKey(name);
    const prices: Record<string, number> = {
      attendance: 300,
      attendancetracking: 300,
      employeetracking: 400,
      payroll: 500,
      payrollmanagement: 500,
      projects: 300,
      projecttaskmanagement: 300,
      expenses: 300,
      expensetracking: 300,
      timesheet: 350,
      timesheets: 350,
      timesheetmanagement: 350,
      announcements: 100,
      visitmanagement: 500,
      visitormanagement: 500,
      trackvisits: 500,
      leaveandtimeoff: 300,
      facerecognition: 600,
      geofence: 350,
      geofencing: 350,
      shiftplanner: 300,
      manageclients: 300,
    };
    return prices[key] ?? 300;
  }

  private normalizeAddonPrice(price: any, name: string): number {
    const parsed = Number(price);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : this.addonFallbackPrice(name);
  }

  private isSupportedAddon(name: string): boolean {
    const key = this.addonKey(name);
    const validKeys = new Set([
      'attendance',
      'attendancetracking',
      'employeetracking',
      'payroll',
      'payrollmanagement',
      'timesheet',
      'timesheets',
      'timesheetmanagement',
      'visitmanagement',
      'visitormanagement',
      'trackvisits',
      'leaveandtimeoff',
      'facerecognition',
      'geofence',
      'geofencing',
      'shiftplanner',
      'expenses',
      'expensetracking',
      'expense',
    ]);
    return validKeys.has(key);
  }

  private normalizeAddonCatalog(catalog: Array<{ name: string; price: string; status: string }>) {
    const seen = new Set<string>();
    return catalog
      .filter((addon) => String(addon?.name || '').trim() && this.isSupportedAddon(addon.name))
      .map((addon) => {
        const label = String(addon.name || '').replace(/\s+/g, ' ').trim();
        const key = this.addonKey(label);
        const isInstalled = this.addonStatusEnabled(addon.status);
        return {
          label,
          description: 'Access premium ' + label + ' features',
          price: this.normalizeAddonPrice(addon.price, label),
          selected: isInstalled,
          isInstalled,
          isLocked: isInstalled,
          isNewlyAdded: false,
          calculatedAmount: 0,
          key,
        };
      })
      .filter((addon) => {
        if (seen.has(addon.key)) return false;
        seen.add(addon.key);
        return true;
      });
  }

  getDurationOptions() {
    return [
      { label: 'Quarterly', months: 3 },
      { label: 'Yearly', months: 12 },
      { label: '2 Years', months: 24 }
    ];
  }

  getLoadingSteps() {
    return ['Authenticate', 'Sync Pricing', 'Render Checkout'];
  }

  selectDurationOption(months: number) {
    this.purchaseMode = 'renew_plan';
    this.userManuallyChoseRenew = true;
    this.durationInputValue = months;
    this.onDurationChange();
  }

  onDurationChange() {
    if (this.durationInputValue < 1) this.durationInputValue = 1;
    this.calculatePricing();
  }

  getMinDuration() { return 1; }
  getDurationStep() { return 1; }

  updateTargetUsers() {
    this.planContext.additionalUsers = Math.max(0, this.targetUsers - this.planContext.existingUsers);
    this.calculatePricing();
  }

  validateTargetUsers() {
    if (this.targetUsers < this.planContext.existingUsers) {
      this.targetUsers = this.planContext.existingUsers;
    }
    this.updateTargetUsers();
  }

  getMinUsersForDuration() {
    return this.planContext.existingUsers || 10;
  }

  getSliderGradient() {
    const min = this.getMinUsersForDuration();
    const max = 10000;
    const val = this.targetUsers;
    const percentage = ((val - min) / (max - min)) * 100;
    return `linear-gradient(to right, #10b981 0%, #10b981 ${percentage}%, #e5e7eb ${percentage}%, #e5e7eb 100%)`;
  }

  toggleAddOn(addon: any) {
    if (addon.isLocked) {
      this.toastService.info(`${addon.label} is already active and cannot be removed from this purchase.`);
      return;
    }
    addon.selected = !addon.selected;
    addon.isNewlyAdded = addon.selected && !addon.isInstalled;
    if (this.hasActivePlan && !this.userManuallyChoseRenew) {
      this.purchaseMode = 'addon_only';
    }
    this.calculatePricing();
  }

  isMandatoryAddon(addon: any) {
    return false; // Can be linked to specific plan logic
  }

  getSelectedAddonsCount() {
    return this.addOns.filter(a => a.selected).length;
  }

  validateContactInfo() {
    return this.userInfo.name && (this.userInfo.email || this.billingDetails.email);
  }

  getPlanStatusBadgeWithIcon() {
    if (this.planContext.isPlanExpired) {
      return { text: 'EXPIRED', color: 'text-amber-800', bgColor: 'bg-amber-50' };
    }
    return { text: 'ACTIVE', color: 'text-emerald-800', bgColor: 'bg-emerald-50' };
  }

  getPlanStatusBadge() {
    return this.getPlanStatusBadgeWithIcon();
  }

  getRemainingDaysDisplay() {
    if (this.planContext.isPlanExpired) return 'Expired';
    if (!this.planContext.expiryDate) return 'Active';
    const now = new Date();
    const diff = this.planContext.expiryDate.getTime() - now.getTime();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    return days + ' days remaining';
  }

  getFormattedEndDate() {
    return this.planContext.expiryDate 
      ? this.planContext.expiryDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      : 'Not available';
  }

  getPlanStatusMessage() {
    if (this.planContext.isPlanExpired) return 'Your workspace is currently inactive. Renew now to restore all HR services.';
    if (this.hasActivePlan && this.purchaseMode === 'addon_only') {
      return `Your workspace plan is active until ${this.getFormattedEndDate()} (${this.getRemainingDaysDisplay()}). Add-ons will run co-termed with zero additional base plan fees.`;
    }
    return 'Scale your workspace by adding more users, extending duration, or activating premium modules.';
  }

  getPlanActionButtonText() {
    return this.planContext.mode === 'Buy' ? 'Purchase Plan' : 'Confirm Upgrade';
  }

  private getApiErrorMessage(error: any, fallback: string) {
    if (error?.status === 0) {
      return 'Backend server is not reachable. Please make sure http://localhost:3333 is running, then retry.';
    }
    const serverMessage = error?.error?.message || error?.error?.error?.message || error?.error?.errors?.[0]?.message;
    return serverMessage || error?.message || fallback;
  }

  getUserInitials() {
    return (this.userInfo.name || 'U').charAt(0).toUpperCase();
  }

  isMinimalLayoutStep() {
    return ['PAYMENT_SUCCESS', 'INVOICE_GENERATED_SUCCESS', 'INVOICE_VIEW'].includes(this.currentStep);
  }

  forceReload() {
    window.location.reload();
  }

  redirectToDashboard() {
    this.router.navigate(['/dashboard']);
  }

  goToBilling() {
    this.currentStep = 'BILLING_DETAILS';
  }

  triggerExpiredPlanRedirect() {
    // Already on billing, but could scroll to selection
    const el = document.getElementById('plan-selection-area');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  reviewPay() {
    if (this.isSubmitting) return;
    this.isSubmitting = true;
    this.showPaymentLoader(
      15,
      'Initiating Checkout',
      'Calculating order total and preparing your secure transaction...',
      42
    );

    // Determine billing cycle from user-selected duration
    const billingCycle: 'monthly' | 'yearly' = this.durationInputValue >= 12 ? 'yearly' : 'monthly';

    // Determine plan to upgrade to from dynamically fetched plans catalog
    const chosenPlan = this.availablePaidPlans.find((p) => p.slug === 'basic') || this.availablePaidPlans[0];
    const planId = chosenPlan ? Number(chosenPlan.id) : undefined;

    // Collect all selected add-on slugs and IDs
    const selectedAddons = this.addOns.filter(a => a.selected);
    const selectedAddonSlugs = selectedAddons.map(a => a.slug || a.key || a.label?.toLowerCase());
    const selectedAddonIds = selectedAddons.map(a => Number(a.id)).filter(id => !isNaN(id) && id > 0);

    const upgradePayload = {
      ...(planId ? { planId } : {}),
      billingCycle,
      gateway: 'razorpay' as const,
      amount: Math.max(1, Math.round(this.grandTotal)),
      purchaseMode: this.purchaseMode,
      addons: selectedAddonSlugs,
      addonIds: selectedAddonIds,
      seats: this.targetUsers,
      durationMonths: this.durationInputValue,
    };

    if (this.checkoutSub) {
      this.checkoutSub.unsubscribe();
      this.checkoutSub = null;
    }

    this.checkoutSub = this.subscriptionService
      .createUpgradeIntent(upgradePayload)
      .pipe(timeout(20000))
      .subscribe({
        next: (intent) => {
          this.checkoutSub = null;
          this.preOrderData = intent;
          this.setPaymentLoaderProgress(50, 'Gateway Connected', 'Preparing secure checkout interface...', 68);
          this.checkoutOpenTimer = setTimeout(() => void this.openRazorpay(intent), 200);
        },
        error: (err) => {
          this.checkoutSub = null;
          this.hidePaymentLoader();
          const isTimeout = err?.name === 'TimeoutError';
          this.toastService.error(
            isTimeout
              ? 'Checkout request timed out. Please check your connection and try again.'
              : this.getApiErrorMessage(err, 'Failed to initiate payment. Please try again.')
          );
        }
      });
  }


  private loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof Razorpay !== 'undefined') {
        resolve(true);
        return;
      }

      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };

      const timer = setTimeout(() => done(typeof Razorpay !== 'undefined'), 12000);

      const existingScript = document.getElementById('razorpay-checkout-script') as HTMLScriptElement | null;
      if (existingScript) {
        if (existingScript.getAttribute('data-loaded') === 'true') {
          done(typeof Razorpay !== 'undefined');
          return;
        }
        existingScript.addEventListener('load', () => {
          existingScript.setAttribute('data-loaded', 'true');
          done(typeof Razorpay !== 'undefined');
        }, { once: true });
        existingScript.addEventListener('error', () => {
          existingScript.remove();
          done(false);
        }, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.id = 'razorpay-checkout-script';
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => {
        script.setAttribute('data-loaded', 'true');
        done(typeof Razorpay !== 'undefined');
      };
      script.onerror = () => {
        script.remove();
        done(false);
      };
      document.head.appendChild(script);
    });
  }

  async openRazorpay(orderData: any) {
    // Backend response shape (createUpgradeIntent):
    // { paymentId, orderId: "order_XXXXXXXXXX", amount (INR), amountInPaise, publishableKey, currency, plan }
    const amountInPaise = Number(orderData.amountInPaise ?? (orderData.amount > 10000 ? orderData.amount : Math.round((orderData.amount ?? orderData.paymentAmount ?? 0) * 100)));
    const key = String(orderData.publishableKey || orderData.razorpayKey || '').trim();
    const orderId = String(orderData.orderId || orderData.Rzr_orderId || '').trim();

    if (!orderId) {
      this.hidePaymentLoader();
      this.toastService.error(orderData.message || 'Failed to initiate secure payment. Please try again.');
      return;
    }

    if (!key) {
      this.hidePaymentLoader();
      this.toastService.error('Razorpay key is missing. Please set RAZORPAY_KEY_ID on the backend.');
      return;
    }

    if (!amountInPaise || amountInPaise <= 0) {
      this.hidePaymentLoader();
      this.toastService.error('Payment amount is invalid. Please refresh and try again.');
      return;
    }

    this.setPaymentLoaderProgress(75, 'Initializing Razorpay', 'Loading checkout components...');
    const loaded = await this.loadRazorpayScript();
    if (!loaded || typeof Razorpay === 'undefined') {
      this.hidePaymentLoader();
      this.toastService.error('Payment gateway could not be loaded. Please check your connection and try again.');
      return;
    }
    this.setPaymentLoaderProgress(90, 'Opening Checkout Window', 'Launching payment options...');

    const cleanPhone = (this.userInfo.contact || this.billingDetails.phone || '').replace(/[^0-9]/g, '').slice(-10);
    const cleanEmail = (this.userInfo.email || this.billingDetails.email || '').trim() || 'admin@hrnexus.com';
    const cleanName = (this.userInfo.name || this.billingDetails.companyName || 'Workspace Admin').trim();

    const options = {
      key,
      amount: amountInPaise,   // already in paise from backend — no ×100 here
      currency: orderData.currency || 'INR',
      name: 'HRNexus Premium',
      description: `${orderData.plan?.name || 'Subscription'} Upgrade`,
      image: this.getBrandLogoUrl(),
      order_id: orderId,
      handler: (response: any) => {
        this.showPaymentLoader(
          85,
          'Verifying Payment',
          'Validating signature and activating your plan & add-ons...'
        );
        this.confirmPayment(response, orderData);
      },
      prefill: {
        name: cleanName,
        email: cleanEmail,
        contact: cleanPhone.length === 10 ? cleanPhone : '9876543210'
      },
      theme: { color: '#059669' },
      modal: {
        backdropclose: false,
        escape: true,
        handleback: true,
        confirm_close: true,
        ondismiss: () => {
          this.hidePaymentLoader();
          this.toastService.warning('Payment was cancelled or closed');
        }
      },
      retry: {
        enabled: true,
        max_count: 3
      }
    };

    try {
      const rzp = new Razorpay(options);
      if (typeof rzp.on === 'function') {
        rzp.on('payment.failed', (failResp: any) => {
          this.hidePaymentLoader();
          const reason = failResp?.error?.description || failResp?.error?.reason || 'Payment failed';
          this.toastService.error(`Payment failed: ${reason}`);
        });
      }

      rzp.open();
      this.checkoutOpenTimer = setTimeout(() => this.hidePaymentLoader(), 400);
    } catch (err: any) {
      this.hidePaymentLoader();
      this.toastService.error(err?.message || 'Unable to launch payment window. Please try again.');
    }
  }

  confirmPayment(response: any, orderData: any) {
    this.showPaymentLoader(
      85,
      'Activating Subscription',
      'Payment verified! Activating purchased plan and add-ons in database...'
    );

    const verifyPayload = {
      paymentId: orderData.paymentId,
      gateway: 'razorpay' as const,
      providerPaymentId: response.razorpay_payment_id,
      signature: response.razorpay_signature,
      status: 'success' as const,
    };

    this.subscriptionService.verifyPayment(verifyPayload).subscribe({
      next: () => {
        // Automatically activate any newly selected add-ons post-payment as client-side backup
        const newlyAdded = this.addOns.filter(a => a.selected && !a.isInstalled && a.id);
        if (newlyAdded.length > 0) {
          forkJoin(newlyAdded.map(a => this.organizationService.toggleAddon(a.id, true))).subscribe({
            error: (err) => console.warn('Failed to toggle addons post-payment', err)
          });
        }

        this.setPaymentLoaderProgress(100, 'Activation Complete!', 'Your subscription and add-ons are now active.');
        this.subscriptionService.clearCache();   // force fresh status on next visit
        this.organizationService.clearAddonsCache(); // Clear addons cache
        this.organizationService.getAddons(true).subscribe(); // Reload active addons immediately
        this.subscriptionService.getStatus().subscribe();
        this.isTrialExpiredPaywall = false;
        setTimeout(() => {
          this.hidePaymentLoader();
          this.currentStep = 'PAYMENT_SUCCESS';
          this.toastService.success('Payment successful! Your plan and add-ons have been activated.');
        }, 450);
      },
      error: () => {
        this.hidePaymentLoader();
        this.toastService.error('Payment confirmation failed. Your payment may have been captured — please contact support with your payment ID.');
      }
    });
  }


  continueToBilling() {
    this.currentStep = 'BILLING_DETAILS';
  }

  downloadReceipt() {
    // Logic to download receipt/preliminary invoice
    this.toastService.info('Downloading receipt...');
  }

  saveAndGenerateInvoice() {
    if (!this.billingDetails.companyName || !this.billingDetails.address || !this.billingDetails.city || !this.billingDetails.zipCode) {
      this.toastService.error('Please fill in all mandatory billing fields (Company Name, Address, City, ZIP Code).');
      return;
    }
    
    if (this.billingDetails.hasGst) {
      if (!this.billingDetails.gstNumber || !this.billingDetails.gstNumber.trim()) {
        this.toastService.error('Please enter your GST number or uncheck GST invoice option.');
        return;
      }
      const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
      if (!gstRegex.test(this.billingDetails.gstNumber.trim().toUpperCase())) {
        this.toastService.error('Invalid GST number format (e.g. 23AAAAA0000A1Z5).');
        return;
      }
    }

    this.isSubmitting = true;
    setTimeout(() => {
      this.currentStep = 'INVOICE_VIEW';
      this.isSubmitting = false;
      this.toastService.success('Invoice generated successfully.');
    }, 1200);
  }

  validateGST(gst: string) {
    if (!gst || !gst.trim()) return;
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    if (!gstRegex.test(gst.trim().toUpperCase())) {
      this.toastService.warning('Invalid GST format (e.g. 23AAAAA0000A1Z5)');
    }
  }

  performLoginRedirect() {
    this.router.navigate(['/auth/login']);
  }

  getCurrencySymbol() {
    return this.isINR ? '₹' : '$';
  }
}
