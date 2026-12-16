import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, interval } from 'rxjs';
import { AttendanceService, GeoFenceZone } from '../../../core/services/attendance.service';
import {
  LocationRecord,
  TeamTrackingEntry,
  TrackingService,
} from '../../../core/services/tracking.service';
import { ToastService } from '../../../core/services/toast.service';
import { GeofenceMapService } from '../../settings/attendance/geo-fence/geofence-map.service';

type StatusFilter = 'all' | 'working' | 'on_break' | 'clocked_out' | 'offline';

@Component({
  selector: 'app-employee-tracking',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [
    `
      :host {
        display: block;
      }
      .tracking-map-host {
        min-height: 360px;
      }
      .custom-scrollbar::-webkit-scrollbar {
        width: 6px;
        height: 6px;
      }
      .custom-scrollbar::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 9999px;
      }
    `,
  ],
  template: `
    <div class="space-y-4">
      <!-- Top Header & Controls -->
      <div class="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2.5">
            <h2 class="text-base font-bold text-slate-900">Employee Live GPS & Route Tracking</h2>
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
              [class]="liveTrackingActive() ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'"
            >
              <span
                class="w-2 h-2 rounded-full"
                [class]="liveTrackingActive() ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'"
              ></span>
              {{ liveTrackingActive() ? 'Live Pulse On' : 'Auto-Refresh 30s' }}
            </span>
          </div>
          <p class="text-xs text-slate-500 mt-0.5">
            Real-time OpenStreetMap team locations, geofence compliance, and daily movement routes
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <input
            type="date"
            [ngModel]="selectedDate()"
            (ngModelChange)="onDateChange($event)"
            [max]="todayIso"
            class="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />

          <button
            type="button"
            (click)="toggleZones()"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors"
            [class]="showZones() ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'"
          >
            {{ showZones() ? 'Hide Zones' : 'Show Zones' }} ({{ zones().length }})
          </button>

          <button
            type="button"
            (click)="fitMapToTeam()"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Fit Map
          </button>

          <button
            type="button"
            (click)="shareMyLocation()"
            [disabled]="sharingGps()"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors inline-flex items-center gap-1.5"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            {{ sharingGps() ? 'Locating...' : 'Share My GPS' }}
          </button>

          <button
            type="button"
            (click)="toggleLiveTracking()"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors"
            [class]="liveTrackingActive() ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'"
          >
            {{ liveTrackingActive() ? 'Stop Auto-Pulse' : 'Start Auto-Pulse' }}
          </button>

          <button
            type="button"
            (click)="refreshAll()"
            [disabled]="loading()"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            {{ loading() ? 'Refreshing...' : 'Refresh' }}
          </button>
        </div>
      </div>

      <!-- KPI Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Visible Staff</p>
          <p class="text-xl font-bold text-slate-900 mt-1">{{ team().length }}</p>
        </div>
        <div class="bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">Working / On Break</p>
          <p class="text-xl font-bold text-emerald-700 mt-1">{{ activeCount() }}</p>
        </div>
        <div class="bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">GPS Located</p>
          <p class="text-xl font-bold text-indigo-700 mt-1">{{ locatedCount() }}</p>
        </div>
        <div class="bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-sky-600">Inside Geofence</p>
          <p class="text-xl font-bold text-sky-700 mt-1">{{ geofencedCount() }}</p>
        </div>
      </div>

      <!-- Main Workspace -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <!-- Left Sidebar: Team List -->
        <div class="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-lg shadow-sm flex flex-col overflow-hidden h-[560px]">
          <div class="p-3 border-b border-slate-100 bg-slate-50/70 space-y-2.5">
            <div class="relative">
              <input
                type="text"
                [ngModel]="searchQuery()"
                (ngModelChange)="searchQuery.set($event)"
                placeholder="Search name, dept, code..."
                class="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
              />
              <svg class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </div>

            <div class="flex flex-wrap gap-1">
              <button
                *ngFor="let tab of statusTabs"
                type="button"
                (click)="statusFilter.set(tab.key)"
                class="px-2 py-1 rounded text-[11px] font-semibold transition-colors"
                [class]="statusFilter() === tab.key ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>

          <div class="flex-1 overflow-y-auto custom-scrollbar divide-y divide-slate-100">
            <div
              *ngFor="let emp of filteredTeam()"
              (click)="selectEmployee(emp)"
              class="p-3 cursor-pointer hover:bg-slate-50 transition-colors flex items-start gap-3"
              [class.bg-indigo-50]="selectedEmployee()?.employeeId === emp.employeeId"
              [class.border-l-4]="selectedEmployee()?.employeeId === emp.employeeId"
              [class.border-indigo-600]="selectedEmployee()?.employeeId === emp.employeeId"
            >
              <div class="relative shrink-0 mt-0.5">
                <div class="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-600 uppercase overflow-hidden">
                  <img *ngIf="emp.avatar" [src]="emp.avatar" alt="" class="w-full h-full object-cover" />
                  <span *ngIf="!emp.avatar">{{ getInitials(emp) }}</span>
                </div>
                <span
                  class="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white"
                  [ngClass]="statusDotClass(emp.status)"
                ></span>
              </div>

              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-xs font-bold text-slate-900 truncate">{{ emp.fullName }}</p>
                  <span
                    class="px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0"
                    [ngClass]="statusBadgeClass(emp.status)"
                  >
                    {{ statusLabel(emp.status) }}
                  </span>
                </div>

                <p class="text-[11px] text-slate-500 truncate mt-0.5">
                  {{ emp.department || emp.designation || emp.employeeCode || 'Team Member' }}
                </p>

                <div class="flex items-center justify-between gap-2 mt-1.5 text-[10px]">
                  <span *ngIf="hasCoordinates(emp)" class="text-indigo-600 font-medium truncate">
                    {{ emp.address || formatCoords(emp.latitude!, emp.longitude!) }}
                  </span>
                  <span *ngIf="!hasCoordinates(emp)" class="text-slate-400 italic">
                    No GPS coordinates
                  </span>
                  <span *ngIf="emp.lastPingAt" class="text-slate-400 shrink-0">
                    {{ formatTime(emp.lastPingAt) }}
                  </span>
                </div>

                <div *ngIf="emp.geofence" class="mt-1">
                  <span
                    class="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium"
                    [class]="emp.geofence.insideGeofence ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'"
                  >
                    {{ emp.geofence.insideGeofence ? 'Inside' : 'Outside' }} {{ emp.geofence.zoneName }} ({{ formatDistance(emp.geofence.distanceMeters) }})
                  </span>
                </div>
              </div>
            </div>

            <div *ngIf="filteredTeam().length === 0 && !loading()" class="p-8 text-center text-slate-400">
              <p class="text-xs font-semibold text-slate-500">No employees match the selected filters</p>
              <p class="text-[11px] mt-1">Try switching status filter to "All" or clearing search.</p>
            </div>
          </div>
        </div>

        <!-- Right Area: Real Leaflet Map + Selected Employee Telemetry -->
        <div class="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
          <div class="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden flex flex-col">
            <!-- Selected Banner -->
            <div class="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
              <div *ngIf="selectedEmployee() as emp; else mapOverviewBanner" class="flex items-center gap-3 min-w-0">
                <div class="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold uppercase shrink-0">
                  {{ getInitials(emp) }}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <h3 class="text-sm font-bold text-slate-900 truncate">{{ emp.fullName }}</h3>
                    <span class="px-2 py-0.5 rounded text-[10px] font-semibold" [ngClass]="statusBadgeClass(emp.status)">
                      {{ statusLabel(emp.status) }}
                    </span>
                  </div>
                  <p class="text-[11px] text-slate-500 truncate">
                    Check-In: {{ emp.checkIn ? formatTime(emp.checkIn) : '—' }}
                    <span class="mx-1.5">•</span>
                    Check-Out: {{ emp.checkOut ? formatTime(emp.checkOut) : 'Active' }}
                    <span class="mx-1.5">•</span>
                    Route Points: {{ routeHistory().length }}
                  </p>
                </div>
              </div>
              <ng-template #mapOverviewBanner>
                <div>
                  <h3 class="text-sm font-bold text-slate-900">Organization Live Map</h3>
                  <p class="text-[11px] text-slate-500">Select any employee from the directory or click a marker to inspect their route trail.</p>
                </div>
              </ng-template>

              <div class="flex items-center gap-3 text-[11px] text-slate-600">
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Working</span>
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Break</span>
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-slate-500"></span> Clocked Out</span>
              </div>
            </div>

            <!-- Interactive Map Container -->
            <div class="relative w-full h-[380px] bg-slate-100">
              <div #mapContainer class="tracking-map-host w-full h-full z-0"></div>

              <div
                *ngIf="selectedEmployee() && !hasCoordinates(selectedEmployee()!) && routeHistory().length === 0"
                class="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-md z-[400] bg-white/95 backdrop-blur border border-amber-200 rounded-lg px-3.5 py-2.5 shadow-md text-xs text-slate-700"
              >
                <p class="font-semibold text-amber-800">No GPS coordinates recorded for {{ selectedEmployee()?.fullName }}</p>
                <p class="text-[11px] text-slate-500 mt-0.5">
                  Coordinates appear automatically on check-in/check-out with location enabled, or when the employee clicks "Share My GPS".
                </p>
              </div>
            </div>
          </div>

          <!-- Selected Employee Route Timeline -->
          <div class="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
            <div class="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <h4 class="text-xs font-bold text-slate-800 uppercase tracking-wider">
                {{ selectedEmployee() ? selectedEmployee()!.fullName + ' — Route Timeline (' + selectedDate() + ')' : 'Route Timeline' }}
              </h4>
              <span *ngIf="historyLoading()" class="text-[11px] text-indigo-600 font-medium">Loading waypoints...</span>
            </div>

            <div *ngIf="routeHistory().length > 0; else emptyHistory" class="max-h-[130px] overflow-y-auto custom-scrollbar divide-y divide-slate-100">
              <div
                *ngFor="let pt of routeHistory(); let i = index"
                (click)="focusWaypoint(pt)"
                class="px-4 py-2 hover:bg-slate-50 cursor-pointer flex items-center justify-between gap-4 text-xs"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-5 h-5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                    {{ routeHistory().length - i }}
                  </span>
                  <div class="min-w-0">
                    <p class="font-semibold text-slate-800 truncate">
                      {{ pt.address || formatCoords(pt.latitude, pt.longitude) }}
                    </p>
                    <p class="text-[10px] text-slate-500">
                      Source: {{ pt.source || 'gps' }}
                      <span *ngIf="pt.accuracy"> • Accuracy ±{{ pt.accuracy }}m</span>
                    </p>
                  </div>
                </div>
                <span class="text-[11px] font-medium text-slate-500 shrink-0">{{ formatTime(pt.capturedAt) }}</span>
              </div>
            </div>

            <ng-template #emptyHistory>
              <div class="px-4 py-4 text-center text-xs text-slate-400">
                {{ selectedEmployee() ? 'No route waypoints found for this employee on ' + selectedDate() + '.' : 'Select an employee to inspect their GPS waypoints.' }}
              </div>
            </ng-template>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class EmployeeTrackingComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainer?: ElementRef<HTMLElement>;

  private trackingService = inject(TrackingService);
  private attendanceService = inject(AttendanceService);
  private geofenceMap = inject(GeofenceMapService);
  private toast = inject(ToastService);

  readonly todayIso = new Date().toISOString().slice(0, 10);

  readonly statusTabs: Array<{ key: StatusFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'working', label: 'Working' },
    { key: 'on_break', label: 'Break' },
    { key: 'clocked_out', label: 'Out' },
    { key: 'offline', label: 'Offline' },
  ];

  team = signal<TeamTrackingEntry[]>([]);
  zones = signal<GeoFenceZone[]>([]);
  selectedEmployee = signal<TeamTrackingEntry | null>(null);
  routeHistory = signal<LocationRecord[]>([]);

  searchQuery = signal<string>('');
  statusFilter = signal<StatusFilter>('all');
  selectedDate = signal<string>(this.todayIso);
  showZones = signal<boolean>(true);
  loading = signal<boolean>(false);
  historyLoading = signal<boolean>(false);
  sharingGps = signal<boolean>(false);
  liveTrackingActive = signal<boolean>(this.trackingService.isLiveTrackingActive());

  filteredTeam = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const filter = this.statusFilter();

    return this.team().filter((emp) => {
      if (filter !== 'all' && emp.status !== filter) {
        return false;
      }
      if (!query) return true;
      const haystack = `${emp.fullName} ${emp.employeeCode || ''} ${emp.department || ''} ${emp.designation || ''} ${emp.email || ''} ${emp.address || ''}`.toLowerCase();
      return haystack.includes(query);
    });
  });

  activeCount = computed(() => this.team().filter((e) => e.status === 'working' || e.status === 'on_break').length);
  locatedCount = computed(() => this.team().filter((e) => this.hasCoordinates(e)).length);
  geofencedCount = computed(() => this.team().filter((e) => e.geofence?.insideGeofence).length);

  private L: any = null;
  private map: any = null;
  private zoneLayer: any = null;
  private markerLayer: any = null;
  private routeLayer: any = null;
  private refreshSub: Subscription | null = null;
  private destroyed = false;

  ngOnInit(): void {
    this.loadZones();
    this.refreshAll();

    this.refreshSub = interval(30000).subscribe(() => {
      if (this.selectedDate() === this.todayIso) {
        this.loadTeam(false);
      }
    });
  }

  async ngAfterViewInit(): Promise<void> {
    await this.initMap();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.refreshSub?.unsubscribe();
    if (this.trackingService.isLiveTrackingActive()) {
      this.trackingService.stopLiveTracking();
    }
    if (this.map) {
      try {
        this.map.remove();
      } catch {
        // ignore cleanup errors in tests/SSR
      }
      this.map = null;
    }
  }

  private async initMap(): Promise<void> {
    if (this.destroyed || typeof window === 'undefined' || !this.mapContainer?.nativeElement || this.map) {
      return;
    }

    try {
      const L = await this.geofenceMap.loadLeaflet();
      if (this.destroyed || !this.mapContainer?.nativeElement) return;
      this.L = L;

      this.map = L.map(this.mapContainer.nativeElement, {
        center: [22.9734, 78.6569],
        zoom: 5,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(this.map);

      this.zoneLayer = L.layerGroup().addTo(this.map);
      this.routeLayer = L.layerGroup().addTo(this.map);
      this.markerLayer = L.layerGroup().addTo(this.map);

      setTimeout(() => this.map?.invalidateSize(), 120);
      this.renderZones();
      this.renderMarkers();
      this.renderRoutePolyline();
      this.fitMapToTeam();
    } catch (err) {
      console.error('Failed to initialize Employee Tracking Leaflet map:', err);
    }
  }

  refreshAll(): void {
    this.loadTeam(true);
    const current = this.selectedEmployee();
    if (current) {
      this.loadEmployeeHistory(current.employeeId);
    }
  }

  onDateChange(date: string): void {
    this.selectedDate.set(date || this.todayIso);
    this.refreshAll();
  }

  toggleZones(): void {
    this.showZones.update((v) => !v);
    this.renderZones();
  }

  loadZones(): void {
    this.attendanceService.getGeoFenceZones().subscribe({
      next: (zones) => {
        this.zones.set(zones || []);
        this.renderZones();
      },
      error: () => {
        this.zones.set([]);
      },
    });
  }

  loadTeam(showSpinner = true): void {
    if (showSpinner) this.loading.set(true);

    this.trackingService.getTeamLocations(this.selectedDate()).subscribe({
      next: (entries) => {
        this.team.set(entries);
        this.loading.set(false);

        const prevSelected = this.selectedEmployee();
        if (prevSelected) {
          const updated = entries.find((e) => e.employeeId === prevSelected.employeeId) || null;
          this.selectedEmployee.set(updated);
          if (updated) {
            this.loadEmployeeHistory(updated.employeeId);
          }
        } else if (entries.length > 0) {
          const firstWithCoords = entries.find((e) => this.hasCoordinates(e)) || entries[0];
          this.selectEmployee(firstWithCoords);
        }

        this.renderMarkers();
        if (!prevSelected) {
          this.fitMapToTeam();
        }
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('Failed to load employee tracking data.');
      },
    });
  }

  selectEmployee(emp: TeamTrackingEntry): void {
    this.selectedEmployee.set(emp);
    this.renderMarkers();
    this.loadEmployeeHistory(emp.employeeId);

    if (this.map && this.hasCoordinates(emp)) {
      this.map.setView([emp.latitude!, emp.longitude!], Math.max(this.map.getZoom() || 14, 15), {
        animate: true,
      });
    }
  }

  private loadEmployeeHistory(employeeId: number): void {
    this.historyLoading.set(true);
    this.trackingService
      .getLocationHistory(undefined, undefined, employeeId, this.selectedDate())
      .subscribe({
        next: (points) => {
          this.routeHistory.set(points || []);
          this.historyLoading.set(false);
          this.renderRoutePolyline();
        },
        error: () => {
          this.routeHistory.set([]);
          this.historyLoading.set(false);
          this.renderRoutePolyline();
        },
      });
  }

  shareMyLocation(): void {
    this.sharingGps.set(true);
    this.trackingService.shareCurrentLocation(undefined, 'manual_gps').subscribe({
      next: (record) => {
        this.sharingGps.set(false);
        const zoneNote = record.geofence
          ? record.geofence.insideGeofence
            ? ` (Inside ${record.geofence.zoneName})`
            : ` (${this.formatDistance(record.geofence.distanceMeters)} from ${record.geofence.zoneName})`
          : '';
        this.toast.success(`GPS location shared${zoneNote}`);
        this.refreshAll();
      },
      error: (err: any) => {
        this.sharingGps.set(false);
        this.toast.error(err?.message || 'Unable to capture your GPS position.');
      },
    });
  }

  toggleLiveTracking(): void {
    if (this.trackingService.isLiveTrackingActive()) {
      this.trackingService.stopLiveTracking();
      this.liveTrackingActive.set(false);
      this.toast.info('Live GPS auto-pulse stopped.');
      return;
    }

    this.liveTrackingActive.set(true);
    this.shareMyLocation();
    this.trackingService.startLiveTracking(
      60000,
      () => {
        if (this.selectedDate() === this.todayIso) {
          this.loadTeam(false);
        }
      },
      (err: any) => {
        this.trackingService.stopLiveTracking();
        this.liveTrackingActive.set(false);
        this.toast.error(err?.message || 'Live GPS pulse stopped due to location error.');
      }
    );
    this.toast.success('Live GPS auto-pulse started (every 60s).');
  }

  fitMapToTeam(): void {
    if (!this.map || !this.L) return;

    const coords: Array<[number, number]> = [];
    for (const emp of this.team()) {
      if (this.hasCoordinates(emp)) {
        coords.push([emp.latitude!, emp.longitude!]);
      }
    }
    if (this.showZones()) {
      for (const z of this.zones()) {
        if (Number.isFinite(z.center_lat) && Number.isFinite(z.center_lng)) {
          coords.push([z.center_lat, z.center_lng]);
        }
      }
    }

    if (coords.length === 0) return;
    if (coords.length === 1) {
      this.map.setView(coords[0], 15, { animate: true });
      return;
    }

    const bounds = this.L.latLngBounds(coords);
    this.map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
  }

  focusWaypoint(pt: LocationRecord): void {
    if (!this.map || !Number.isFinite(pt.latitude) || !Number.isFinite(pt.longitude)) return;
    this.map.setView([pt.latitude, pt.longitude], 16, { animate: true });
  }

  private renderZones(): void {
    if (!this.zoneLayer || !this.L) return;
    this.zoneLayer.clearLayers();
    if (!this.showZones()) return;

    for (const z of this.zones()) {
      if (!z.is_active || !Number.isFinite(z.center_lat) || !Number.isFinite(z.center_lng)) continue;
      this.L.circle([z.center_lat, z.center_lng], {
        radius: z.radius_meters || 100,
        color: '#4f46e5',
        weight: 1.5,
        fillColor: '#6366f1',
        fillOpacity: 0.12,
      })
        .bindTooltip(`${z.name} (${z.radius_meters}m)`, { direction: 'top' })
        .addTo(this.zoneLayer);
    }
  }

  private renderMarkers(): void {
    if (!this.markerLayer || !this.L) return;
    this.markerLayer.clearLayers();

    const selectedId = this.selectedEmployee()?.employeeId;

    for (const emp of this.filteredTeam()) {
      if (!this.hasCoordinates(emp)) continue;

      const isSelected = emp.employeeId === selectedId;
      const color = this.statusHexColor(emp.status);

      const marker = this.L.circleMarker([emp.latitude!, emp.longitude!], {
        radius: isSelected ? 11 : 8,
        color: isSelected ? '#1e1b4b' : '#ffffff',
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      const popupLines = [
        `<div style="min-width:160px;font-family:sans-serif">`,
        `<div style="font-weight:700;font-size:13px;color:#0f172a">${this.escapeHtml(emp.fullName)}</div>`,
        `<div style="font-size:11px;color:#475569;margin-top:2px">${this.escapeHtml(this.statusLabel(emp.status))}${emp.department ? ' • ' + this.escapeHtml(emp.department) : ''}</div>`,
        emp.address ? `<div style="font-size:11px;color:#334155;margin-top:4px">${this.escapeHtml(emp.address)}</div>` : '',
        emp.geofence ? `<div style="font-size:11px;margin-top:4px;color:${emp.geofence.insideGeofence ? '#047857' : '#b45309'}">${emp.geofence.insideGeofence ? 'Inside' : 'Outside'} ${this.escapeHtml(emp.geofence.zoneName)} (${this.formatDistance(emp.geofence.distanceMeters)})</div>` : '',
        emp.lastPingAt ? `<div style="font-size:10px;color:#64748b;margin-top:4px">Last update: ${this.formatTime(emp.lastPingAt)}</div>` : '',
        `</div>`,
      ].join('');

      marker.bindPopup(popupLines);
      marker.on('click', () => this.selectEmployee(emp));
      marker.addTo(this.markerLayer);

      if (isSelected) {
        marker.bringToFront();
      }
    }
  }

  private renderRoutePolyline(): void {
    if (!this.routeLayer || !this.L) return;
    this.routeLayer.clearLayers();

    const ordered = [...this.routeHistory()]
      .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
      .sort((a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime());

    if (ordered.length === 0) return;

    if (ordered.length >= 2) {
      const latLngs = ordered.map((p) => [p.latitude, p.longitude]);
      this.L.polyline(latLngs, {
        color: '#4f46e5',
        weight: 3,
        opacity: 0.75,
        dashArray: '6, 6',
      }).addTo(this.routeLayer);
    }

    for (let i = 0; i < ordered.length; i++) {
      const pt = ordered[i];
      this.L.circleMarker([pt.latitude, pt.longitude], {
        radius: 4.5,
        color: '#4f46e5',
        weight: 1.5,
        fillColor: '#ffffff',
        fillOpacity: 1,
      })
        .bindTooltip(`#${i + 1} • ${this.formatTime(pt.capturedAt)} (${pt.source || 'gps'})`)
        .addTo(this.routeLayer);
    }
  }

  hasCoordinates(emp: TeamTrackingEntry | null): boolean {
    return Boolean(
      emp &&
        emp.latitude !== null &&
        emp.longitude !== null &&
        Number.isFinite(emp.latitude) &&
        Number.isFinite(emp.longitude)
    );
  }

  getInitials(emp: TeamTrackingEntry): string {
    return `${emp.firstName?.charAt(0) || ''}${emp.lastName?.charAt(0) || ''}`.trim() || 'E';
  }

  statusLabel(status: TeamTrackingEntry['status']): string {
    switch (status) {
      case 'working':
        return 'Working';
      case 'on_break':
        return 'On Break';
      case 'clocked_out':
        return 'Clocked Out';
      default:
        return 'Offline';
    }
  }

  statusDotClass(status: TeamTrackingEntry['status']): string {
    switch (status) {
      case 'working':
        return 'bg-emerald-500';
      case 'on_break':
        return 'bg-amber-500';
      case 'clocked_out':
        return 'bg-slate-400';
      default:
        return 'bg-rose-400';
    }
  }

  statusBadgeClass(status: TeamTrackingEntry['status']): string {
    switch (status) {
      case 'working':
        return 'bg-emerald-50 text-emerald-700';
      case 'on_break':
        return 'bg-amber-50 text-amber-700';
      case 'clocked_out':
        return 'bg-slate-100 text-slate-600';
      default:
        return 'bg-rose-50 text-rose-600';
    }
  }

  private statusHexColor(status: TeamTrackingEntry['status']): string {
    switch (status) {
      case 'working':
        return '#10b981';
      case 'on_break':
        return '#f59e0b';
      case 'clocked_out':
        return '#64748b';
      default:
        return '#f43f5e';
    }
  }

  formatCoords(lat: number, lng: number): string {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }

  formatDistance(meters: number): string {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    }
    return `${Math.round(meters)} m`;
  }

  formatTime(iso: string): string {
    if (!iso) return '—';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  private escapeHtml(value: string): string {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
