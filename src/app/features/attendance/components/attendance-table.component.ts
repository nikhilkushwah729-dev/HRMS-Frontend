import {
  Component,
  OnInit,
  signal,
  inject,
  computed,
  Input,
  HostListener,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AttendanceService,
  AttendanceRecord,
  AttendanceFilter,
  formatAttendanceTimeDisplay,
} from '../../../core/services/attendance.service';
import { UiSelectAdvancedComponent, SelectOption } from '../../../core/components/ui/ui-select-advanced.component';
import { finalize } from 'rxjs';

export interface AttendanceMarkPhoto {
  type: 'in' | 'out' | 'mark';
  shortLabel: string;
  label: string;
  url: string;
  timestamp?: string | null;
}

@Component({
  selector: 'app-attendance-table',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, UiSelectAdvancedComponent],
  template: `
    <div class="flex flex-col gap-4">
      <!-- Search and Filters -->
      <div class="flex flex-col items-start justify-between gap-4 border-b border-slate-100 p-4 lg:flex-row lg:items-center bg-slate-50/50 rounded-t-xl">
        <div class="relative w-full lg:max-w-[320px]">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (input)="onFilterChange()"
            placeholder="Search employee or date..."
            class="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-xs font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all bg-white text-slate-800 placeholder:text-slate-400"
          />
        </div>
        
        <div class="flex w-full flex-col gap-3 sm:flex-row lg:w-auto lg:items-center">
          <div class="w-full sm:w-[180px]">
            <app-ui-select-advanced
              [(ngModel)]="statusFilter"
              (ngModelChange)="onFilterChange()"
              [options]="statusOptions"
              placeholder="Filter Status"
              [searchable]="false"
            ></app-ui-select-advanced>
          </div>
          <button
            class="inline-flex h-[38px] items-center justify-center px-4 border border-slate-200 rounded-lg text-xs font-semibold bg-white text-slate-600 hover:bg-slate-50 transition-all shadow-sm"
            (click)="resetFilters()"
          >
            Reset Filters
          </button>
        </div>
      </div>

      <!-- Table Content -->
      <div class="overflow-x-auto border border-slate-200/80 rounded-b-xl bg-white shadow-xs">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-100">
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Employee</th>
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Date</th>
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Time In</th>
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Time Out</th>
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Work Hours</th>
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Status</th>
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Face Match</th>
              <th class="px-5 py-3.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Mark Photo (In / Out)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-xs">
            @if (loading()) {
              @for (item of [1, 2, 3, 4, 5]; track item) {
                <tr class="animate-pulse">
                  <td class="px-5 py-4">
                    <div class="flex items-center gap-3">
                      <div class="h-9 w-9 rounded-full bg-slate-200"></div>
                      <div class="space-y-1.5 flex-1">
                        <div class="h-3 w-28 rounded bg-slate-200"></div>
                        <div class="h-2.5 w-16 rounded bg-slate-150"></div>
                      </div>
                    </div>
                  </td>
                  <td class="px-5 py-4"><div class="h-3 w-20 rounded bg-slate-200"></div></td>
                  <td class="px-5 py-4"><div class="h-3 w-16 rounded bg-slate-200"></div></td>
                  <td class="px-5 py-4"><div class="h-3 w-16 rounded bg-slate-200"></div></td>
                  <td class="px-5 py-4"><div class="h-3 w-14 rounded bg-slate-200"></div></td>
                  <td class="px-5 py-4"><div class="h-5 w-18 rounded-full bg-slate-200"></div></td>
                  <td class="px-5 py-4"><div class="h-5 w-12 rounded-full bg-slate-200"></div></td>
                  <td class="px-5 py-4">
                    <div class="flex items-center gap-2">
                      <div class="h-10 w-10 rounded-lg bg-slate-200"></div>
                      <div class="h-10 w-10 rounded-lg bg-slate-100"></div>
                    </div>
                  </td>
                </tr>
              }
            } @else if (paginatedRecords().length === 0) {
              <tr>
                <td colspan="8" class="px-6 py-12 text-center">
                  <div class="flex flex-col items-center justify-center gap-2">
                    <div class="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    </div>
                    <p class="text-sm font-semibold text-slate-700">No attendance records found</p>
                    <p class="text-xs text-slate-400">Try adjusting your search query or filter options.</p>
                  </div>
                </td>
              </tr>
            } @else {
              @for (record of paginatedRecords(); track record.id) {
                <tr class="hover:bg-slate-50/70 transition-colors">
                  <td class="px-5 py-3.5">
                    <div class="flex items-center gap-3">
                      <div class="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs border border-indigo-200/60">
                        @if (record.employee?.avatar && !isImageBroken(record.employee?.avatar)) {
                          <img
                            [src]="record.employee?.avatar"
                            [alt]="getEmployeeName(record)"
                            (error)="onImageError(record.employee?.avatar)"
                            class="h-full w-full object-cover"
                          />
                        } @else {
                          <span>{{ getInitials(record) }}</span>
                        }
                      </div>
                      <div class="flex flex-col min-w-0">
                        <span class="font-semibold text-slate-900 truncate">{{ getEmployeeName(record) }}</span>
                        <span class="text-[10px] text-slate-400 truncate">{{ record.employee?.department || 'General' }}</span>
                      </div>
                    </div>
                  </td>
                  <td class="px-5 py-3.5 text-slate-700 font-medium whitespace-nowrap">
                    {{ record.date | date:'mediumDate' }}
                  </td>
                  <td class="px-5 py-3.5 whitespace-nowrap">
                    <div class="flex flex-col">
                      <span class="font-semibold text-slate-900">{{ formatPunchTime(record.check_in) }}</span>
                      @if (record.is_late) {
                        <span class="text-[9px] font-bold text-amber-600 uppercase tracking-tight">Late</span>
                      }
                    </div>
                  </td>
                  <td class="px-5 py-3.5 whitespace-nowrap">
                    <div class="flex flex-col">
                      <span class="font-semibold text-slate-900">{{ formatPunchTime(record.check_out) }}</span>
                      @if (record.check_in && !record.check_out) {
                        <span class="text-[9px] font-bold text-emerald-600 uppercase tracking-tight">Active</span>
                      }
                    </div>
                  </td>
                  <td class="px-5 py-3.5 font-bold text-indigo-600 whitespace-nowrap">
                    {{ formatHours(record.work_hours || 0) }}
                  </td>
                  <td class="px-5 py-3.5 whitespace-nowrap">
                    <span
                      class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize shadow-xs"
                      [ngClass]="getStatusClass(record.status)"
                    >
                      <span class="h-1.5 w-1.5 rounded-full bg-current"></span>
                      {{ record.status ? record.status.replace('_', ' ') : 'present' }}
                    </span>
                  </td>
                  <td class="px-5 py-3.5 whitespace-nowrap">
                    @if (getFaceMatchScore(record)) {
                      <span class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                        <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                        {{ getFaceMatchScore(record) }}
                      </span>
                    } @else {
                      <span class="text-[10px] text-slate-300 font-medium">--</span>
                    }
                  </td>
                  <td class="px-5 py-3.5">
                    @let photos = getMarkPhotos(record);
                    @if (record.check_in_photo || record.check_out_photo) {
                      @let inPhoto = getPhotoByType(record, 'in');
                      @let outPhoto = getPhotoByType(record, 'out');
                      <div class="flex items-center gap-2">
                        @if (inPhoto && !isImageBroken(inPhoto.url)) {
                          <button
                            type="button"
                            (click)="openPhotoPreviewByType(record, 'in')"
                            [title]="inPhoto.label + ' — Click to view full photo'"
                            class="group relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-xs transition-all hover:scale-105 hover:border-indigo-400 hover:ring-2 hover:ring-indigo-500/20 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <img
                              [src]="inPhoto.url"
                              [alt]="inPhoto.label"
                              (error)="onImageError(inPhoto.url)"
                              class="h-full w-full object-cover"
                            />
                            <span
                              class="absolute inset-x-0 bottom-0 bg-emerald-600/90 text-[8px] font-black uppercase tracking-wider text-white text-center leading-tight py-[1px]"
                            >
                              IN
                            </span>
                          </button>
                        } @else {
                          <div
                            [title]="inPhoto ? 'Time In photo unavailable' : 'Time In mark photo not captured'"
                            class="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400"
                          >
                            @if (inPhoto) {
                              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
                              <span class="sr-only">No photo</span>
                            } @else {
                              <span class="text-[10px] font-bold leading-none">—</span>
                            }
                            <span class="text-[7px] font-bold uppercase text-emerald-600/80">IN</span>
                          </div>
                        }

                        @if (outPhoto && !isImageBroken(outPhoto.url)) {
                          <button
                            type="button"
                            (click)="openPhotoPreviewByType(record, 'out')"
                            [title]="outPhoto.label + ' — Click to view full photo'"
                            class="group relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-xs transition-all hover:scale-105 hover:border-indigo-400 hover:ring-2 hover:ring-indigo-500/20 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <img
                              [src]="outPhoto.url"
                              [alt]="outPhoto.label"
                              (error)="onImageError(outPhoto.url)"
                              class="h-full w-full object-cover"
                            />
                            <span
                              class="absolute inset-x-0 bottom-0 bg-rose-600/90 text-[8px] font-black uppercase tracking-wider text-white text-center leading-tight py-[1px]"
                            >
                              OUT
                            </span>
                          </button>
                        } @else {
                          <div
                            [title]="outPhoto ? 'Time Out photo unavailable' : 'Time Out mark photo not captured'"
                            class="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400"
                          >
                            @if (outPhoto) {
                              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
                              <span class="sr-only">No photo</span>
                            } @else {
                              <span class="text-[10px] font-bold leading-none">—</span>
                            }
                            <span class="text-[7px] font-bold uppercase text-rose-600/80">OUT</span>
                          </div>
                        }
                      </div>
                    } @else if (photos.length > 0) {
                      <div class="flex items-center gap-2">
                        @for (photo of photos; track photo.type + '-' + photo.url; let idx = $index) {
                          @if (!isImageBroken(photo.url)) {
                            <button
                              type="button"
                              (click)="openPhotoPreview(record, idx)"
                              [title]="photo.label + ' — Click to view full photo'"
                              class="group relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-xs transition-all hover:scale-105 hover:border-indigo-400 hover:ring-2 hover:ring-indigo-500/20 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                              <img
                                [src]="photo.url"
                                [alt]="photo.label"
                                (error)="onImageError(photo.url)"
                                class="h-full w-full object-cover"
                              />
                              <span
                                class="absolute inset-x-0 bottom-0 text-[8px] font-black uppercase tracking-wider text-white text-center leading-tight py-[1px]"
                                [ngClass]="{
                                  'bg-emerald-600/90': photo.type === 'in',
                                  'bg-rose-600/90': photo.type === 'out',
                                  'bg-indigo-600/90': photo.type === 'mark'
                                }"
                              >
                                {{ photo.shortLabel }}
                              </span>
                            </button>
                          } @else {
                            <div
                              [title]="photo.label + ' unavailable'"
                              class="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
                              <span class="sr-only">No photo</span>
                              <span class="text-[7px] font-bold uppercase">{{ photo.shortLabel }}</span>
                            </div>
                          }
                        }
                      </div>
                    } @else {
                      <span class="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-400 border border-slate-100">
                        No photo
                      </span>
                    }
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>

        <!-- Server Pagination Footer Bar -->
        @if (!loading() && filteredRecords().length > 0) {
          <div class="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 border-t border-slate-100 bg-slate-50/40 text-xs text-slate-500">
            <div class="flex items-center gap-2">
              <span>Show</span>
              <select
                [(ngModel)]="pageSize"
                (ngModelChange)="onPageSizeChange($event)"
                class="px-2 py-1 border border-slate-200 rounded-md bg-white text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500"
              >
                <option [ngValue]="10">10</option>
                <option [ngValue]="25">25</option>
                <option [ngValue]="50">50</option>
              </select>
              <span>entries</span>
              <span class="ml-3 text-slate-400">
                Showing {{ startIndex + 1 }} to {{ endIndex }} of {{ filteredRecords().length }} records
              </span>
            </div>

            <div class="flex items-center gap-1">
              <button
                [disabled]="currentPage === 1"
                (click)="currentPage = currentPage - 1"
                class="px-3 py-1.5 border border-slate-200 rounded-md bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors"
              >
                Previous
              </button>
              <span class="px-3 py-1 font-semibold text-slate-700">
                {{ currentPage }} / {{ totalPages }}
              </span>
              <button
                [disabled]="currentPage >= totalPages"
                (click)="currentPage = currentPage + 1"
                class="px-3 py-1.5 border border-slate-200 rounded-md bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        }
      </div>
    </div>

    <!-- Mark Photo Preview Lightbox Modal -->
    @if (previewState(); as modal) {
      @let activePhoto = modal.photos[modal.activeIndex];
      <div
        class="fixed inset-0 z-[10050] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Attendance Mark Photo Preview"
      >
        <div class="fixed inset-0" (click)="closePhotoPreview()"></div>
        <div class="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <!-- Modal Header -->
          <div class="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3.5">
            <div class="flex items-center gap-3 min-w-0">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                @if (modal.record.employee?.avatar && !isImageBroken(modal.record.employee?.avatar)) {
                  <img
                    [src]="modal.record.employee?.avatar"
                    [alt]="getEmployeeName(modal.record)"
                    (error)="onImageError(modal.record.employee?.avatar)"
                    class="h-full w-full object-cover"
                  />
                } @else {
                  <span>{{ getInitials(modal.record) }}</span>
                }
              </div>
              <div class="min-w-0">
                <h3 class="truncate text-sm font-bold text-slate-900">{{ getEmployeeName(modal.record) }}</h3>
                <p class="text-[11px] text-slate-500">
                  {{ modal.record.date | date:'mediumDate' }}
                  @if (modal.record.employee?.department) {
                    <span> · {{ modal.record.employee?.department }}</span>
                  }
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="closePhotoPreview()"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              aria-label="Close photo preview"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <!-- Photo Switcher Tabs when multiple photos exist -->
          @if (modal.photos.length > 1) {
            <div class="flex items-center gap-2 border-b border-slate-100 bg-white px-5 py-2.5">
              @for (item of modal.photos; track item.type + '-' + item.url; let i = $index) {
                <button
                  type="button"
                  (click)="setPreviewPhotoIndex(i)"
                  class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all"
                  [ngClass]="
                    modal.activeIndex === i
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  "
                >
                  <span
                    class="h-2 w-2 rounded-full"
                    [ngClass]="{
                      'bg-emerald-400': item.type === 'in',
                      'bg-rose-400': item.type === 'out',
                      'bg-indigo-400': item.type === 'mark'
                    }"
                  ></span>
                  {{ item.label }}
                  @if (item.timestamp) {
                    <span class="opacity-75">({{ item.timestamp | date:'shortTime' }})</span>
                  }
                </button>
              }
            </div>
          }

          <!-- Preview Image Stage -->
          <div class="bg-slate-950/95 p-4 flex flex-col items-center justify-center min-h-[280px]">
            @if (activePhoto && !isImageBroken(activePhoto.url)) {
              <img
                [src]="activePhoto.url"
                [alt]="activePhoto.label"
                (error)="onImageError(activePhoto.url)"
                class="max-h-[55vh] w-auto max-w-full rounded-xl object-contain shadow-lg"
              />
            } @else {
              <div class="flex flex-col items-center justify-center gap-2 py-12 text-slate-400">
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
                <p class="text-xs font-semibold">Mark photo could not be loaded</p>
              </div>
            }
          </div>

          <!-- Modal Footer Metadata -->
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              @if (activePhoto) {
                <span
                  class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                  [ngClass]="{
                    'bg-emerald-600': activePhoto.type === 'in',
                    'bg-rose-600': activePhoto.type === 'out',
                    'bg-indigo-600': activePhoto.type === 'mark'
                  }"
                >
                  {{ activePhoto.label }}
                </span>
              }
              <span
                class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize"
                [ngClass]="getStatusClass(modal.record.status)"
              >
                {{ modal.record.status ? modal.record.status.replace('_', ' ') : 'present' }}
              </span>
              @if (getFaceMatchScore(modal.record)) {
                <span class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                  Face Match: {{ getFaceMatchScore(modal.record) }}
                </span>
              }
            </div>
            <div class="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
              <span>Time In: {{ formatPunchTime(modal.record.check_in) }}</span>
              <span>Time Out: {{ formatPunchTime(modal.record.check_out) }}</span>
              <span>Work: {{ formatHours(modal.record.work_hours || 0) }}</span>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [],
})
export class AttendanceDataTableComponent implements OnInit {
  private attendanceService = inject(AttendanceService);

  @Input() adminMode = false;
  
  records = signal<AttendanceRecord[]>([]);
  loading = signal<boolean>(true);
  failedImageUrls = signal<Set<string>>(new Set());
  previewState = signal<{
    record: AttendanceRecord;
    photos: AttendanceMarkPhoto[];
    activeIndex: number;
  } | null>(null);
  
  searchQuery = '';
  statusFilter = '';
  
  currentPage = 1;
  pageSize = 10;
  
  statusOptions: SelectOption[] = [
    { label: 'All Status', value: '' },
    { label: 'Present', value: 'present' },
    { label: 'Late', value: 'late' },
    { label: 'Absent', value: 'absent' },
    { label: 'Half Day', value: 'half_day' },
    { label: 'On Leave', value: 'on_leave' },
  ];

  @HostListener('document:keydown.escape')
  onEscapeKey() {
    if (this.previewState()) {
      this.closePhotoPreview();
    }
  }

  ngOnInit() {
    this.loadRecords();
  }

  loadRecords() {
    this.loading.set(true);
    const filter: AttendanceFilter = {};
    
    const obs = this.adminMode 
      ? this.attendanceService.getAllAttendance(filter)
      : this.attendanceService.getAttendanceHistory(filter);

    obs.pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.records.set(data || []),
        error: (err) => console.error('Failed to load attendance records', err)
      });
  }

  filteredRecords = computed(() => {
    let list = this.records();
    const q = this.searchQuery.toLowerCase().trim();
    const s = this.statusFilter;

    if (q) {
      list = list.filter(r => 
        this.getEmployeeName(r).toLowerCase().includes(q) ||
        (r.date || '').toLowerCase().includes(q)
      );
    }

    if (s) {
      list = list.filter(r => r.status === s);
    }

    return list;
  });

  get totalPages(): number {
    const size = Math.max(1, Number(this.pageSize) || 10);
    return Math.max(1, Math.ceil(this.filteredRecords().length / size));
  }

  get startIndex(): number {
    const size = Math.max(1, Number(this.pageSize) || 10);
    return (this.currentPage - 1) * size;
  }

  get endIndex(): number {
    const size = Math.max(1, Number(this.pageSize) || 10);
    return Math.min(this.startIndex + size, this.filteredRecords().length);
  }

  paginatedRecords = computed(() => {
    const list = this.filteredRecords();
    return list.slice(this.startIndex, this.endIndex);
  });

  onFilterChange() {
    this.currentPage = 1;
  }

  onPageSizeChange(newSize: number | string) {
    this.pageSize = Math.max(1, Number(newSize) || 10);
    this.currentPage = 1;
  }

  resetFilters() {
    this.searchQuery = '';
    this.statusFilter = '';
    this.currentPage = 1;
  }

  getEmployeeName(record: AttendanceRecord): string {
    if (record.employee) {
      return `${record.employee.firstName} ${record.employee.lastName || ''}`.trim();
    }
    return 'Unknown';
  }

  getInitials(record: AttendanceRecord): string {
    const name = this.getEmployeeName(record);
    return name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase() || '?';
  }

  getStatusClass(status: string) {
    switch (status) {
      case 'present': return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'late': return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'absent': return 'bg-rose-50 text-rose-700 border border-rose-200';
      case 'half_day': return 'bg-indigo-50 text-indigo-700 border border-indigo-200';
      case 'on_leave': return 'bg-sky-50 text-sky-700 border border-sky-200';
      default: return 'bg-slate-50 text-slate-600 border border-slate-200';
    }
  }

  formatPunchTime(value?: string | null): string {
    return formatAttendanceTimeDisplay(value);
  }

  formatHours(hours: number): string {
    if (!hours) return '0h 0m';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}m`;
  }

  getMarkPhotos(record: AttendanceRecord): AttendanceMarkPhoto[] {
    const photos: AttendanceMarkPhoto[] = [];

    if (record.check_in_photo) {
      photos.push({
        type: 'in',
        shortLabel: 'IN',
        label: 'Check In Photo',
        url: record.check_in_photo,
        timestamp: record.check_in,
      });
    }

    if (record.check_out_photo) {
      photos.push({
        type: 'out',
        shortLabel: 'OUT',
        label: 'Check Out Photo',
        url: record.check_out_photo,
        timestamp: record.check_out,
      });
    }

    if (photos.length === 0 && record.selfie_url) {
      photos.push({
        type: 'mark',
        shortLabel: 'MARK',
        label: 'Mark Photo',
        url: record.selfie_url,
        timestamp: record.check_in || record.check_out,
      });
    }

    return photos;
  }

  getPhotoByType(record: AttendanceRecord, type: 'in' | 'out'): AttendanceMarkPhoto | null {
    return this.getMarkPhotos(record).find((photo) => photo.type === type) ?? null;
  }

  getTimeInImage(record: AttendanceRecord): string | null {
    return record.check_in_photo || record.selfie_url || record.check_out_photo || null;
  }

  onImageError(url?: string | null) {
    if (!url) return;
    this.failedImageUrls.update((prev) => {
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  isImageBroken(url?: string | null): boolean {
    if (!url) return true;
    return this.failedImageUrls().has(url);
  }

  openPhotoPreview(record: AttendanceRecord, index = 0) {
    const photos = this.getMarkPhotos(record);
    if (!photos.length) return;
    const safeIndex = Math.max(0, Math.min(index, photos.length - 1));
    this.previewState.set({
      record,
      photos,
      activeIndex: safeIndex,
    });
  }

  openPhotoPreviewByType(record: AttendanceRecord, type: 'in' | 'out') {
    const photos = this.getMarkPhotos(record);
    if (!photos.length) return;
    const matchedIndex = photos.findIndex((photo) => photo.type === type);
    this.openPhotoPreview(record, matchedIndex >= 0 ? matchedIndex : 0);
  }

  setPreviewPhotoIndex(index: number) {
    const current = this.previewState();
    if (!current) return;
    const safeIndex = Math.max(0, Math.min(index, current.photos.length - 1));
    this.previewState.set({
      ...current,
      activeIndex: safeIndex,
    });
  }

  closePhotoPreview() {
    this.previewState.set(null);
  }

  getFaceMatchScore(record: AttendanceRecord): string | null {
    if (record.face_match_percentage) {
      return record.face_match_percentage;
    }
    if (record.biometric_ref && record.biometric_ref.includes('%')) {
      return record.biometric_ref;
    }
    return null;
  }
}
