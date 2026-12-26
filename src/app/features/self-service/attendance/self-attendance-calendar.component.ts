import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  SELF_ATTENDANCE_LEGEND,
  SelfAttendanceDayMeta,
  getSplitTileStyle,
} from './self-attendance.utils';

@Component({
  selector: 'app-self-attendance-calendar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <!-- Calendar Navigation Header -->
      <div class="mb-4 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="previousMonth.emit()"
            class="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-emerald-600"
            aria-label="Previous month"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <h2 class="min-w-[140px] text-center text-sm font-black text-slate-900 sm:min-w-[170px] sm:text-base">
            {{ monthLabel }}
          </h2>
          <button
            type="button"
            (click)="nextMonth.emit()"
            [disabled]="disableNextMonth"
            class="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Next month"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          (click)="jumpToToday.emit()"
          class="rounded-lg bg-slate-900 px-3.5 py-2 text-[11px] font-black uppercase tracking-wider text-white transition hover:bg-emerald-600"
        >
          Today
        </button>
      </div>

      <!-- Weekday Headers -->
      <div class="mb-2 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
        @for (dayName of weekdays; track dayName) {
          <div class="py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 sm:text-xs">
            {{ dayName }}
          </div>
        }
      </div>

      <!-- Day Cells -->
      @if (loading) {
        <div class="grid grid-cols-7 gap-1.5 sm:gap-2">
          @for (item of skeletonSlots; track item) {
            <div class="h-11 sm:h-14 lg:h-16 rounded-lg bg-slate-100 animate-pulse"></div>
          }
        </div>
      } @else {
        <div class="grid grid-cols-7 gap-1.5 sm:gap-2">
          @for (cell of days; track cell.iso) {
            @if (!cell.inCurrentMonth) {
              <div class="h-11 sm:h-14 lg:h-16"></div>
            } @else {
              <button
                type="button"
                (click)="onDayClick(cell)"
                [disabled]="blockFutureDates && cell.isFuture"
                [attr.title]="tooltip(cell)"
                [ngStyle]="splitStyle(cell)"
                class="group relative flex h-11 sm:h-14 lg:h-16 w-full flex-col items-center justify-center overflow-hidden rounded-lg border text-xs font-bold transition-all sm:text-sm disabled:cursor-not-allowed disabled:opacity-40"
                [ngClass]="[
                  cell.tileClass,
                  selectedIso === cell.iso ? 'ring-2 ring-slate-900 ring-offset-2 scale-[1.03] shadow-md z-10' : '',
                  cell.isToday && selectedIso !== cell.iso ? 'ring-2 ring-emerald-700 ring-offset-1 shadow-sm' : '',
                  !(blockFutureDates && cell.isFuture) ? 'hover:scale-[1.06] hover:shadow-md' : ''
                ]"
              >
                <!-- Pulsing red dot for undertime (mirrors Angular_Web badge) -->
                @if (cell.hasUndertime) {
                  <span class="absolute right-0.5 top-0.5 z-20 flex h-2.5 w-2.5">
                    <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-700 opacity-75"></span>
                    <span class="relative inline-flex h-2.5 w-2.5 rounded-full border border-white bg-rose-600"></span>
                  </span>
                }
                <span class="relative z-[1] drop-shadow-[0_1px_1px_rgba(15,23,42,0.45)]">{{ cell.dayNumber }}</span>
                @if (cell.statusKey === 'first_half' || cell.statusKey === 'second_half' || cell.statusKey === 'half_day') {
                  <span class="relative z-[1] mt-0.5 hidden text-[8px] font-black uppercase tracking-tight opacity-95 drop-shadow-[0_1px_1px_rgba(15,23,42,0.5)] sm:block">
                    {{ cell.statusKey === 'first_half' ? '1st' : cell.statusKey === 'second_half' ? '2nd' : 'HD' }}
                  </span>
                } @else if (cell.record?.check_in && cell.statusKey === 'late') {
                  <span class="relative z-[1] mt-0.5 hidden text-[9px] font-semibold opacity-85 sm:block">L</span>
                }
              </button>
            }
          }
        </div>
      }

      <!-- Color Legend -->
      <div class="mt-5 border-t border-slate-100 pt-3.5">
        <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:justify-between">
          @for (item of legend; track item.key) {
            <div class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <span
                class="h-3 w-3 rounded-[4px] shrink-0 border border-slate-200/70"
                [style.background]="item.splitStyle || null"
                [ngClass]="item.splitStyle ? '' : item.dotClass"
              ></span>
              <span class="whitespace-nowrap">{{ item.label }}</span>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class SelfAttendanceCalendarComponent {
  @Input() days: SelfAttendanceDayMeta[] = [];
  @Input() monthLabel = '';
  @Input() selectedIso: string | null = null;
  @Input() loading = false;
  @Input() blockFutureDates = false;
  @Input() disableNextMonth = false;

  @Output() previousMonth = new EventEmitter<void>();
  @Output() nextMonth = new EventEmitter<void>();
  @Output() jumpToToday = new EventEmitter<void>();
  @Output() selectDay = new EventEmitter<SelfAttendanceDayMeta>();

  readonly weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  readonly legend = SELF_ATTENDANCE_LEGEND;
  readonly skeletonSlots = Array.from({ length: 35 }, (_, i) => i);

  onDayClick(cell: SelfAttendanceDayMeta): void {
    if (this.blockFutureDates && cell.isFuture) return;
    this.selectDay.emit(cell);
  }

  splitStyle(cell: SelfAttendanceDayMeta): Record<string, string> | null {
    return getSplitTileStyle(cell.statusKey);
  }

  tooltip(cell: SelfAttendanceDayMeta): string {
    if (!cell.inCurrentMonth) return '';
    const extra = cell.hasUndertime ? ' · Undertime logged' : '';
    return `${cell.iso}: ${cell.statusLabel}${extra}`;
  }
}
