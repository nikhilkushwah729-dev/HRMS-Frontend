import { Component, OnInit, signal, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormsModule,
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
  FormArray,
} from '@angular/forms';
import { AttendanceService, formatAttendanceTimeDisplay } from '../../../core/services/attendance.service';
import { EmployeeService } from '../../../core/services/employee.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  UiSelectAdvancedComponent,
  SelectOption,
} from '../../../core/components/ui/ui-select-advanced.component';

interface ShiftAssignment {
  id: number;
  employeeCode: string;
  empName: string;
  defaultShift: string;
  newShift: string;
  date: string;
  timeIn: string;
  timeOut: string;
}

@Component({
  selector: 'app-shift-planner',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    UiSelectAdvancedComponent,
  ],
  template: `
    <div
      class="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500"
    >
      <!-- Tabs for Planner Modes -->
      <div
        class="flex items-center gap-4 bg-white p-1 rounded-md border border-slate-200 w-fit"
      >
        <button
          (click)="plannerMode.set('history')"
          [class.bg-slate-900]="plannerMode() === 'history'"
          [class.text-white]="plannerMode() === 'history'"
          class="px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2"
        >
          Assignment History
        </button>
        <button
          (click)="plannerMode.set('manager')"
          [class.bg-slate-900]="plannerMode() === 'manager'"
          [class.text-white]="plannerMode() === 'manager'"
          class="px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2"
        >
          Roster Manager
        </button>
      </div>

      <!-- History View -->
      @if (plannerMode() === 'history') {
        <div class="card overflow-hidden border border-slate-200">
          <div
            class="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50"
          >
            <h3 class="font-bold text-slate-800">Shift Assignments</h3>
            <div class="flex gap-2">
              <input
                type="text"
                placeholder="Search employee..."
                (input)="onSearch($event)"
                [disabled]="!plannerApiAvailable()"
                class="px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead class="bg-slate-50">
                <tr>
                  <th
                    class="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest"
                  >
                    Employee
                  </th>
                  <th
                    class="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest"
                  >
                    Default Shift
                  </th>
                  <th
                    class="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest"
                  >
                    Assigned Shift
                  </th>
                  <th
                    class="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest"
                  >
                    Date
                  </th>
                  <th
                    class="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right"
                  >
                    Action
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-50">
                @for (item of history(); track item.id) {
                  <tr class="hover:bg-slate-50/50 transition-colors">
                    <td class="px-6 py-4">
                      <div class="flex flex-col">
                        <span class="text-sm font-bold text-slate-900">{{
                          item.empName
                        }}</span>
                        <span
                          class="text-[10px] text-slate-400 font-bold uppercase"
                          >{{ item.employeeCode }}</span
                        >
                      </div>
                    </td>
                    <td class="px-6 py-4 text-sm text-slate-600">
                      {{ item.defaultShift }}
                    </td>
                    <td class="px-6 py-4 text-sm font-bold text-primary-600">
                      {{ item.newShift }}
                    </td>
                    <td class="px-6 py-4 text-sm text-slate-600">
                      {{ item.date }}
                    </td>
                    <td class="px-6 py-4 text-right">
                      <button
                        (click)="deleteAssignment(item.id)"
                        [disabled]="!plannerApiAvailable()"
                        class="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                        >
                          <path d="M3 6h18" />
                          <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                          <line x1="10" x2="10" y1="11" y2="17" />
                          <line x1="14" x2="14" y1="11" y2="17" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td
                      colspan="5"
                      class="px-6 py-12 text-center text-slate-400"
                    >
                      No shift assignments found.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- Manager View -->
      @if (plannerMode() === 'manager') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Selection Sidebar -->
          <div class="lg:col-span-1 space-y-6">
            <div class="card p-6 border-slate-200">
              <h3
                class="text-sm font-black text-slate-900 uppercase tracking-widest mb-6 flex items-center gap-2"
              >
                <span class="w-2 h-2 rounded-full bg-primary-500"></span>
                Select Employees
              </h3>

              <div class="space-y-4">
                <label
                  class="flex items-start gap-3 rounded-md border border-emerald-200 bg-emerald-50/70 p-3 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    [checked]="applyToEntireOrg()"
                    (change)="toggleApplyToEntireOrg($event)"
                    class="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div>
                    <p class="text-xs font-black text-emerald-900">
                      Apply to entire active organization
                    </p>
                    <p class="mt-0.5 text-[11px] text-emerald-800/80">
                      Updates shift for all active employees in one click.
                    </p>
                  </div>
                </label>

                <div class="relative">
                  <input
                    type="text"
                    placeholder="Filter employees..."
                    [ngModel]="empFilter()"
                    (ngModelChange)="empFilter.set($event)"
                    [disabled]="applyToEntireOrg()"
                    class="app-field pl-9 !py-2 text-sm disabled:opacity-50"
                  />
                  <svg
                    class="absolute left-3 top-2.5 w-4 h-4 text-slate-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                </div>

                <div class="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <button
                    type="button"
                    (click)="selectAllFilteredEmployees()"
                    [disabled]="applyToEntireOrg() || filteredEmployees().length === 0"
                    class="text-emerald-700 hover:underline disabled:opacity-40"
                  >
                    Select all ({{ filteredEmployees().length }})
                  </button>
                  <button
                    type="button"
                    (click)="clearSelectedEmployees()"
                    [disabled]="!applyToEntireOrg() && selectedEmployeeIds().size === 0"
                    class="text-rose-500 hover:underline disabled:opacity-40"
                  >
                    Clear All
                  </button>
                </div>

                <div
                  class="max-h-64 overflow-y-auto space-y-2 pr-2"
                  [class.opacity-50]="applyToEntireOrg()"
                  [class.pointer-events-none]="applyToEntireOrg()"
                >
                  @for (emp of filteredEmployees(); track emp.id) {
                    <label
                      class="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
                      [class.bg-primary-50]="isSelected(emp.id)"
                    >
                      <input
                        type="checkbox"
                        [checked]="isSelected(emp.id)"
                        (change)="toggleEmployee(emp.id)"
                        class="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-slate-300"
                      />
                      <span class="text-sm font-medium text-slate-700"
                        >{{ emp.firstName }} {{ emp.lastName }}</span
                      >
                    </label>
                  }
                </div>

                <div
                  class="pt-4 border-t border-slate-100 flex justify-between items-center"
                >
                  <span class="text-xs font-bold text-slate-500">
                    {{
                      applyToEntireOrg()
                        ? 'All active employees selected'
                        : selectedEmployeeIds().size + ' selected'
                    }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Import Card -->
            <div class="card p-6 border-slate-200 bg-slate-900 text-white">
              <h3
                class="text-xs font-black uppercase tracking-widest mb-2 opacity-80"
              >
                Bulk Import
              </h3>
              <p class="text-xs text-slate-400 mb-4">
                Upload an Excel/CSV file to assign multiple shifts at once.
              </p>
              <label
                class="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-white/20 rounded-md transition-all"
                [class.cursor-not-allowed]="!plannerApiAvailable()"
                [class.opacity-60]="!plannerApiAvailable()"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span class="text-xs font-bold">Choose File</span>
                <input
                  type="file"
                  class="hidden"
                  [disabled]="!plannerApiAvailable()"
                  (change)="onFileImport($event)"
                />
              </label>
            </div>
          </div>

          <!-- Roster Form -->
          <div class="lg:col-span-2">
            <form
              [formGroup]="rosterForm"
              (ngSubmit)="submitRoster()"
              class="card p-8 border-slate-200 space-y-8"
            >
              <h3
                class="text-base font-black text-slate-900 tracking-tight flex items-center gap-3"
              >
                <div
                  class="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                  >
                    <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                    <line x1="16" x2="16" y1="2" y2="6" />
                    <line x1="8" x2="8" y1="2" y2="6" />
                    <line x1="3" x2="21" y1="10" y2="10" />
                    <path d="M8 14h.01" />
                    <path d="M12 14h.01" />
                    <path d="M16 14h.01" />
                    <path d="M8 18h.01" />
                    <path d="M12 18h.01" />
                    <path d="M16 18h.01" />
                  </svg>
                </div>
                Configure Roster
              </h3>

              <div formArrayName="assignedShifts" class="space-y-6">
                @for (
                  item of assignedShifts.controls;
                  track i;
                  let i = $index
                ) {
                  <div
                    [formGroupName]="i"
                    class="p-6 rounded-md border border-slate-100 bg-slate-50/50 relative group"
                  >
                    <button
                      type="button"
                      (click)="removeShift(i)"
                      class="absolute top-2 right-2 p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                      >
                        <path d="M18 6 6 18" />
                        <path d="m6 6 12 12" />
                      </svg>
                    </button>

                    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div class="flex flex-col gap-1.5">
                        <app-ui-select-advanced
                          formControlName="shift"
                          label="Shift Type"
                          placeholder="Select Shift"
                          [options]="shiftOptions()"
                          searchPlaceholder="Search shifts..."
                        ></app-ui-select-advanced>
                      </div>
                      <div class="flex flex-col gap-1.5">
                        <label
                          class="text-[10px] font-black text-slate-400 uppercase tracking-widest"
                          >From Date</label
                        >
                        <input
                          type="date"
                          formControlName="from"
                          class="app-field !py-2 text-sm"
                        />
                      </div>
                      <div class="flex flex-col gap-1.5">
                        <label
                          class="text-[10px] font-black text-slate-400 uppercase tracking-widest"
                          >To Date (Optional)</label
                        >
                        <input
                          type="date"
                          formControlName="to"
                          class="app-field !py-2 text-sm"
                        />
                        <span class="text-[10px] text-slate-400">
                          Leave empty for permanent / ongoing shift change.
                        </span>
                      </div>
                    </div>
                  </div>
                }
              </div>

              <div
                class="flex flex-col sm:flex-row justify-between items-center gap-6 pt-6 border-t border-slate-100"
              >
                <button
                  type="button"
                  (click)="addShift()"
                  class="text-sm font-bold text-primary-600 flex items-center gap-2 hover:bg-primary-50 px-4 py-2 rounded-md transition-all"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="3"
                  >
                    <path d="M5 12h14" />
                    <path d="M12 5v14" />
                  </svg>
                  Add Another Rotation
                </button>

                <div class="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    (click)="resetForm()"
                    class="flex-1 sm:flex-none px-6 py-2.5 rounded-md text-sm font-bold text-slate-500 hover:bg-slate-50 transition-all"
                  >
                    Reset
                  </button>
                  <button
                    type="submit"
                    [disabled]="
                      !plannerApiAvailable() ||
                      rosterForm.invalid ||
                      (!applyToEntireOrg() && selectedEmployeeIds().size === 0) ||
                      processing()
                    "
                    class="flex-1 sm:flex-none px-8 py-2.5 bg-slate-900 text-white rounded-md text-sm font-black hover:bg-slate-800 shadow-xl shadow-slate-900/10 disabled:opacity-50 transition-all"
                  >
                    {{ processing() ? 'Processing...' : applyToEntireOrg() ? 'Assign to Entire Org' : 'Assign Roster' }}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .card {
        @apply bg-white rounded-md shadow-sm border border-slate-100;
      }
    `,
  ],
})
export class ShiftPlannerComponent implements OnInit {
  private attendanceService = inject(AttendanceService);
  private employeeService = inject(EmployeeService);
  private toastService = inject(ToastService);
  private fb = inject(FormBuilder);
  readonly plannerApiAvailable = signal(true);

