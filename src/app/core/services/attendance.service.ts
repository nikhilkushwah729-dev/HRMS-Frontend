import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, Subject, catchError, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export function formatAttendanceTimeDisplay(value?: string | null): string {
    if (!value) return '--:--';
    const trimmed = String(value).trim();
    if (!trimmed || trimmed === '--:--' || /invalid/i.test(trimmed) || trimmed === 'NaN') {
        return '--:--';
    }

    const timeOnlyMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(AM|PM))?$/i.exec(trimmed);
    if (timeOnlyMatch) {
        let hours = Number(timeOnlyMatch[1]);
        const minutes = Number(timeOnlyMatch[2]);
        const meridiem = timeOnlyMatch[3]?.toUpperCase();
        if (meridiem === 'PM' && hours < 12) hours += 12;
        if (meridiem === 'AM' && hours === 12) hours = 0;
        if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
            const sample = new Date(2000, 0, 1, hours, minutes, 0);
            return sample.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        }
    }

    const normalizedInput = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(trimmed)
        ? trimmed.replace(' ', 'T')
        : trimmed;
    const parsed = new Date(normalizedInput);
    if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }

    return '--:--';
}

export interface AttendanceRecord {
    id: number;
    employee_id: number;
    employee_code?: string;
    date: string;
    check_in: string | null;
    check_out: string | null;
    check_in_photo?: string | null;
    check_out_photo?: string | null;
    work_hours: number | null;
    net_work_hours?: number | null;
    expected_hours?: number;
    overtime_hours?: number;
    undertime_hours?: number;
    total_break_min?: number;
    status: 'present' | 'absent' | 'half_day' | 'late' | 'on_leave' | 'holiday' | 'weekend';
    selfie_url: string | null;
    biometric_ref?: string | null;
    face_match_percentage?: string | null;
    is_late: boolean;
    is_half_day: boolean;
    shift_id?: number;
    shift_name?: string;
    source?: string;
    attendance_method?: string | null;
    kiosk_name?: string | null;
    device_info?: string | null;
    latitude?: number;
    longitude?: number;
    location_address?: string;
    notes?: string;
    created_at?: string;
    updated_at?: string;
    employee?: {
        id: number;
        firstName: string;
        lastName: string;
        email: string;
        avatar?: string;
        department?: string;
    };
}

export interface TodayAttendance {
    id?: number;
    is_clocked_in: boolean;
    is_clocked_out: boolean;
    check_in?: string | null;
    check_out?: string | null;
    current_status: 'working' | 'on_break' | 'offline';
    break_time_minutes: number;
    total_work_hours: number;
    net_work_hours?: number;
    expected_hours?: number;
    overtime_hours: number;
    undertime_hours?: number;
    shift?: {
        id: number;
        name: string;
        start_time: string;
        end_time: string;
    };
    last_location?: {
        lat: number;
        lng: number;
        address?: string;
    };
}

export interface AttendanceStats {
    total_present: number;
    total_absent: number;
    total_late: number;
    total_half_day: number;
    total_leave: number;
    total_holiday: number;
    total_weekend: number;
    total_work_hours: number;
    average_arrival_time: string;
    punctuality_percentage: number;
    overtime_hours: number;
    undertime_hours?: number;
}

export interface BreakRecord {
    id: number;
    attendance_id: number;
    start_time: string;
    end_time?: string;
    duration_minutes: number;
    type: 'break' | 'lunch' | 'short_break';
}

export interface ManualAttendanceRequest {
    id?: number;
    employee_id: number;
    date: string;
    check_in: string;
    check_out?: string;
    reason: string;
    status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
    rejection_reason?: string | null;
    approved_by?: number;
    approved_at?: string;
    created_at: string;
}

export interface GeoFenceZone {
    id: number;
    name: string;
    center_lat: number;
    center_lng: number;
    radius_meters: number;
    is_active: boolean;
}

export interface AttendanceShift {
    id: number;
    name: string;
    start_time: string;
    end_time: string;
    grace_time: number;
    working_hours: number;
    shift_type: string;
    is_active: boolean;
}

export interface GeoFenceSettings {
    geofence_enabled: boolean;
    zones: GeoFenceZone[];
    require_geofence_for_all: boolean;
}

export interface GeoFenceViolationLog {
    id: number;
    employee_id: number;
    employee_name: string;
    employee_code?: string;
    zone_id?: number | null;
    zone_name?: string | null;
    latitude: number | null;
    longitude: number | null;
    distance_meters?: number | null;
    action_type?: string | null;
    violation_message?: string | null;
    occurred_at: string;
}

export interface GeoFenceDashboard {
    summary: {
        total_violations: number;
        unique_employees: number;
        active_zones: number;
        strict_mode: boolean;
    };
    violations: GeoFenceViolationLog[];
}

export interface AttendanceFilter {
    startDate?: string;
    endDate?: string;
    employeeId?: number;
    departmentId?: number;
    status?: string;
}

export interface AttendanceDashboardSummary {
    totalRecords: number;
    present: number;
    absent: number;
    late: number;
    halfDay: number;
    onLeave: number;
    holiday: number;
    weekend: number;
    totalWorkHours: number;
    averageWorkHours: number;
    attendancePercentage: number;
}

export interface AttendanceDashboardStatusBreakdown {
    status: AttendanceRecord['status'];
    label: string;
    count: number;
    percent: number;
}

export interface AttendanceDashboardDepartmentBreakdown {
    departmentId: number | null;
    departmentName: string;
    count: number;
    totalWorkHours: number;
    present: number;
    late: number;
    halfDay: number;
    onLeave: number;
    averageWorkHours: number;
    percent: number;
}

