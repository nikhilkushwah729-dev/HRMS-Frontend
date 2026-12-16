import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, Subscription, catchError, from, interval, map, of, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AttendanceService, AttendanceRecord } from './attendance.service';
import { GeofenceMapService } from '../../features/settings/attendance/geo-fence/geofence-map.service';

export interface GeofenceMatchInfo {
    zoneId: number;
    zoneName: string;
    insideGeofence: boolean;
    distanceMeters: number;
    radiusMeters?: number;
}

export interface LocationRecord {
    id: number;
    employeeId: number;
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    speed?: number | null;
    address?: string | null;
    source?: string;
    activityStatus?: string;
    capturedAt: string;
    geofence?: GeofenceMatchInfo | null;
}

export interface TeamTrackingEntry {
    employeeId: number;
    employeeCode?: string | null;
    firstName: string;
    lastName: string;
    fullName: string;
    email?: string | null;
    avatar?: string | null;
    department?: string | null;
    designation?: string | null;
    status: 'working' | 'on_break' | 'clocked_out' | 'offline';
    attendanceStatus?: string;
    checkIn?: string | null;
    checkOut?: string | null;
    workHours?: number;
    source?: string | null;
    latitude: number | null;
    longitude: number | null;
    address?: string | null;
    accuracy?: number | null;
    speed?: number | null;
    lastPingAt?: string | null;
    pingCount: number;
    locationSource?: 'live_gps' | 'check_out' | 'check_in' | null;
    geofence?: GeofenceMatchInfo | null;
}

@Injectable({
    providedIn: 'root'
})
export class TrackingService {
    private http = inject(HttpClient);
    private attendanceService = inject(AttendanceService);
    private geofenceMap = inject(GeofenceMapService);
    private liveSub: Subscription | null = null;

    private get apiUrl(): string {
        return `${environment.apiUrl}/tracking`;
    }

    private normalizeRecord(raw: any): LocationRecord {
        return {
            id: Number(raw?.id ?? 0),
            employeeId: Number(raw?.employeeId ?? raw?.employee_id ?? 0),
            latitude: Number(raw?.latitude ?? 0),
            longitude: Number(raw?.longitude ?? 0),
            accuracy: raw?.accuracy !== undefined && raw?.accuracy !== null ? Number(raw.accuracy) : null,
            speed: raw?.speed !== undefined && raw?.speed !== null ? Number(raw.speed) : null,
            address: raw?.address ?? null,
            source: raw?.source ?? 'gps',
            activityStatus: raw?.activityStatus ?? raw?.activity_status ?? 'working',
            capturedAt: String(raw?.capturedAt ?? raw?.captured_at ?? new Date().toISOString()),
            geofence: raw?.geofence ?? null,
        };
    }

    private normalizeTeamEntry(raw: any): TeamTrackingEntry {
        const firstName = String(raw?.firstName ?? raw?.first_name ?? '');
        const lastName = String(raw?.lastName ?? raw?.last_name ?? '');
        const fullName = String(raw?.fullName ?? raw?.full_name ?? `${firstName} ${lastName}`.trim()) || 'Employee';
        const lat = raw?.latitude !== undefined && raw?.latitude !== null ? Number(raw.latitude) : null;
        const lng = raw?.longitude !== undefined && raw?.longitude !== null ? Number(raw.longitude) : null;

        return {
            employeeId: Number(raw?.employeeId ?? raw?.employee_id ?? 0),
            employeeCode: raw?.employeeCode ?? raw?.employee_code ?? null,
            firstName,
            lastName,
            fullName,
            email: raw?.email ?? null,
            avatar: raw?.avatar ?? null,
            department: raw?.department ?? null,
            designation: raw?.designation ?? null,
            status: (raw?.status ?? 'offline') as TeamTrackingEntry['status'],
            attendanceStatus: raw?.attendanceStatus ?? raw?.attendance_status ?? 'absent',
            checkIn: raw?.checkIn ?? raw?.check_in ?? null,
            checkOut: raw?.checkOut ?? raw?.check_out ?? null,
            workHours: Number(raw?.workHours ?? raw?.work_hours ?? 0),
            source: raw?.source ?? null,
            latitude: lat !== null && Number.isFinite(lat) ? lat : null,
            longitude: lng !== null && Number.isFinite(lng) ? lng : null,
            address: raw?.address ?? null,
            accuracy: raw?.accuracy !== undefined && raw?.accuracy !== null ? Number(raw.accuracy) : null,
            speed: raw?.speed !== undefined && raw?.speed !== null ? Number(raw.speed) : null,
            lastPingAt: raw?.lastPingAt ?? raw?.last_ping_at ?? null,
            pingCount: Number(raw?.pingCount ?? raw?.ping_count ?? (lat !== null ? 1 : 0)),
            locationSource: raw?.locationSource ?? raw?.location_source ?? null,
            geofence: raw?.geofence ?? null,
        };
    }

