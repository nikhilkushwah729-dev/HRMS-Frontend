import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  inject,
  ViewChild,
  ElementRef,
  computed,
  Output,
  EventEmitter,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AttendanceService, TodayAttendance } from '../../../core/services/attendance.service';
import { ToastService } from '../../../core/services/toast.service';
import { finalize, firstValueFrom, interval, Subscription } from 'rxjs';
import { FaceRecognitionService } from '../../../core/services/face-recognition.service';
import { AuthService } from '../../../core/services/auth.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-attendance-punch',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="flex flex-col gap-3 sm:gap-4">
      <!-- Compact Status Strip -->
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 sm:px-4 sm:py-2.5">
        <div class="min-w-0">
          <p class="text-[10px] font-black uppercase tracking-[0.2em] text-teal-600">Smart Face Attendance</p>
          <p class="truncate text-xs font-semibold text-slate-600 sm:text-sm">Center one face inside the frame for auto capture.</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider whitespace-nowrap" [class]="cameraStateTone()">
            {{ cameraStateLabel() }}
          </span>
          <span class="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-700 whitespace-nowrap">
            {{ statusBadgeLabel() }}
          </span>
        </div>
      </div>

      <!-- Responsive Main Layout: 1-col Mobile, 2-col Desktop -->
      <div class="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:items-start lg:gap-4">
        <!-- Camera Preview Column -->
        <div class="min-w-0 lg:col-span-7">
          <div class="relative aspect-[4/3] max-h-[52dvh] min-h-[220px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-lg sm:aspect-video sm:max-h-[380px] sm:min-h-[270px]">
            <!-- Video Feed -->
            <video
              #videoElement
              autoplay
              playsinline
              webkit-playsinline
              muted
              class="absolute inset-0 h-full w-full -scale-x-100 object-cover"
              [class.opacity-0]="!isCameraReady()"
            ></video>

            <!-- Camera Placeholder / Loading -->
            <div *ngIf="!isCameraReady()" class="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center text-slate-300 sm:px-6">
              <div class="h-10 w-10 animate-spin rounded-full border-4 border-slate-700 border-t-teal-400 sm:h-12 sm:w-12"></div>
              <p class="text-xs font-bold uppercase tracking-widest animate-pulse sm:text-sm">
                {{ cameraFallbackMode() ? 'Camera unavailable. Preparing fallback...' : 'Initializing Camera...' }}
              </p>
              <div *ngIf="cameraFallbackMode()" class="max-w-xs rounded-lg border border-amber-200 bg-amber-50/95 px-3 py-2.5 text-left shadow-lg sm:max-w-sm sm:px-4 sm:py-3">
                <p class="text-[10px] font-black uppercase tracking-[0.2em] text-amber-700">Fallback Attendance</p>
                <p class="mt-0.5 text-xs font-bold text-amber-900 sm:text-sm">Camera is not available on this device.</p>
                <p class="mt-0.5 text-[11px] leading-4 text-amber-800">You can continue with location-based web punch.</p>
              </div>
            </div>

            <!-- Face Guide Overlay (Sized safely to camera height) -->
            <div *ngIf="isCameraReady() && !capturedImage()" class="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div class="relative h-[50%] max-h-[175px] aspect-square rounded-full border-2 border-dashed border-teal-400/55">
                <div class="absolute inset-0 rounded-full bg-teal-500/5 animate-pulse"></div>
                <div class="absolute -inset-2 rounded-full border border-teal-400/20 sm:-inset-3" [style.transform]="'scale(' + scanRingScale() + ')'" [style.opacity]="scanRingOpacity()"></div>
                <div class="absolute -inset-4 rounded-full border border-cyan-400/10 sm:-inset-5" [style.transform]="'scale(' + secondaryScanRingScale() + ')'" [style.opacity]="secondaryScanRingOpacity()"></div>
                <div class="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-xl border-l-[3px] border-t-[3px] border-teal-400 sm:h-6 sm:w-6"></div>
                <div class="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-xl border-r-[3px] border-t-[3px] border-teal-400 sm:h-6 sm:w-6"></div>
                <div class="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-xl border-b-[3px] border-l-[3px] border-teal-400 sm:h-6 sm:w-6"></div>
                <div class="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-xl border-b-[3px] border-r-[3px] border-teal-400 sm:h-6 sm:w-6"></div>
              </div>
            </div>

            <!-- Top Row Overlay: Non-overlapping Scan Status + Live Badge -->
            <div class="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex items-start justify-between gap-2 sm:inset-x-3 sm:top-3">
              <div *ngIf="isCameraReady() && !capturedImage() && faceRegistered()" class="min-w-0 max-w-[190px] flex-1 rounded-lg border border-white/15 bg-slate-950/70 px-2.5 py-1.5 text-white backdrop-blur-md sm:max-w-[215px] sm:px-3 sm:py-1.5">
                <p class="truncate text-[11px] font-bold sm:text-xs">{{ faceStatusMessage() }}</p>
                <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div class="h-full rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 transition-all duration-300" [style.width.%]="scanProgress()"></div>
                </div>
              </div>
              <div *ngIf="!(isCameraReady() && !capturedImage() && faceRegistered())" class="flex-1"></div>

              <div class="flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/65 px-2.5 py-1 backdrop-blur-md">
                <span class="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse sm:h-2 sm:w-2"></span>
                <span class="text-[9px] font-black uppercase tracking-widest text-white sm:text-[10px]">LIVE</span>
              </div>
            </div>

            <!-- Captured Image Preview -->
            <img *ngIf="capturedImage()" [src]="capturedImage()" alt="Captured Attendance Selfie" class="absolute inset-0 h-full w-full object-cover" />

            <!-- Bottom Compact Guide Pill (Doesn't cover face on mobile!) -->
            <div *ngIf="isCameraReady() && !capturedImage()" class="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-10 sm:inset-x-3 sm:bottom-3">
              <div class="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-white backdrop-blur-md sm:px-3 sm:py-2">
                <span class="truncate font-semibold">{{ overlayGuideMessage() }}</span>
                <span class="shrink-0 rounded bg-teal-500/25 px-1.5 py-0.5 text-[10px] font-black text-teal-200">{{ scanProgress() }}%</span>
              </div>
            </div>

            <!-- Face Not Registered Subtle Notice (Non-blocking) -->
            <div *ngIf="isCameraReady() && !faceRegistered() && !cameraFallbackMode()" class="absolute inset-x-2.5 top-11 z-10 sm:inset-x-3 sm:top-12">
              <div class="flex items-center justify-between gap-2 rounded-lg border border-amber-300/40 bg-amber-950/80 px-2.5 py-2 text-white backdrop-blur-md shadow-lg sm:px-3">
                <div class="flex min-w-0 items-center gap-2">
                  <span class="h-2 w-2 shrink-0 rounded-full bg-amber-400"></span>
                  <p class="truncate text-[11px] font-semibold text-amber-100">Face ID not enrolled. Manual punch active.</p>
                </div>
                <button
                  type="button"
                  (click)="openFaceRegistration()"
                  class="shrink-0 rounded bg-amber-400 px-2 py-1 text-[10px] font-black uppercase text-slate-900 transition hover:bg-amber-300"
                >
                  Enroll
                </button>
              </div>
            </div>

            <!-- Processing Overlay -->
            <div *ngIf="isProcessing()" class="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-teal-950/50 backdrop-blur-sm">
              <div class="h-12 w-12 animate-spin rounded-full border-4 border-white/25 border-t-white sm:h-14 sm:w-14"></div>
              <p class="text-xs font-black uppercase tracking-[0.2em] text-white drop-shadow-md sm:text-sm">Recording Punch...</p>
            </div>

            <div *ngIf="successFlash()" class="absolute inset-0 z-20 flex items-center justify-center bg-emerald-500/20 backdrop-blur-[1px]">
              <div class="rounded-full bg-emerald-500/95 p-4 shadow-2xl shadow-emerald-500/30 sm:p-5">
                <svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
            </div>
          </div>

          <!-- Camera Primary Controls -->
          <div class="mt-3 flex flex-col gap-2 sm:flex-row">
            <button
              *ngIf="!capturedImage()"
              type="button"
              (click)="captureAndPunch()"
              [disabled]="isPrimaryActionDisabled()"
              class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-3 text-sm font-black text-white shadow-md shadow-teal-500/20 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
              <span>{{ primaryActionLabel() }}</span>
            </button>

            <button
              *ngIf="!faceRegistered() && !cameraFallbackMode()"
              type="button"
              (click)="openFaceRegistration()"
              class="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-black text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] sm:text-sm"
            >
              Setup Face ID
            </button>

            <button
              *ngIf="capturedImage()"
              type="button"
              (click)="retake()"
              [disabled]="isProcessing()"
              class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm font-black text-slate-700 transition hover:bg-slate-200 active:scale-[0.99] disabled:opacity-50"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              <span>Retake Photo</span>
            </button>
          </div>
        </div>

        <!-- Live Info & Guidance Column -->
        <div class="flex min-w-0 flex-col gap-2.5 lg:col-span-5">
          <div class="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
            <div class="rounded-xl border border-slate-200/80 bg-white p-3">
              <p class="text-[10px] font-black uppercase tracking-widest text-slate-400">Current Time</p>
              <p class="mt-0.5 text-base font-black text-slate-900 sm:text-lg">{{ currentTime }}</p>
            </div>
            <div class="rounded-xl border border-teal-200/80 bg-teal-50/60 p-3">
              <p class="text-[10px] font-black uppercase tracking-widest text-teal-600">Status</p>
              <p class="mt-0.5 text-base font-black uppercase text-teal-800 sm:text-lg">{{ statusBadgeLabel() }}</p>
              <p class="mt-0.5 truncate text-[11px] font-semibold text-teal-700/80">{{ faceRegistrationStatus() }}</p>
            </div>
          </div>

          <div
            class="rounded-xl border p-3"
            [ngClass]="{
              'border-slate-200 bg-slate-50/70': locationStatus() === 'loading',
              'border-emerald-200 bg-emerald-50/80': locationStatus() === 'success',
              'border-rose-200 bg-rose-50/80': locationStatus() === 'error' || locationStatus() === 'outside_geofence'
            }"
          >
            <p
              class="text-[10px] font-black uppercase tracking-widest"
              [ngClass]="{
                'text-slate-400': locationStatus() === 'loading',
                'text-emerald-700': locationStatus() === 'success',
                'text-rose-700': locationStatus() === 'error' || locationStatus() === 'outside_geofence'
              }"
            >Location</p>
            <div class="mt-1 flex items-center gap-2">
              <div *ngIf="locationStatus() === 'loading'" class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600"></div>
              <p
                class="text-xs font-bold leading-snug sm:text-sm"
                [ngClass]="{
                  'text-slate-600': locationStatus() === 'loading',
                  'text-emerald-800': locationStatus() === 'success',
                  'text-rose-800': locationStatus() === 'error' || locationStatus() === 'outside_geofence'
                }"
              >{{ geofenceMessage() }}</p>
            </div>
            <p *ngIf="currentLocation()" class="mt-1 text-[10px] font-bold text-slate-500">
              {{ currentLocation()?.lat | number:'1.4-4' }}, {{ currentLocation()?.lng | number:'1.4-4' }}
            </p>
          </div>

          <div *ngIf="hasCompletedPunch()" class="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <p class="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-700">Attendance Completed</p>
            <p class="mt-1 text-xs font-bold text-emerald-900">Today's Time In and Time Out are already recorded.</p>
          </div>

          <div class="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 p-3">
            <div class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
            </div>
            <div class="min-w-0 space-y-0.5">
              <p class="text-xs font-bold text-amber-900 leading-tight">Proper Positioning</p>
              <p class="text-[11px] leading-4 text-amber-700">{{ instructionMessage() }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Hidden Canvas -->
      <canvas #canvasElement class="hidden"></canvas>
    </div>
  `,
  styles: [],
})
export class AttendancePunchComponent implements OnInit, OnDestroy {
  @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement') canvasElement!: ElementRef<HTMLCanvasElement>;

  @Output() punchSuccess = new EventEmitter<void>();

  private attendanceService = inject(AttendanceService);
  private toastService = inject(ToastService);
  private faceRecognitionService = inject(FaceRecognitionService);
  private authService = inject(AuthService);
  private router = inject(Router);

  isCameraReady = signal<boolean>(false);
  isProcessing = signal<boolean>(false);
  capturedImage = signal<string | null>(null);
  status = signal<'in' | 'out'>('out');
  hasCompletedPunch = signal<boolean>(false);
  locationStatus = signal<'loading' | 'success' | 'error' | 'outside_geofence'>('loading');
  currentLocation = signal<{lat: number, lng: number, address?: string, zoneName?: string} | null>(null);
  geofenceMessage = signal<string>('Detecting location...');
  faceStatusMessage = signal<string>('Preparing face scan...');
  faceRegistrationStatus = signal<string>('Checking face registration...');
  cameraFallbackMode = signal<boolean>(false);
  multiFaceDetected = signal<boolean>(false);
  faceRegistered = signal<boolean>(false);
  successFlash = signal<boolean>(false);
  geofenceEnabled = signal<boolean>(false);
  geofenceRequired = signal<boolean>(false);
  isGeofenceEnforced = computed(() => this.geofenceEnabled() && this.geofenceRequired());
  currentTime = '';
  
  private mediaStream: MediaStream | null = null;
  private timerInterval: any;
  private autoScanSub?: Subscription;
  private autoScanBusy = false;
  private autoPunchTriggered = false;
  private singleFaceStableFrames = 0;
  private isDestroyed = false;
  private flashTimer?: ReturnType<typeof setTimeout>;
  private readonly statusLoaded = signal(false);
  private readonly sessionPunchCompleted = signal(false);
  private lastCheckInAtMs: number | null = null;
  private readonly autoCheckoutCooldownMs = 2 * 60 * 1000;
  private currentUser = this.authService.getStoredUser();

  ngOnInit() {
    this.isDestroyed = false;
    this.sessionPunchCompleted.set(false);
    this.startClock();
    this.loadGeofenceSettings();
    this.initLocation();
    void this.initializeWithStatus();
  }

  private async initializeWithStatus() {
    await this.checkStatus();
    if (this.isDestroyed || this.hasCompletedPunch() || this.sessionPunchCompleted()) {
      return;
    }
    await this.initializeFaceFlow();
  }

  private loadGeofenceSettings() {
    this.attendanceService.getGeoFenceSettings().subscribe({
      next: (settings) => {
        if (settings) {
          this.geofenceEnabled.set(Boolean(settings.geofence_enabled));
          const user = this.currentUser || this.authService.getStoredUser();
          const required = Boolean(
            settings.require_geofence_for_all ||
              (user as any)?.attendance_settings?.geofence_required,
          );
          this.geofenceRequired.set(required);
        }
      },
      error: () => {
        this.geofenceEnabled.set(false);
        this.geofenceRequired.set(false);
      }
    });
  }

  ngOnDestroy() {
    this.isDestroyed = true;
    this.stopAutoScan();
    this.faceRecognitionService.stopCamera();
    this.stopCamera();
    if (this.timerInterval) clearInterval(this.timerInterval);
    if (this.flashTimer) clearTimeout(this.flashTimer);
  }

  private startClock() {
    const updateTime = () => {
      const now = new Date();
      this.currentTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };
    updateTime();
    this.timerInterval = setInterval(updateTime, 1000);
  }

  private async checkStatus(): Promise<void> {
    try {
      const data = await firstValueFrom(this.attendanceService.getTodayAttendance());
      if (this.isDestroyed) return;
      const isWorking = Boolean(data?.is_clocked_in && !data?.is_clocked_out);
      this.status.set(isWorking ? 'in' : 'out');
      this.lastCheckInAtMs = data?.check_in ? new Date(data.check_in).getTime() : null;
      if (data?.is_clocked_out) {
        this.hasCompletedPunch.set(true);
      }
    } catch {
      if (!this.isDestroyed) {
        this.lastCheckInAtMs = null;
      }
    } finally {
      if (!this.isDestroyed) {
        this.statusLoaded.set(true);
      }
    }
  }

  private isAutoCheckoutBlockedByCooldown(): boolean {
    if (this.status() !== 'in' || !this.lastCheckInAtMs || !Number.isFinite(this.lastCheckInAtMs)) {
      return false;
    }
    return Date.now() - this.lastCheckInAtMs < this.autoCheckoutCooldownMs;
  }

  private async initializeFaceFlow() {
    if (this.isDestroyed || this.hasCompletedPunch() || this.sessionPunchCompleted()) {
      return;
    }
    await this.checkFaceRegistration();
    if (this.isDestroyed || this.hasCompletedPunch() || this.sessionPunchCompleted()) {
      return;
    }
    if (!this.faceRegistered()) {
      this.toastService.info('Please register your face first to mark attendance.');
      this.openFaceRegistration();
      return;
    }
    await this.initCamera();
  }

  private async checkFaceRegistration() {
    const employeeId = Number(this.currentUser?.employeeId ?? this.currentUser?.id ?? 0);
    if (!employeeId) {
      this.faceRegistered.set(false);
      this.faceRegistrationStatus.set('Employee context missing');
      return;
    }

    const registered = await firstValueFrom(
      this.faceRecognitionService.hasRegisteredFace(employeeId),
    ).catch(() => false);

    this.faceRegistered.set(Boolean(registered));
    this.faceRegistrationStatus.set(
      registered
        ? 'Face registered and ready for auto attendance'
        : 'Face not registered. Register first to use face attendance',
    );
  }

  private async initCamera() {
    if (this.isDestroyed || this.hasCompletedPunch() || this.sessionPunchCompleted()) {
      return;
    }
    try {
      const video = this.videoElement?.nativeElement;
      if (!video) return;
      await this.faceRecognitionService.primeFaceEngine();
      if (this.isDestroyed || this.hasCompletedPunch() || this.sessionPunchCompleted()) {
        return;
      }
      const ready = await this.faceRecognitionService.startBestAvailableCamera(video);
      if (this.isDestroyed || this.hasCompletedPunch() || this.sessionPunchCompleted()) {
        this.stopCamera();
        return;
      }
      this.isCameraReady.set(ready);
      this.cameraFallbackMode.set(!ready);

      if (!ready) {
        this.faceStatusMessage.set('Camera unavailable. Attendance will continue in fallback mode.');
        this.toastService.info('Camera unavailable. You can still mark attendance without face scan.');
        return;
      }

      if (!this.faceRegistered()) {
        this.faceStatusMessage.set('Face not registered. Please complete face registration first.');
        return;
      }

      if (this.isAutoCheckoutBlockedByCooldown()) {
        this.faceStatusMessage.set('You just marked Time In. Auto Time Out is paused to prevent accidental check-out.');
        return;
      }

      this.startAutoScan();
    } catch (error) {
      console.error('Camera init error:', error);
      this.cameraFallbackMode.set(true);
      this.faceStatusMessage.set('Camera unavailable. Attendance will continue in fallback mode.');
      this.toastService.error(
        error instanceof Error ? error.message : 'Could not access camera. Please check permissions.',
      );
    }
  }

  private stopCamera() {
    this.faceRecognitionService.stopCamera();
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    if (this.videoElement?.nativeElement) {
      this.videoElement.nativeElement.srcObject = null;
    }
  }

  private startAutoScan() {
    this.stopAutoScan();
    if (
      this.isDestroyed ||
      this.hasCompletedPunch() ||
      this.sessionPunchCompleted() ||
      !this.statusLoaded() ||
      this.isAutoCheckoutBlockedByCooldown()
    ) {
      return;
    }
    this.autoPunchTriggered = false;
    this.singleFaceStableFrames = 0;
    this.multiFaceDetected.set(false);
    this.faceStatusMessage.set('Camera ready. Looking for exactly one face...');
    void this.runAutoScanTick();
    this.autoScanSub = interval(700).subscribe(() => {
      void this.runAutoScanTick();
    });
  }

  private stopAutoScan() {
    this.autoScanSub?.unsubscribe();
    this.autoScanSub = undefined;
    this.autoScanBusy = false;
    this.autoPunchTriggered = false;
    this.singleFaceStableFrames = 0;
  }

  private async runAutoScanTick() {
    if (
      this.isDestroyed ||
      this.hasCompletedPunch() ||
      this.sessionPunchCompleted() ||
      !this.statusLoaded() ||
      this.isAutoCheckoutBlockedByCooldown() ||
      !this.isCameraReady() ||
      this.isProcessing() ||
      this.autoScanBusy ||
      this.autoPunchTriggered ||
      this.cameraFallbackMode() ||
      !this.faceRegistered()
    ) {
      return;
    }

    const video = this.videoElement?.nativeElement;
    if (!video || !video.videoWidth) {
      return;
    }

    this.autoScanBusy = true;
    try {
      const frameSummary = await firstValueFrom(
        this.faceRecognitionService.getLiveFaceFrameSummary(video),
      );

      if (frameSummary.status === 'multiple_faces') {
        this.singleFaceStableFrames = 0;
        this.multiFaceDetected.set(true);
        this.faceStatusMessage.set('Multiple faces detected. Keep only one face in frame.');
        return;
      }

      this.multiFaceDetected.set(false);

      if (frameSummary.status === 'no_face') {
        this.singleFaceStableFrames = 0;
        this.faceStatusMessage.set('No face detected. Please align your face inside the guide.');
        return;
      }

      this.singleFaceStableFrames += 1;
      if (this.singleFaceStableFrames < 3) {
        this.faceStatusMessage.set('One face detected. Hold still for confirmation...');
        return;
      }

      this.faceStatusMessage.set('Face confirmed. Verifying and marking attendance...');
      this.autoPunchTriggered = true;
      this.captureAndPunch(true);
    } finally {
      this.autoScanBusy = false;
    }
  }

  private initLocation() {
    if (!navigator.geolocation) {
      this.locationStatus.set(this.isGeofenceEnforced() ? 'error' : 'success');
      this.geofenceMessage.set(this.isGeofenceEnforced() ? 'Geolocation is not supported by your browser.' : 'Location optional');
      return;
    }

    this.locationStatus.set('loading');
    this.geofenceMessage.set('Detecting location...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        
        this.attendanceService.validateLocation(lat, lng).subscribe({
          next: (res) => {
            this.currentLocation.set({ lat, lng, address: '', zoneName: res.zone?.name });
            if (res.valid) {
              this.locationStatus.set('success');
              this.geofenceMessage.set(res.zone?.name ? `Inside Zone: ${res.zone.name}` : 'Location Authorized');
            } else {
              this.locationStatus.set(this.isGeofenceEnforced() ? 'outside_geofence' : 'success');
              this.geofenceMessage.set(this.isGeofenceEnforced() ? 'Outside authorized geofence' : 'Location recorded (Geofence optional)');
            }
          },
          error: () => {
            this.currentLocation.set({ lat, lng });
            this.locationStatus.set(this.isGeofenceEnforced() ? 'error' : 'success');
            this.geofenceMessage.set(this.isGeofenceEnforced() ? 'Geofence could not be verified' : 'Location recorded');
          }
        });
      },
      () => {
        this.locationStatus.set(this.isGeofenceEnforced() ? 'error' : 'success');
        this.geofenceMessage.set(this.isGeofenceEnforced() ? 'Could not access location' : 'Location optional');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  primaryActionLabel(): string {
    if (this.hasCompletedPunch()) return 'SHIFT COMPLETED';
    if (this.cameraFallbackMode()) {
      return this.status() === 'out' ? 'TIME IN NOW' : 'TIME OUT NOW';
    }
    if (!this.faceRegistered()) {
      return this.status() === 'out' ? 'PUNCH TIME IN (SELFIE)' : 'PUNCH TIME OUT (SELFIE)';
    }
    return this.status() === 'out' ? 'AUTO FACE TIME IN' : 'AUTO FACE TIME OUT';
  }

  instructionMessage(): string {
    if (this.hasCompletedPunch()) {
      return 'Your attendance for today is already completed. No further punch is required.';
    }
    if (this.isGeofenceEnforced() && this.locationStatus() === 'outside_geofence') {
      return 'You are outside the assigned geofence. Attendance cannot be marked from this location.';
    }
    if (this.isGeofenceEnforced() && this.locationStatus() === 'error') {
      return 'Location could not be verified. Allow location access and move within your geofence.';
    }
    if (this.cameraFallbackMode()) {
      return 'Camera is unavailable. Using location-based web punch.';
    }
    if (!this.faceRegistered()) {
      return 'Face profile not enrolled for auto-scan. You can record punch with selfie photo.';
    }
    if (this.multiFaceDetected()) {
      return 'Multiple faces detected. Keep only one face inside the frame.';
    }
    return 'Ensure your face is visible within the guide. Auto capture will run when one face is detected.';
  }

  isPrimaryActionDisabled(): boolean {
    if (this.isProcessing() || this.hasCompletedPunch() || this.sessionPunchCompleted() || !this.statusLoaded()) {
      return true;
    }

    if (this.isGeofenceEnforced() && (this.locationStatus() === 'loading' || this.locationStatus() === 'outside_geofence' || this.locationStatus() === 'error')) {
      return true;
    }

    if (this.cameraFallbackMode()) {
      return false;
    }

    if (!this.faceRegistered()) {
      return !this.isCameraReady();
    }

    return !this.isCameraReady();
  }

  cameraStateLabel(): string {
    if (this.cameraFallbackMode()) return 'Fallback Mode';
    if (this.isProcessing()) return 'Processing';
    if (this.isCameraReady()) return 'Camera Ready';
    return 'Preparing Camera';
  }

  cameraStateTone(): string {
    if (this.cameraFallbackMode()) return 'bg-amber-50 text-amber-700';
    if (this.isProcessing()) return 'bg-cyan-50 text-cyan-700';
    if (this.isCameraReady()) return 'bg-emerald-50 text-emerald-700';
    return 'bg-slate-100 text-slate-600';
  }

  scanProgress(): number {
    if (this.cameraFallbackMode() || !this.faceRegistered()) return 0;
    return Math.min(100, Math.round((this.singleFaceStableFrames / 3) * 100));
  }

  scanRingScale(): number {
    return 1 + this.scanProgress() / 200;
  }

  scanRingOpacity(): number {
    return Math.max(0.2, 0.65 - this.scanProgress() / 180);
  }

  secondaryScanRingScale(): number {
    return 1.08 + this.scanProgress() / 160;
  }

  secondaryScanRingOpacity(): number {
    return Math.max(0.08, 0.38 - this.scanProgress() / 220);
  }

  overlayGuideMessage(): string {
    if (this.multiFaceDetected()) return 'Keep only one face visible';
    if (!this.faceRegistered()) return 'Manual selfie punch active';
    if (this.cameraFallbackMode()) return 'Camera fallback active';
    if (this.scanProgress() >= 100) return 'Capture in progress';
    return 'Center face and hold still';
  }

  openFaceRegistration() {
    void this.router.navigate(['/face-registration'], {
      queryParams: { returnUrl: '/dashboard?openPunch=1' },
    });
  }

  statusBadgeLabel(): string {
    if (this.hasCompletedPunch()) return 'Completed';
    return this.status() === 'in' ? 'Working' : 'Offline';
  }

  captureAndPunch(autoTriggered = false) {
    if (
      this.isDestroyed ||
      this.isProcessing() ||
      this.hasCompletedPunch() ||
      this.sessionPunchCompleted() ||
      !this.statusLoaded()
    ) {
      return;
    }
    if (autoTriggered && this.isAutoCheckoutBlockedByCooldown()) {
      this.stopAutoScan();
      this.faceStatusMessage.set('You just marked Time In. Auto Time Out is paused to prevent accidental check-out.');
      return;
    }
    if (!this.faceRegistered()) {
      this.toastService.info('Please register your face first to mark attendance.');
      this.openFaceRegistration();
      return;
    }
    if (this.isGeofenceEnforced() && this.locationStatus() === 'outside_geofence') {
      this.toastService.error('Outside Geofence. Attendance cannot be marked.');
      return;
    }
    if (this.isGeofenceEnforced() && (this.locationStatus() === 'error' || this.locationStatus() === 'loading')) {
      this.toastService.error('Location could not be verified. Please allow location and move within your geofence.');
      return;
    }

    if (this.cameraFallbackMode() || !this.isCameraReady()) {
      this.markAttendanceWithoutCamera();
      return;
    }

    const video = this.videoElement?.nativeElement;
    const canvas = this.canvasElement?.nativeElement;
    if (!video || !canvas) {
      this.markAttendanceWithoutCamera();
      return;
    }

    const context = canvas.getContext('2d');
    if (!context) {
      this.markAttendanceWithoutCamera();
      return;
    }

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    
    // Mirror the captured image so it matches the live feed
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    context.setTransform(1, 0, 0, 1, 0, 0);

    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    this.capturedImage.set(imageData);
    this.isProcessing.set(true);
    this.stopAutoScan();
    this.stopCamera();

    const employeeId = Number(this.currentUser?.employeeId ?? this.currentUser?.id ?? 0);
    const orgId = Number(this.currentUser?.orgId ?? this.currentUser?.organizationId ?? 0);
    const isClockingIn = this.status() === 'out';
    const action = isClockingIn ? 'check_in' : 'check_out';
    const location = this.currentLocation();

    // If face is not registered, mark attendance as selfie punch directly
    if (!this.faceRegistered()) {
      const actionObs = isClockingIn
        ? this.attendanceService.checkIn({ source: 'camera', latitude: location?.lat, longitude: location?.lng, selfieUrl: imageData })
        : this.attendanceService.checkOut({ source: 'camera', latitude: location?.lat, longitude: location?.lng, selfieUrl: imageData });

      actionObs.pipe(finalize(() => this.isProcessing.set(false))).subscribe({
        next: () => this.handleSuccessfulPunch(isClockingIn),
        error: (err) => {
          console.error('Selfie punch failed', err);
          this.toastService.error(
            err?.friendlyMessage || err?.error?.message || 'Failed to record attendance. Please try again.',
          );
          this.retake();
        }
      });
      return;
    }

    // Registered face: verify through biometric AI
    this.faceRecognitionService
      .verifyAndMarkAttendance(employeeId, orgId, imageData, action)
      .pipe(finalize(() => this.isProcessing.set(false)))
      .subscribe({
        next: (res) => {
          if (!res.success) {
            this.toastService.error(res.message || 'Face attendance could not be marked.');
            this.retake();
            return;
          }

          this.handleSuccessfulPunch(action === 'check_in');
        },
        error: (err) => {
          const errMsg = String(err?.friendlyMessage || err?.error?.message || err?.message || '');
          if (/already checked in|already completed|no active check-in|payroll.*locked/i.test(errMsg)) {
            this.toastService.error(errMsg);
            this.sessionPunchCompleted.set(true);
            this.stopAutoScan();
            this.stopCamera();
            return;
          }
          console.error('Punch failed, attempting selfie fallback', err);
          // Gracefully fallback to recording as camera selfie punch
          const fallbackObs = isClockingIn
            ? this.attendanceService.checkIn({ source: 'camera', latitude: location?.lat, longitude: location?.lng, selfieUrl: imageData })
            : this.attendanceService.checkOut({ source: 'camera', latitude: location?.lat, longitude: location?.lng, selfieUrl: imageData });

          fallbackObs.pipe(finalize(() => this.isProcessing.set(false))).subscribe({
            next: () => {
              this.toastService.info('Face match was inconclusive; recorded as selfie attendance.');
              this.handleSuccessfulPunch(isClockingIn);
            },
            error: (fallbackErr) => {
              this.toastService.error(
                fallbackErr?.friendlyMessage || fallbackErr?.error?.message || err?.friendlyMessage || err?.error?.message || 'Failed to record attendance.',
              );
              if (!autoTriggered) {
                this.retake();
              } else {
                this.autoPunchTriggered = false;
                this.singleFaceStableFrames = 0;
                this.capturedImage.set(null);
                this.faceStatusMessage.set('Auto scan retrying after failed face verification.');
              }
            }
          });
        }
      });
  }

  private markAttendanceWithoutCamera() {
    if (
      this.isDestroyed ||
      this.isProcessing() ||
      this.hasCompletedPunch() ||
      this.sessionPunchCompleted() ||
      !this.statusLoaded()
    ) {
      return;
    }
    this.stopAutoScan();
    if (this.isGeofenceEnforced() && this.locationStatus() !== 'success') {
      this.toastService.error(
        this.locationStatus() === 'outside_geofence'
          ? 'Outside Geofence. Attendance cannot be marked.'
          : 'Location could not be verified. Please allow location and move within your geofence.',
      );
      return;
    }

    this.isProcessing.set(true);
    const isClockingIn = this.status() === 'out';
    const location = this.currentLocation();

    const actionObs = isClockingIn
      ? this.attendanceService.checkIn({ source: 'web', latitude: location?.lat, longitude: location?.lng })
      : this.attendanceService.checkOut({ source: 'web', latitude: location?.lat, longitude: location?.lng });

    actionObs.pipe(finalize(() => this.isProcessing.set(false))).subscribe({
      next: () => this.handleSuccessfulPunch(isClockingIn),
      error: (err) => {
        console.error('Fallback punch failed', err);
        this.toastService.error('Failed to record attendance. Please try again.');
      },
    });
  }

  private handleSuccessfulPunch(isClockingIn: boolean) {
    this.stopAutoScan();
    this.stopCamera();
    this.sessionPunchCompleted.set(true);
    this.toastService.success(`Successfully recorded ${isClockingIn ? 'Time In' : 'Time Out'}!`);
    this.successFlash.set(true);
    this.status.set(isClockingIn ? 'in' : 'out');
    if (isClockingIn) {
      this.lastCheckInAtMs = Date.now();
    } else {
      this.hasCompletedPunch.set(true);
    }
    this.punchSuccess.emit();
    this.faceStatusMessage.set(
      isClockingIn
        ? 'Attendance marked. Your Time In has been recorded.'
        : 'Attendance marked. Your Time Out has been recorded.',
    );
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      if (!this.isDestroyed) {
        this.successFlash.set(false);
      }
    }, 1400);
  }

  retake() {
    if (this.isDestroyed || this.hasCompletedPunch() || this.sessionPunchCompleted()) {
      return;
    }
    this.capturedImage.set(null);
    this.successFlash.set(false);
    this.singleFaceStableFrames = 0;
    void this.initCamera();
    if (!this.cameraFallbackMode() && this.faceRegistered() && !this.isAutoCheckoutBlockedByCooldown()) {
      this.autoPunchTriggered = false;
      this.faceStatusMessage.set('Looking for exactly one face...');
    }
  }
}