export interface AttendanceDashboardLeaderboardItem {
    employeeId: number;
    employeeName: string;
    employeeCode: string;
    department: string;
    avatar: string | null;
    records: number;
    present: number;
    late: number;
    halfDay: number;
    onLeave: number;
    totalWorkHours: number;
    averageWorkHours: number;
    latestDate: string;
}

export interface AttendanceDashboardResponse {
    range: {
        startDate: string | null;
        endDate: string | null;
    };
    summary: AttendanceDashboardSummary;
    records: AttendanceRecord[];
    leaderboard: AttendanceDashboardLeaderboardItem[];
    statusBreakdown: AttendanceDashboardStatusBreakdown[];
    departmentBreakdown: AttendanceDashboardDepartmentBreakdown[];
    recentRecords: AttendanceRecord[];
}

@Injectable({
    providedIn: 'root'
})
export class AttendanceService {
    private http = inject(HttpClient);
    private authService = inject(AuthService);
    private readonly apiUrl = environment.apiUrl;
    private readonly assetBaseUrl = environment.apiUrl.replace(/\/api$/, '');
    private readonly localShiftKey = 'hrms_attendance_shifts';
    private readonly sharedCacheTtlMs = 5 * 60 * 1000;
    private shiftsCache$?: Observable<AttendanceShift[]>;
    private shiftsCacheAt = 0;

    private pollingSubject = new Subject<boolean>();
    private statusUpdateSubject = new Subject<TodayAttendance>();

    get statusUpdates$() {
        return this.statusUpdateSubject.asObservable();
    }

    get pollingActive$() {
        return this.pollingSubject.asObservable();
    }

    private normalizeShift(raw: any): AttendanceShift {
        const start = raw?.start_time ?? raw?.startTime ?? raw?.timeIn ?? '09:00';
        const end = raw?.end_time ?? raw?.endTime ?? raw?.timeOut ?? '18:00';
        const workingHoursRaw = raw?.working_hours ?? raw?.workingHours;

        const activeRaw = raw?.is_active ?? raw?.isActive;
        const isActive =
            activeRaw === undefined || activeRaw === null
                ? true
                : activeRaw !== false && activeRaw !== 0 && String(activeRaw).toLowerCase() !== '0' && String(activeRaw).toLowerCase() !== 'false';

        return {
            id: Number(raw?.id ?? Date.now()),
            name: raw?.name ?? raw?.shift_name ?? raw?.shiftName ?? 'General Shift',
            start_time: String(start),
            end_time: String(end),
            grace_time: Number(raw?.grace_time ?? raw?.graceMinutes ?? raw?.grace_minutes ?? raw?.graceTime ?? 0),
            working_hours: Number(
                workingHoursRaw ?? this.calculateWorkingHours(String(start), String(end))
            ),
            shift_type: raw?.shift_type ?? raw?.shiftType ?? (String(start).toLowerCase() === 'flexible' ? 'Flexi' : 'Fixed'),
            is_active: isActive
        };
    }

    private normalizeZone(raw: any): GeoFenceZone {
        return {
            id: Number(raw?.id ?? Date.now()),
            name: raw?.name ?? raw?.location_name ?? 'Attendance Zone',
            center_lat: Number(raw?.center_lat ?? raw?.centerLat ?? raw?.latitude ?? 0),
            center_lng: Number(raw?.center_lng ?? raw?.centerLng ?? raw?.longitude ?? 0),
            radius_meters: Number(raw?.radius_meters ?? raw?.radiusMeters ?? 100),
            is_active: Boolean(raw?.is_active ?? raw?.isActive ?? true)
        };
    }

    private calculateWorkingHours(start: string, end: string): number {
        const parseTime = (value: string) => {
            const match = value.match(/^(\d{1,2}):(\d{2})/);
            if (!match) return 0;
            return Number(match[1]) * 60 + Number(match[2]);
        };

        const startMinutes = parseTime(start);
        const endMinutes = parseTime(end);
        const diff = endMinutes >= startMinutes ? endMinutes - startMinutes : (24 * 60 - startMinutes) + endMinutes;
        return Math.max(1, Math.round((diff / 60) * 10) / 10);
    }

    private readLocalState<T>(key: string, fallback: T): T {
        try {
            const stored = localStorage.getItem(key);
            return stored ? JSON.parse(stored) as T : fallback;
        } catch {
            return fallback;
        }
    }

    private saveLocalState<T>(key: string, value: T): void {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch {
            // Ignore storage quota issues and keep UI functional.
        }
    }

    private getLocalShifts(): AttendanceShift[] {
        const stored = this.readLocalState<any[]>(this.localShiftKey, []);
        if (stored.length > 0) {
            return stored.map((item) => this.normalizeShift(item));
        }

        return [
            this.normalizeShift({ id: 9001, name: 'General Shift', start_time: '09:00', end_time: '18:00', grace_time: 15, working_hours: 9, shift_type: 'Fixed', is_active: true }),
            this.normalizeShift({ id: 9002, name: 'Morning Shift', start_time: '06:00', end_time: '14:00', grace_time: 10, working_hours: 8, shift_type: 'Fixed', is_active: true }),
            this.normalizeShift({ id: 9003, name: 'Night Shift', start_time: '20:00', end_time: '05:00', grace_time: 20, working_hours: 9, shift_type: 'Fixed', is_active: true })
        ];
    }

    private normalizeAssetUrl(value?: string | null): string | null {
        if (!value) return null;
        const url = String(value).trim();
        if (!url) return null;
        if (/^(data:|blob:|https?:\/\/)/i.test(url)) return url;
        if (url.startsWith('/')) {
            return `${this.assetBaseUrl}${url}`;
        }
        return `${this.assetBaseUrl}/${url.replace(/^\.?\//, '')}`;
    }

