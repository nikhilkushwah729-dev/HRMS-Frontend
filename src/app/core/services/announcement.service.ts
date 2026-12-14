import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Announcement {
  id: number;
  org_id: number;
  title: string;
  content: string;
  target: 'all' | 'department' | 'role';
  target_id: number | null;
  published_at: string | null;
  expires_at: string | null;
  created_by: number | null;
  deleted_at: string | null;
  created_at: string;
}

@Injectable({
  providedIn: 'root',
})
export class AnnouncementService {
  private http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly cacheTtlMs = 2 * 60 * 1000;
  private announcementsCache$?: Observable<Announcement[]>;
  private announcementsCacheAt = 0;

  private clearAnnouncementsCache(): void {
    this.announcementsCache$ = undefined;
    this.announcementsCacheAt = 0;
  }

  private normalizeAnnouncement(raw: any): Announcement {
    return {
      id: Number(raw?.id ?? 0),
      org_id: Number(raw?.org_id ?? raw?.orgId ?? 0),
      title: String(raw?.title ?? ''),
      content: String(raw?.content ?? ''),
      target: (raw?.target ?? 'all') as Announcement['target'],
      target_id: raw?.target_id ?? raw?.targetId ?? null,
      published_at: raw?.published_at ?? raw?.publishedAt ?? null,
      expires_at: raw?.expires_at ?? raw?.expiresAt ?? null,
      created_by: raw?.created_by ?? raw?.createdBy ?? null,
      deleted_at: raw?.deleted_at ?? raw?.deletedAt ?? null,
      created_at: String(raw?.created_at ?? raw?.createdAt ?? ''),
    };
  }

  getAnnouncements(forceRefresh = false): Observable<Announcement[]> {
    if (
      !forceRefresh &&
      this.announcementsCache$ &&
      this.announcementsCacheAt > 0 &&
      Date.now() - this.announcementsCacheAt < this.cacheTtlMs
    ) {
      return this.announcementsCache$;
    }

    this.announcementsCacheAt = Date.now();
    this.announcementsCache$ = this.http
      .get<any>(`${this.apiUrl}/announcements`)
      .pipe(
        map((res) => (Array.isArray(res?.data) ? res.data : []).map((a: any) => this.normalizeAnnouncement(a))),
        shareReplay(1),
      );
    return this.announcementsCache$;
  }

  getAnnouncement(id: number): Observable<Announcement> {
    return this.http
      .get<any>(`${this.apiUrl}/announcements/${id}`)
      .pipe(map((res) => this.normalizeAnnouncement(res?.data ?? res)));
  }

  createAnnouncement(
    announcement: Partial<Announcement>,
  ): Observable<Announcement> {
    return this.http
      .post<any>(`${this.apiUrl}/announcements`, announcement)
      .pipe(
        tap(() => this.clearAnnouncementsCache()),
        map((res) => this.normalizeAnnouncement(res?.data ?? res)),
      );
  }

  updateAnnouncement(
    id: number,
    announcement: Partial<Announcement>,
  ): Observable<Announcement> {
    return this.http
      .put<any>(`${this.apiUrl}/announcements/${id}`, announcement)
      .pipe(
        tap(() => this.clearAnnouncementsCache()),
        map((res) => this.normalizeAnnouncement(res?.data ?? res)),
      );
  }

  deleteAnnouncement(id: number): Observable<Announcement> {
    return this.http
      .put<any>(`${this.apiUrl}/announcements/${id}`, {
        deleted_at: new Date().toISOString(),
      })
      .pipe(
        tap(() => this.clearAnnouncementsCache()),
        map((res) => this.normalizeAnnouncement(res?.data ?? res)),
      );
  }
}