    /**
     * Request real coordinates from the browser's Geolocation API.
     */
    captureBrowserCoordinates(timeoutMs = 10000): Promise<{
        latitude: number;
        longitude: number;
        accuracy?: number;
        speed?: number;
    }> {
        return new Promise((resolve, reject) => {
            if (typeof navigator === 'undefined' || !navigator.geolocation) {
                reject(new Error('Geolocation is not supported in this browser.'));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    resolve({
                        latitude: Number(position.coords.latitude.toFixed(7)),
                        longitude: Number(position.coords.longitude.toFixed(7)),
                        accuracy: Number.isFinite(position.coords.accuracy) ? Number(position.coords.accuracy.toFixed(2)) : undefined,
                        speed: position.coords.speed !== null && Number.isFinite(position.coords.speed)
                            ? Number(position.coords.speed.toFixed(2))
                            : undefined,
                    });
                },
                (err) => {
                    const messages: Record<number, string> = {
                        1: 'Location permission denied. Please allow browser location access.',
                        2: 'Unable to determine GPS position right now.',
                        3: 'Location request timed out. Please try again.',
                    };
                    reject(new Error(messages[err.code] || err.message || 'Failed to read browser location.'));
                },
                {
                    enableHighAccuracy: true,
                    timeout: timeoutMs,
                    maximumAge: 15000,
                }
            );
        });
    }

    /**
     * Capture current browser GPS coordinates and push them to the backend.
     */
    shareCurrentLocation(address?: string, source = 'gps'): Observable<LocationRecord> {
        return from(this.captureBrowserCoordinates()).pipe(
            switchMap(async (coords) => {
                let resolvedAddress = address?.trim() || '';
                if (!resolvedAddress) {
                    try {
                        resolvedAddress = await Promise.race([
                            this.geofenceMap.reverseGeocode(coords.latitude, coords.longitude),
                            new Promise<string>((resolve) => setTimeout(() => resolve(''), 2500)),
                        ]);
                    } catch {
                        resolvedAddress = '';
                    }
                }
                return { coords, resolvedAddress };
            }),
            switchMap(({ coords, resolvedAddress }) =>
                this.updateLocation(coords.latitude, coords.longitude, resolvedAddress || undefined, {
                    accuracy: coords.accuracy,
                    speed: coords.speed,
                    source,
                })
            )
        );
    }

    /**
     * Start opt-in live GPS pulsing while user keeps tracking active.
     */
    startLiveTracking(intervalMs = 60000, onPulse?: (record: LocationRecord) => void, onError?: (err: unknown) => void): void {
        this.stopLiveTracking();

        const sendOnce = () =>
            this.shareCurrentLocation(undefined, 'live_pulse').pipe(
                tap((record) => onPulse?.(record)),
                catchError((err) => {
                    onError?.(err);
                    return of(null);
                })
            );

        this.liveSub = interval(intervalMs)
            .pipe(switchMap(() => sendOnce()))
            .subscribe();
    }

    stopLiveTracking(): void {
        if (this.liveSub) {
            this.liveSub.unsubscribe();
            this.liveSub = null;
        }
    }

    isLiveTrackingActive(): boolean {
        return Boolean(this.liveSub && !this.liveSub.closed);
    }

    updateLocation(
        latitude: number,
        longitude: number,
        address?: string,
        metadata?: { accuracy?: number; speed?: number; source?: string; activityStatus?: string }
    ): Observable<LocationRecord> {
        const payload: Record<string, any> = {
            latitude,
            longitude,
            ...(address ? { address } : {}),
            ...(metadata?.accuracy !== undefined ? { accuracy: metadata.accuracy } : {}),
            ...(metadata?.speed !== undefined ? { speed: metadata.speed } : {}),
            ...(metadata?.source ? { source: metadata.source } : {}),
            ...(metadata?.activityStatus ? { activityStatus: metadata.activityStatus } : {}),
        };

        return this.http.post<any>(`${this.apiUrl}/update`, payload).pipe(
            map((res) => this.normalizeRecord(res?.data ?? res))
        );
    }

    getLocationHistory(
        startDate?: string,
        endDate?: string,
        employeeId?: number,
        date?: string
    ): Observable<LocationRecord[]> {
        let params = new HttpParams();
        if (date) params = params.set('date', date);
        if (startDate) params = params.set('startDate', startDate);
        if (endDate) params = params.set('endDate', endDate);
        if (employeeId) params = params.set('employeeId', String(employeeId));

        return this.http.get<any>(`${this.apiUrl}/history`, { params }).pipe(
            map((res) => {
                const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
                return list.map((item: any) => this.normalizeRecord(item));
            }),
            catchError(() => of([]))
        );
    }

    getCurrentLocation(employeeId?: number): Observable<LocationRecord | null> {
        let params = new HttpParams();
        if (employeeId) params = params.set('employeeId', String(employeeId));

        return this.http.get<any>(`${this.apiUrl}/current`, { params }).pipe(
            map((res) => {
                const data = res?.data ?? res;
                return data && data.latitude !== undefined ? this.normalizeRecord(data) : null;
            }),
            catchError(() => of(null))
        );
    }

    getTeamLocations(date?: string): Observable<TeamTrackingEntry[]> {
        let params = new HttpParams();
        if (date) params = params.set('date', date);

        return this.http.get<any>(`${this.apiUrl}/team`, { params }).pipe(
            map((res) => {
                const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
                return list.map((item: any) => this.normalizeTeamEntry(item));
            }),
            catchError(() =>
                this.attendanceService.getTodayAllAttendance().pipe(
                    map((records: AttendanceRecord[]) => this.mapAttendanceFallbackToTeam(records)),
                    catchError(() => of([]))
                )
            )
        );
    }

    private mapAttendanceFallbackToTeam(records: AttendanceRecord[]): TeamTrackingEntry[] {
        return (records || []).map((r) => {
            const firstName = r.employee?.firstName || 'Employee';
            const lastName = r.employee?.lastName || '';
            const status: TeamTrackingEntry['status'] = r.check_in
                ? (r.check_out ? 'clocked_out' : 'working')
                : 'offline';
            const lat = r.latitude !== undefined && r.latitude !== null ? Number(r.latitude) : null;
            const lng = r.longitude !== undefined && r.longitude !== null ? Number(r.longitude) : null;

            return {
                employeeId: r.employee_id,
                employeeCode: r.employee_code || null,
                firstName,
                lastName,
                fullName: `${firstName} ${lastName}`.trim(),
                email: r.employee?.email || null,
                avatar: r.employee?.avatar || null,
                department: r.employee?.department || null,
                designation: null,
                status,
                attendanceStatus: r.status,
                checkIn: r.check_in,
                checkOut: r.check_out,
                workHours: Number(r.net_work_hours ?? r.work_hours ?? 0),
                source: r.source || null,
                latitude: lat !== null && Number.isFinite(lat) ? lat : null,
                longitude: lng !== null && Number.isFinite(lng) ? lng : null,
                address: r.location_address || null,
                accuracy: null,
                speed: null,
                lastPingAt: r.check_out || r.check_in || null,
                pingCount: lat !== null ? 1 : 0,
                locationSource: r.check_out && lat !== null ? 'check_out' : (lat !== null ? 'check_in' : null),
                geofence: null,
            };
        });
    }
}