  plannerMode = signal<'history' | 'manager'>('history');
  history = signal<ShiftAssignment[]>([]);
  employees = signal<any[]>([]);
  shifts = signal<any[]>([]);
  selectedEmployeeIds = signal<Set<number>>(new Set());
  applyToEntireOrg = signal(false);
  empFilter = signal('');
  processing = signal(false);

  shiftOptions = computed<SelectOption[]>(() =>
    this.shifts().map((s: any) => ({
      label: `${s.name} (${formatAttendanceTimeDisplay(s.start_time)} - ${formatAttendanceTimeDisplay(s.end_time)})`,
      value: s.id,
    })),
  );

  rosterForm: FormGroup = this.fb.group({
    assignedShifts: this.fb.array([]),
  });

  filteredEmployees = computed(() => {
    const filter = this.empFilter().trim().toLowerCase();
    if (!filter) return this.employees();
    return this.employees().filter(
      (e) =>
        `${e.firstName} ${e.lastName}`.toLowerCase().includes(filter) ||
        e.employeeCode?.toLowerCase().includes(filter),
    );
  });

  ngOnInit() {
    this.loadHistory();
    this.loadEmployees();
    this.loadShifts();
    this.addShift(); // Start with one row
  }

  loadHistory(search?: string) {
    this.attendanceService.getShiftPlannerHistory({ search }).subscribe({
      next: (res) => this.history.set(Array.isArray(res) ? res : res?.data || []),
      error: () => this.history.set([]),
    });
  }