    private extractIsoDateOnly(value: unknown): string {
        if (value instanceof Date && !Number.isNaN(value.getTime())) {
            const year = value.getFullYear();
            const month = String(value.getMonth() + 1).padStart(2, '0');
            const day = String(value.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        }

        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
                return trimmed;
            }
            const isoOffsetMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})T.*[+-]\d{2}:?\d{2}$/);
            if (isoOffsetMatch) {
                return isoOffsetMatch[1];
            }
            const parsed = new Date(trimmed);
            if (!Number.isNaN(parsed.getTime())) {
                const year = parsed.getFullYear();
                const month = String(parsed.getMonth() + 1).padStart(2, '0');
                const day = String(parsed.getDate()).padStart(2, '0');
                return `${year}-${month}-${day}`;
            }
            const prefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
            if (prefixMatch) {
                return prefixMatch[1];
            }
        }

        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    private parseOptionalNumber(val: unknown): number | null {
        if (val === undefined || val === null || val === '') return null;
        const parsed = Number(val);
        return Number.isFinite(parsed) ? parsed : null;
    }

    private resolveExpectedShiftHours(shift: any, explicitExpected?: unknown): number {
        const direct = this.parseOptionalNumber(explicitExpected);
        if (direct && direct > 0) return direct;

        const start = shift?.startTime ?? shift?.start_time;
        const end = shift?.endTime ?? shift?.end_time;
        if (start && end) {
            const [sh, sm] = String(start).split(':').map(Number);
            const [eh, em] = String(end).split(':').map(Number);
            if ([sh, sm, eh, em].every((n) => Number.isFinite(n))) {
                const startMins = sh * 60 + sm;
                const endMins = eh * 60 + em;
                const totalMins = endMins >= startMins ? endMins - startMins : (24 * 60 - startMins) + endMins;
                if (totalMins > 0) {
                    return parseFloat((totalMins / 60).toFixed(2));
                }
            }
        }
        return 9;
    }

    private normalizeAttendanceRecord(raw: any): AttendanceRecord {
        let parsedDeviceInfo: any = null;
        const rawDeviceInfo = raw?.deviceInfo ?? raw?.device_info ?? null;

        if (typeof rawDeviceInfo === 'string') {
            try {
                parsedDeviceInfo = JSON.parse(rawDeviceInfo);
            } catch {
                parsedDeviceInfo = null;
            }
        } else if (rawDeviceInfo && typeof rawDeviceInfo === 'object') {
            parsedDeviceInfo = rawDeviceInfo;
        }

        const employeeId = Number(raw?.employeeId ?? raw?.employee_id ?? raw?.employee?.id ?? 0);
        const storedUser = this.authService.getStoredUser();
        const storedEmployeeId = Number(storedUser?.employeeId ?? storedUser?.id ?? 0);
        const selfFallback = !raw?.employee && employeeId > 0 && employeeId === storedEmployeeId ? storedUser : null;

        const employeeName = String(
            raw?.employeeName ??
            raw?.employee_name ??
            raw?.employee?.name ??
            raw?.employee?.fullName ??
            `${raw?.employee?.firstName ?? raw?.employee?.first_name ?? selfFallback?.firstName ?? ''} ${raw?.employee?.lastName ?? raw?.employee?.last_name ?? selfFallback?.lastName ?? ''}`
        ).trim();
        const [firstName, ...rest] = employeeName ? employeeName.split(' ') : ['Employee'];
        const lastName =
            rest.join(' ') ||
            String(
                raw?.employeeCode ??
                raw?.employee_code ??
                raw?.employee?.employeeCode ??
                raw?.employee?.employee_code ??
                selfFallback?.employeeCode ??
                ''
            ).trim() ||
            '';
        const employeeDepartment = String(
            (typeof raw?.department === 'object' ? raw?.department?.departmentName ?? raw?.department?.name : raw?.department) ??
            raw?.employee?.department?.departmentName ??
            raw?.employee?.department?.name ??
            (typeof raw?.employee?.department === 'string' ? raw?.employee?.department : '') ??
            raw?.employee?.departmentName ??
            raw?.employee?.department_name ??
            selfFallback?.department?.name ??
            ''
        ).trim();

        const rawDate = raw?.date ?? raw?.attendanceDate ?? raw?.attendance_date;
        const normalizedCheckIn = raw?.checkInTime ?? raw?.check_in ?? raw?.checkIn ?? null;
        const normalizedCheckOut = raw?.checkOutTime ?? raw?.check_out ?? raw?.checkOut ?? null;
        let normalizedWorkHours = this.parseOptionalNumber(raw?.workHours ?? raw?.work_hours);
        if (normalizedWorkHours === null && normalizedCheckIn && normalizedCheckOut) {
            const startMs = new Date(normalizedCheckIn).getTime();
            const endMs = new Date(normalizedCheckOut).getTime();
            if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
                normalizedWorkHours = parseFloat(((endMs - startMs) / (1000 * 60 * 60)).toFixed(2));
            }
        }
        const expectedHours = this.resolveExpectedShiftHours(raw?.shift, raw?.expectedHours ?? raw?.expected_hours);
        const explicitOvertime = this.parseOptionalNumber(raw?.overtimeHours ?? raw?.overtime_hours);
        const explicitUndertime = this.parseOptionalNumber(raw?.undertimeHours ?? raw?.undertime_hours);
        const overtimeHours = explicitOvertime ?? (
            normalizedWorkHours !== null && normalizedWorkHours > expectedHours
                ? parseFloat((normalizedWorkHours - expectedHours).toFixed(2))
                : 0
        );
        const undertimeHours = explicitUndertime ?? (
            normalizedCheckOut && normalizedWorkHours !== null && normalizedWorkHours < expectedHours
                ? parseFloat((expectedHours - normalizedWorkHours).toFixed(2))
                : 0
        );

        const rawInPhoto = this.normalizeAssetUrl(
            raw?.checkInPhoto ??
            raw?.check_in_photo ??
            raw?.checkInSelfie ??
            raw?.check_in_selfie ??
            raw?.checkInImage ??
            raw?.check_in_image ??
            raw?.inPhoto ??
            raw?.in_photo ??
            parsedDeviceInfo?.checkInPhoto ??
            parsedDeviceInfo?.check_in_photo ??
            null
        );
        const rawOutPhoto = this.normalizeAssetUrl(
            raw?.checkOutPhoto ??
            raw?.check_out_photo ??
            raw?.checkOutSelfie ??
            raw?.check_out_selfie ??
            raw?.checkOutImage ??
            raw?.check_out_image ??
            raw?.outPhoto ??
            raw?.out_photo ??
            parsedDeviceInfo?.checkOutPhoto ??
            parsedDeviceInfo?.check_out_photo ??
            null
        );
        const rawSelfiePhoto = this.normalizeAssetUrl(
            raw?.selfieUrl ??
            raw?.selfie_url ??
            raw?.markPhoto ??
            raw?.mark_photo ??
            raw?.attendancePhoto ??
            raw?.attendance_photo ??
            raw?.imageUrl ??
            raw?.image_url ??
            parsedDeviceInfo?.selfieUrl ??
            parsedDeviceInfo?.imageUrl ??
            null
        );
        const resolvedInPhoto = rawInPhoto ?? (!normalizedCheckOut && !rawOutPhoto ? rawSelfiePhoto : null);
        const resolvedOutPhoto = rawOutPhoto ?? (normalizedCheckOut ? rawSelfiePhoto : null);

        return {
            id: Number(raw?.id ?? Date.now()),
            employee_id: employeeId,
            employee_code: String(
                raw?.employeeCode ??
                raw?.employee_code ??
                raw?.employee?.employeeCode ??
                raw?.employee?.employee_code ??
                selfFallback?.employeeCode ??
                ''
            ).trim() || undefined,
            date: this.extractIsoDateOnly(rawDate),
            check_in: normalizedCheckIn,
            check_out: normalizedCheckOut,
            check_in_photo: resolvedInPhoto,
            check_out_photo: resolvedOutPhoto,
            work_hours: normalizedWorkHours,
            net_work_hours: this.parseOptionalNumber(raw?.netWorkHours ?? raw?.net_work_hours),
            expected_hours: expectedHours,
            overtime_hours: overtimeHours,
            undertime_hours: undertimeHours,
            total_break_min: Number(raw?.totalBreakMin ?? raw?.total_break_min ?? 0),
            status: raw?.status ?? 'present',
            selfie_url: rawSelfiePhoto ?? resolvedInPhoto ?? resolvedOutPhoto ?? null,
            biometric_ref: raw?.biometricRef ?? raw?.biometric_ref ?? null,
            face_match_percentage: raw?.faceMatchPercentage ?? raw?.face_match_percentage ?? (
                typeof (raw?.biometricRef ?? raw?.biometric_ref) === 'string' && (raw?.biometricRef ?? raw?.biometric_ref).includes('%')
                    ? (raw?.biometricRef ?? raw?.biometric_ref)
                    : null
            ),
            is_late: Boolean(
                raw?.isLate ??
                raw?.is_late ??
                (Number(raw?.lateMinutes ?? 0) > 0 || raw?.status === 'late')
            ),
            is_half_day: Boolean(raw?.isHalfDay ?? raw?.is_half_day ?? raw?.status === 'half_day'),
            shift_id: raw?.shiftId ?? raw?.shift_id ?? raw?.shift?.id,
            shift_name: raw?.shiftName ?? raw?.shift_name ?? raw?.shift?.shiftName ?? raw?.shift?.name,
            source: raw?.source ?? parsedDeviceInfo?.source ?? undefined,
            attendance_method: raw?.attendanceMethod ?? raw?.attendance_method ?? parsedDeviceInfo?.method ?? null,
            kiosk_name: raw?.kioskName ?? raw?.kiosk_name ?? parsedDeviceInfo?.kioskName ?? null,
            device_info: typeof rawDeviceInfo === 'string' ? rawDeviceInfo : rawDeviceInfo ? JSON.stringify(rawDeviceInfo) : null,
            latitude: this.parseOptionalNumber(raw?.latitude ?? raw?.checkInLat ?? raw?.check_in_lat) ?? undefined,
            longitude: this.parseOptionalNumber(raw?.longitude ?? raw?.checkInLng ?? raw?.check_in_lng) ?? undefined,
            location_address: raw?.locationAddress ?? raw?.location_address,
            notes: raw?.notes ?? undefined,
            created_at: raw?.createdAt ?? raw?.created_at,
            updated_at: raw?.updatedAt ?? raw?.updated_at,
            employee: {
                id: employeeId,
                firstName: (raw?.employee?.firstName ?? raw?.employee?.first_name ?? selfFallback?.firstName ?? firstName) || 'Employee',
                lastName: raw?.employee?.lastName ?? raw?.employee?.last_name ?? selfFallback?.lastName ?? lastName,
                email: raw?.email ?? raw?.employee?.email ?? selfFallback?.email ?? '',
                avatar: this.normalizeAssetUrl(
                    raw?.avatar ??
                    raw?.photo ??
                    raw?.profileImage ??
                    raw?.profile_image ??
                    raw?.employee?.avatar ??
                    raw?.employee?.photo ??
                    raw?.employee?.profileImage ??
                    raw?.employee?.profile_image ??
                    selfFallback?.avatar ??
                    null
                ) ?? undefined,
                department: employeeDepartment || undefined,
            },
        };
    }

    private normalizeDashboardResponse(raw: any): AttendanceDashboardResponse {
        const payload = raw?.data || raw || {};
        return {
            range: {
                startDate: payload?.range?.startDate ?? payload?.range?.start_date ?? null,
                endDate: payload?.range?.endDate ?? payload?.range?.end_date ?? null,
            },
            summary: {
                totalRecords: Number(payload?.summary?.totalRecords ?? payload?.summary?.total_records ?? 0),
                present: Number(payload?.summary?.present ?? 0),
                absent: Number(payload?.summary?.absent ?? 0),
                late: Number(payload?.summary?.late ?? 0),
                halfDay: Number(payload?.summary?.halfDay ?? payload?.summary?.half_day ?? 0),
                onLeave: Number(payload?.summary?.onLeave ?? payload?.summary?.on_leave ?? 0),
                holiday: Number(payload?.summary?.holiday ?? 0),
                weekend: Number(payload?.summary?.weekend ?? 0),
                totalWorkHours: Number(payload?.summary?.totalWorkHours ?? payload?.summary?.total_work_hours ?? 0),
                averageWorkHours: Number(payload?.summary?.averageWorkHours ?? payload?.summary?.average_work_hours ?? 0),
                attendancePercentage: Number(payload?.summary?.attendancePercentage ?? payload?.summary?.attendance_percentage ?? 0),
            },
            records: Array.isArray(payload?.records) ? payload.records.map((record: any) => this.normalizeAttendanceRecord(record)) : [],
            leaderboard: Array.isArray(payload?.leaderboard)
                ? payload.leaderboard.map((item: any) => ({
                    employeeId: Number(item?.employeeId ?? item?.employee_id ?? 0),
                    employeeName: String(item?.employeeName ?? item?.employee_name ?? 'Employee'),
                    employeeCode: String(item?.employeeCode ?? item?.employee_code ?? 'N/A'),
                    department: String(item?.department ?? 'General'),
                    avatar: this.normalizeAssetUrl(
                        item?.avatar ??
                        item?.photo ??
                        item?.profileImage ??
                        item?.profile_image ??
                        null
                    ),
                    records: Number(item?.records ?? 0),
                    present: Number(item?.present ?? 0),
                    late: Number(item?.late ?? 0),
                    halfDay: Number(item?.halfDay ?? item?.half_day ?? 0),
                    onLeave: Number(item?.onLeave ?? item?.on_leave ?? 0),
                    totalWorkHours: Number(item?.totalWorkHours ?? item?.total_work_hours ?? 0),
                    averageWorkHours: Number(item?.averageWorkHours ?? item?.average_work_hours ?? 0),
                    latestDate: String(item?.latestDate ?? item?.latest_date ?? ''),
                }))
                : [],
            statusBreakdown: Array.isArray(payload?.statusBreakdown)
                ? payload.statusBreakdown.map((item: any) => ({
                    status: item?.status,
                    label: String(item?.label ?? ''),
                    count: Number(item?.count ?? 0),
                    percent: Number(item?.percent ?? 0),
                }))
                : [],
            departmentBreakdown: Array.isArray(payload?.departmentBreakdown)
                ? payload.departmentBreakdown.map((item: any) => ({
                    departmentId: item?.departmentId ?? item?.department_id ?? null,
                    departmentName: String(item?.departmentName ?? item?.department_name ?? 'General'),
                    count: Number(item?.count ?? 0),
                    totalWorkHours: Number(item?.totalWorkHours ?? item?.total_work_hours ?? 0),
                    present: Number(item?.present ?? 0),
                    late: Number(item?.late ?? 0),
                    halfDay: Number(item?.halfDay ?? item?.half_day ?? 0),
                    onLeave: Number(item?.onLeave ?? item?.on_leave ?? 0),
                    averageWorkHours: Number(item?.averageWorkHours ?? item?.average_work_hours ?? 0),
                    percent: Number(item?.percent ?? 0),
                }))
                : [],
            recentRecords: Array.isArray(payload?.recentRecords)
                ? payload.recentRecords.map((record: any) => this.normalizeAttendanceRecord(record))
                : [],
        };
    }

    getAttendanceHistory(filters?: AttendanceFilter): Observable<AttendanceRecord[]> {
        let params = new HttpParams();

        if (filters) {
            if (filters.startDate) params = params.set('start_date', filters.startDate);
            if (filters.endDate) params = params.set('end_date', filters.endDate);
            if (filters.employeeId) params = params.set('employee_id', filters.employeeId.toString());
            if (filters.departmentId) params = params.set('department_id', filters.departmentId.toString());
            if (filters.status) params = params.set('status', filters.status);
        }

        return this.http.get<any>(`${this.apiUrl}/attendance/history`, { params }).pipe(
            map((res) => {
                const records = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
                return records.map((record: any) => this.normalizeAttendanceRecord(record));
            })
        );
    }

    getAttendanceDashboard(filters?: AttendanceFilter): Observable<AttendanceDashboardResponse> {
        let params = new HttpParams();

        if (filters) {
            if (filters.startDate) params = params.set('startDate', filters.startDate);
            if (filters.endDate) params = params.set('endDate', filters.endDate);
            if (filters.employeeId) params = params.set('employeeId', filters.employeeId.toString());
            if (filters.departmentId) params = params.set('departmentId', filters.departmentId.toString());
            if (filters.status) params = params.set('status', filters.status);
        }

        return this.http.get<any>(`${this.apiUrl}/reports/attendance-dashboard`, { params }).pipe(
            map((res) => this.normalizeDashboardResponse(res))
        );
    }

    getTodayAttendance(): Observable<TodayAttendance> {
        let params = new HttpParams();
        const userContext = this.getUserContext();
        if (userContext.employeeId) params = params.set('employee_id', String(userContext.employeeId));
        if (userContext.orgId) params = params.set('org_id', String(userContext.orgId));

        return this.http.get<any>(`${this.apiUrl}/attendance/today`, { params }).pipe(
            map((res) => res.data || res)
        );
    }

    checkIn(data: {
        source?: string;
        latitude?: number;
        longitude?: number;
        shiftId?: number;
        deviceInfo?: string;
        selfieUrl?: string;
        notes?: string;
    }): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/check-in`, {
            ...data,
            ...this.getUserContextPayload(),
        }).pipe(
            map((res) => res.data || res)
        );
    }

    checkOut(data: {
        source?: string;
        latitude?: number;
        longitude?: number;
        selfieUrl?: string;
        notes?: string;
    }): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/check-out`, {
            ...data,
            ...this.getUserContextPayload(),
        }).pipe(
            map((res) => res.data || res)
        );
    }

    startBreak(data: { type?: 'break' | 'lunch' | 'short_break' } = {}): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/break/start`, data).pipe(
            map((res) => res.data || res)
        );
    }

    endBreak(): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/break/end`, {}).pipe(
            map((res) => res.data || res)
        );
    }

    getTodayBreaks(): Observable<BreakRecord[]> {
        return this.http.get<any>(`${this.apiUrl}/attendance/breaks/today`).pipe(
            map((res) => res.data || res)
        );
    }

    getAttendanceStats(period: 'week' | 'month' | 'year' = 'month'): Observable<AttendanceStats> {
        const params = new HttpParams().set('period', period);
        return this.http.get<any>(`${this.apiUrl}/attendance/stats`, { params }).pipe(
            map((res) => res.data || res)
        );
    }

    getMonthlyAttendance(year: number, month: number): Observable<AttendanceRecord[]> {
        const params = new HttpParams()
            .set('year', year.toString())
            .set('month', month.toString());

        return this.http.get<any>(`${this.apiUrl}/attendance/monthly`, { params }).pipe(
            map((res) => {
                const records = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
                return records.map((record: any) => this.normalizeAttendanceRecord(record));
            })
        );
    }

    requestManualAttendance(data: {
        date: string;
        check_in: string;
        check_out?: string;
        reason: string;
    }): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/manual/request`, data).pipe(
            map((res) => res.data || res)
        );
    }

    getManualAttendanceRequests(): Observable<ManualAttendanceRequest[]> {
        return this.http.get<any>(`${this.apiUrl}/attendance/manual/requests`).pipe(
            map((res) => res.data || res)
        );
    }

    withdrawManualAttendanceRequest(id: number, reason?: string): Observable<ManualAttendanceRequest> {
        return this.http.post<any>(`${this.apiUrl}/attendance/manual/${id}/withdraw`, reason ? { reason } : {}).pipe(
            map((res) => res.data || res)
        );
    }

    withdrawAdminPunch(
        attendanceId: number,
        data: {
            punchType: 'check_in' | 'check_out' | 'both';
            reason?: string;
        },
    ): Observable<any> {
        return this.http
            .post<any>(`${this.apiUrl}/attendance/${attendanceId}/withdraw-punch`, data)
            .pipe(map((res) => res.data || res));
    }

    requestOvertime(data: {
        date: string;
        hours: number;
        reason: string;
    }): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/overtime/request`, data).pipe(
            map((res) => res.data || res)
        );
    }

    getOvertimeRecords(): Observable<any[]> {
        return this.http.get<any>(`${this.apiUrl}/attendance/overtime`).pipe(
            map((res) => res.data || res)
        );
    }

    validateLocation(lat: number, lng: number): Observable<{ valid: boolean; zone?: GeoFenceZone; distance?: number }> {
        const userContext = this.getUserContext();
        let params = new HttpParams()
            .set('lat', lat.toString())
            .set('lng', lng.toString());
        if (userContext.employeeId) params = params.set('employee_id', String(userContext.employeeId));
        if (userContext.orgId) params = params.set('org_id', String(userContext.orgId));

        return this.http.get<any>(`${this.apiUrl}/attendance/validate-location`, { params }).pipe(
            map((res) => res.data || res)
        );
    }

    getGeoFenceZones(): Observable<GeoFenceZone[]> {
        let params = new HttpParams();
        const userContext = this.getUserContext();
        if (userContext.orgId) params = params.set('org_id', String(userContext.orgId));

        return this.http.get<any>(`${this.apiUrl}/attendance/zones`, { params }).pipe(
            map((res) => {
                const zones = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
                return zones.map((zone: any) => this.normalizeZone(zone));
            }),
            catchError(() => of([]))
        );
    }

    createGeoFenceZone(data: {
        name: string;
        latitude: number;
        longitude: number;
        radius_meters: number;
    }): Observable<GeoFenceZone> {
        return this.http.post<any>(`${this.apiUrl}/attendance/zones`, {
            ...data,
            ...this.getUserContextPayload(),
        }).pipe(
            map((res) => this.normalizeZone(res?.data || res))
        );
    }

    updateGeoFenceZone(id: number, data: {
        name?: string;
        latitude?: number;
        longitude?: number;
        radius_meters?: number;
        is_active?: boolean;
    }): Observable<GeoFenceZone> {
        return this.http.put<any>(`${this.apiUrl}/attendance/zones/${id}`, {
            ...data,
            ...this.getUserContextPayload(),
        }).pipe(
            map((res) => this.normalizeZone(res?.data || res))
        );
    }

    deleteGeoFenceZone(id: number): Observable<any> {
        let params = new HttpParams();
        const userContext = this.getUserContext();
        if (userContext.orgId) params = params.set('org_id', String(userContext.orgId));
        return this.http.delete<any>(`${this.apiUrl}/attendance/zones/${id}`, { params });
    }

    getGeoFenceSettings(): Observable<GeoFenceSettings> {
        let params = new HttpParams();
        const userContext = this.getUserContext();
        if (userContext.orgId) params = params.set('org_id', String(userContext.orgId));

        return this.http.get<any>(`${this.apiUrl}/attendance/geofence-settings`, { params }).pipe(
            map((res) => {
                const payload = res?.data || res || {};
                return {
                    geofence_enabled: Boolean(payload.geofence_enabled ?? payload.geofenceEnabled ?? false),
                    require_geofence_for_all: Boolean(payload.require_geofence_for_all ?? payload.requireGeofenceForAll ?? false),
                    zones: Array.isArray(payload.zones) ? payload.zones.map((zone: any) => this.normalizeZone(zone)) : []
                };
            }),
            catchError(() => of({
                geofence_enabled: false,
                require_geofence_for_all: false,
                zones: []
            }))
        );
    }

    updateGeoFenceSettings(data: {
        geofence_enabled?: boolean;
        require_geofence_for_all?: boolean;
    }): Observable<GeoFenceSettings> {
        return this.http.put<any>(`${this.apiUrl}/attendance/geofence-settings`, {
            ...data,
            ...this.getUserContextPayload(),
        }).pipe(
            map((res) => {
                const payload = res?.data || res || {};
                return {
                    geofence_enabled: Boolean(payload.geofence_enabled ?? payload.geofenceEnabled ?? data.geofence_enabled ?? false),
                    require_geofence_for_all: Boolean(payload.require_geofence_for_all ?? payload.requireGeofenceForAll ?? data.require_geofence_for_all ?? false),
                    zones: Array.isArray(payload.zones) ? payload.zones.map((zone: any) => this.normalizeZone(zone)) : []
                } satisfies GeoFenceSettings;
            })
        );
    }

    getEmployeeGeofence(employeeId: number): Observable<{ geofence_zone_id: number | null; requires_geofence: boolean }> {
        return this.http.get<any>(`${this.apiUrl}/employees/${employeeId}/geofence`).pipe(
            map((res) => res.data || res)
        );
    }

    setEmployeeGeofence(employeeId: number, data: {
        geofence_zone_id: number | null;
        requires_geofence: boolean;
    }): Observable<any> {
        return this.http.put<any>(`${this.apiUrl}/employees/${employeeId}/geofence`, {
            ...data,
            ...this.getUserContextPayload(),
        }).pipe(
            map((res) => res.data || res)
        );
    }

    getGeoFenceDashboard(filters?: { dateFrom?: string; dateTo?: string }): Observable<GeoFenceDashboard> {
        let params = new HttpParams();
        const userContext = this.getUserContext();
        if (userContext.orgId) params = params.set('org_id', String(userContext.orgId));
        if (filters?.dateFrom) params = params.set('date_from', filters.dateFrom);
        if (filters?.dateTo) params = params.set('date_to', filters.dateTo);

        return this.http.get<any>(`${this.apiUrl}/attendance/geofence-dashboard`, { params }).pipe(
            map((res) => {
                const payload = res?.data || res || {};
                const violations = Array.isArray(payload?.violations) ? payload.violations : [];
                return {
                    summary: {
                        total_violations: Number(payload?.summary?.total_violations ?? 0),
                        unique_employees: Number(payload?.summary?.unique_employees ?? 0),
                        active_zones: Number(payload?.summary?.active_zones ?? 0),
                        strict_mode: Boolean(payload?.summary?.strict_mode ?? false),
                    },
                    violations: violations.map((item: any) => ({
                        id: Number(item?.id ?? 0),
                        employee_id: Number(item?.employee_id ?? item?.employeeId ?? 0),
                        employee_name: String(item?.employee_name ?? item?.employeeName ?? 'Employee'),
                        employee_code: item?.employee_code ?? item?.employeeCode ?? undefined,
                        zone_id: item?.zone_id ?? item?.zoneId ?? null,
                        zone_name: item?.zone_name ?? item?.zoneName ?? null,
                        latitude: item?.latitude ?? null,
                        longitude: item?.longitude ?? null,
                        distance_meters: item?.distance_meters ?? item?.distanceMeters ?? null,
                        action_type: item?.action_type ?? item?.actionType ?? null,
                        violation_message: item?.violation_message ?? item?.violationMessage ?? null,
                        occurred_at: String(item?.occurred_at ?? item?.occurredAt ?? ''),
                    })),
                } satisfies GeoFenceDashboard;
            }),
            catchError(() =>
                of({
                    summary: {
                        total_violations: 0,
                        unique_employees: 0,
                        active_zones: 0,
                        strict_mode: false,
                    },
                    violations: [],
                }),
            ),
        );
    }

    getAllAttendance(filters?: AttendanceFilter): Observable<AttendanceRecord[]> {
        let params = new HttpParams();

        if (filters) {
            if (filters.startDate) params = params.set('start_date', filters.startDate);
            if (filters.endDate) params = params.set('end_date', filters.endDate);
            if (filters.employeeId) params = params.set('employee_id', filters.employeeId.toString());
            if (filters.departmentId) params = params.set('department_id', filters.departmentId.toString());
            if (filters.status) params = params.set('status', filters.status);
        }

        return this.http.get<any>(`${this.apiUrl}/attendance/all`, { params }).pipe(
            map((res) => {
                const records = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
                return records.map((record: any) => this.normalizeAttendanceRecord(record));
            })
        );
    }

    getTodayAllAttendance(): Observable<AttendanceRecord[]> {
        return this.http.get<any>(`${this.apiUrl}/attendance/all/today`).pipe(
            map((res) => {
                const records = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
                return records.map((record: any) => this.normalizeAttendanceRecord(record));
            })
        );
    }

    processManualAttendance(requestId: number, action: 'approved' | 'rejected', reason?: string): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/manual/process`, {
            request_id: requestId,
            action,
            reason
        }).pipe(
            map((res) => res.data || res)
        );
    }

    startPolling(): void {
        this.pollingSubject.next(true);
    }

    stopPolling(): void {
        this.pollingSubject.next(false);
    }

    private clearShiftsCache(): void {
        this.shiftsCache$ = undefined;
        this.shiftsCacheAt = 0;
    }

    private getUserContext(): { employeeId: number | null; orgId: number | null } {
        const user = this.authService.getStoredUser();
        const employeeId = Number(user?.employeeId ?? user?.id ?? 0) || null;
        const orgId = Number(user?.orgId ?? user?.organizationId ?? 0) || null;
        return { employeeId, orgId };
    }

    private getUserContextPayload(): { employee_id?: number; org_id?: number } {
        const context = this.getUserContext();
        return {
            ...(context.employeeId ? { employee_id: context.employeeId } : {}),
            ...(context.orgId ? { org_id: context.orgId } : {}),
        };
    }

    refreshStatus(): void {
        this.getTodayAttendance().subscribe({
            next: (status) => {
                this.statusUpdateSubject.next(status);
            },
            error: (err) => console.error('Failed to refresh attendance status', err)
        });
    }

    getShifts(forceRefresh = false): Observable<AttendanceShift[]> {
        if (
            !forceRefresh &&
            this.shiftsCache$ &&
            this.shiftsCacheAt > 0 &&
            Date.now() - this.shiftsCacheAt < this.sharedCacheTtlMs
        ) {
            return this.shiftsCache$;
        }

        const localShifts = this.getLocalShifts();
        this.shiftsCacheAt = Date.now();
        this.shiftsCache$ = this.http.get<any>(`${this.apiUrl}/attendance/shifts`).pipe(
            map((res) => {
                const shifts = Array.isArray(res?.data)
                    ? res.data
                    : Array.isArray(res?.data?.shifts)
                        ? res.data.shifts
                        : Array.isArray(res?.shifts)
                            ? res.shifts
                            : Array.isArray(res)
                                ? res
                                : [];
                return shifts.map((shift: any) => this.normalizeShift(shift));
            }),
            tap((shifts) => {
                if (shifts.length === 0) {
                    this.clearShiftsCache();
                }
            }),
            catchError(() => {
                this.clearShiftsCache();
                return of(localShifts);
            }),
            shareReplay(1)
        );
        return this.shiftsCache$;
    }

    createShift(data: Partial<AttendanceShift>): Observable<AttendanceShift> {
        return this.http.post<any>(`${this.apiUrl}/attendance/shifts`, data).pipe(
            map((res) => this.normalizeShift(res?.data || res)),
            map((shift) => {
                this.clearShiftsCache();
                return shift;
            })
        );
    }

    updateShift(id: number, data: Partial<AttendanceShift>): Observable<AttendanceShift> {
        return this.http.put<any>(`${this.apiUrl}/attendance/shifts/${id}`, data).pipe(
            map((res) => this.normalizeShift(res?.data || res)),
            map((shift) => {
                this.clearShiftsCache();
                return shift;
            })
        );
    }

    deleteShift(id: number): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/attendance/shifts/${id}`).pipe(
            map((res) => {
                this.clearShiftsCache();
                return res;
            })
        );
    }

    getShiftPlannerHistory(params: {
        start?: number;
        end?: number;
        search?: string;
        fromDate?: string;
        toDate?: string;
        employeeId?: number;
    }): Observable<any> {
        let httpParams = new HttpParams();
        if (params.start !== undefined) httpParams = httpParams.set('start', params.start.toString());
        if (params.end !== undefined) httpParams = httpParams.set('end', params.end.toString());
        if (params.search) httpParams = httpParams.set('search', params.search);
        if (params.fromDate) httpParams = httpParams.set('from_date', params.fromDate);
        if (params.toDate) httpParams = httpParams.set('to_date', params.toDate);
        if (params.employeeId) httpParams = httpParams.set('employee_id', params.employeeId.toString());

        return this.http.get<any>(`${this.apiUrl}/attendance/shift-planner`, { params: httpParams }).pipe(
            map((res) => res.data || res)
        );
    }

    createShiftAssignment(data: {
        empList?: number[];
        applyToAll?: boolean;
        shiftRotArray: Array<{
            scheduledate: string;
            scheduledateto?: string | null;
            shiftid: number;
        }>;
    }): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/attendance/shift-planner`, data).pipe(
            map((res) => res.data || res)
        );
    }

    deleteShiftAssignment(id: number): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/attendance/shift-planner/${id}`);
    }

    importShiftPlanner(file: File): Observable<any> {
        const formData = new FormData();
        formData.append('file', file);
        return this.http.post<any>(`${this.apiUrl}/attendance/shift-planner/import`, formData).pipe(
            map((res) => res.data || res)
        );
    }
}