  loadEmployees() {
    this.employeeService.getEmployees().subscribe({
      next: (res) => this.employees.set(res || []),
      error: () => this.employees.set([]),
    });
  }

  loadShifts() {
    this.attendanceService.getShifts(true).subscribe({
      next: (res) => this.shifts.set(Array.isArray(res) ? res : []),
      error: () => this.shifts.set([]),
    });
  }

  get assignedShifts() {
    return this.rosterForm.get('assignedShifts') as FormArray;
  }

  addShift() {
    const today = new Date().toISOString().slice(0, 10);
    const shiftGroup = this.fb.group({
      shift: ['', Validators.required],
      from: [today, Validators.required],
      to: [''],
    });
    this.assignedShifts.push(shiftGroup);
  }

  removeShift(index: number) {
    if (this.assignedShifts.length > 1) {
      this.assignedShifts.removeAt(index);
    }
  }

  isSelected(id: number) {
    return this.selectedEmployeeIds().has(id);
  }

  toggleEmployee(id: number) {
    const selected = new Set(this.selectedEmployeeIds());
    if (selected.has(id)) {
      selected.delete(id);
    } else {
      selected.add(id);
    }
    this.selectedEmployeeIds.set(selected);
  }

  toggleApplyToEntireOrg(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.applyToEntireOrg.set(checked);
    if (checked) {
      this.selectedEmployeeIds.set(new Set());
    }
  }

  selectAllFilteredEmployees() {
    const next = new Set(this.selectedEmployeeIds());
    for (const emp of this.filteredEmployees()) {
      next.add(Number(emp.id));
    }
    this.selectedEmployeeIds.set(next);
  }

  clearSelectedEmployees() {
    this.selectedEmployeeIds.set(new Set());
    this.applyToEntireOrg.set(false);
  }

  submitRoster() {
    const forEntireOrg = this.applyToEntireOrg();
    if (this.rosterForm.valid && (forEntireOrg || this.selectedEmployeeIds().size > 0)) {
      this.processing.set(true);
      const data = {
        applyToAll: forEntireOrg,
        empList: forEntireOrg ? [] : Array.from(this.selectedEmployeeIds()),
        shiftRotArray: this.assignedShifts.value.map((s: any) => ({
          scheduledate: s.from,
          scheduledateto: s.to || null,
          shiftid: Number(s.shift),
        })),
      };

      this.attendanceService.createShiftAssignment(data).subscribe({
        next: (res) => {
          const count = res?.employeeCount ?? this.selectedEmployeeIds().size;
          this.toastService.success(
            forEntireOrg
              ? `Shift updated for entire active organization (${count} employee(s))`
              : `Shift roster assigned to ${count} employee(s) successfully`,
          );
          this.processing.set(false);
          this.resetForm();
          this.plannerMode.set('history');
          this.loadHistory();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Failed to assign shift roster');
          this.processing.set(false);
        },
      });
    }
  }

  deleteAssignment(id: number) {
    if (confirm('Are you sure you want to delete this shift assignment?')) {
      this.attendanceService.deleteShiftAssignment(id).subscribe({
        next: () => {
          this.toastService.success('Assignment deleted');
          this.loadHistory();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'Failed to delete assignment');
        },
      });
    }
  }

  resetForm() {
    this.rosterForm.reset();
    while (this.assignedShifts.length > 0) {
      this.assignedShifts.removeAt(0);
    }
    this.addShift();
    this.selectedEmployeeIds.set(new Set());
    this.applyToEntireOrg.set(false);
  }

  onSearch(event: any) {
    const query = String(event?.target?.value ?? '').trim();
    this.loadHistory(query || undefined);
  }

  onFileImport(event: any) {
    this.toastService.info('Use "Apply to entire active organization" to update shifts in bulk. CSV import endpoint is coming soon.');
    if (event?.target) {
      event.target.value = '';
    }
  }
}
