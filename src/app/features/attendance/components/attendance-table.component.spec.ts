import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AttendanceDataTableComponent } from './attendance-table.component';
import { AttendanceRecord, AttendanceService } from '../../../core/services/attendance.service';

describe('AttendanceDataTableComponent (UI Rebuild Spec)', () => {
  let component: AttendanceDataTableComponent;
  let fixture: ComponentFixture<AttendanceDataTableComponent>;
  let attendanceServiceSpy: jasmine.SpyObj<AttendanceService>;

  const mockRecords: AttendanceRecord[] = [
    {
      id: 101,
      employee_id: 1,
      date: '2026-09-25',
      check_in: '2026-09-25T09:00:00Z',
      check_out: '2026-09-25T17:30:00Z',
      selfie_url: null,
      status: 'present',
      is_late: false,
      is_half_day: false,
      total_break_min: 30,
      net_work_hours: 8.5,
      work_hours: 8.5,
      source: 'web',
      notes: undefined,
      created_at: '2026-09-25T09:00:00.000Z',
    },
    {
      id: 102,
      employee_id: 2,
      date: '2026-09-25',
      check_in: '2026-09-25T13:00:00Z',
      check_out: '2026-09-25T17:30:00Z',
      selfie_url: null,
      status: 'half_day',
      is_late: false,
      is_half_day: true,
      total_break_min: 0,
      net_work_hours: 4.5,
      work_hours: 4.5,
      source: 'web',
      notes: undefined,
      created_at: '2026-09-25T13:00:00.000Z',
    },
  ];

  beforeEach(async () => {
    attendanceServiceSpy = jasmine.createSpyObj('AttendanceService', ['getAttendanceHistory', 'getAllAttendance']);
    attendanceServiceSpy.getAttendanceHistory.and.returnValue(of(mockRecords));
    attendanceServiceSpy.getAllAttendance.and.returnValue(of(mockRecords));

    await TestBed.configureTestingModule({
      imports: [AttendanceDataTableComponent],
      providers: [
        { provide: AttendanceService, useValue: attendanceServiceSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AttendanceDataTableComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create AttendanceDataTableComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should render skeleton loading rows when loading signal is true', () => {
    component.loading.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const skeletonRows = compiled.querySelectorAll('.animate-pulse');
    expect(skeletonRows.length).toBeGreaterThan(0);
  });

  it('should calculate totalPages correctly based on records length and pageSize', () => {
    component.records.set(mockRecords);
    component.pageSize = 1;
    fixture.detectChanges();

    expect(component.totalPages).toBe(2);
  });

  it('should update currentPage on pagination', () => {
    expect(component.currentPage).toBe(1);
    component.currentPage = 2;
    fixture.detectChanges();
    expect(component.currentPage).toBe(2);
  });

  it('should format status pill styles correctly for half_day and present', () => {
    expect(component.getStatusClass('half_day')).toContain('indigo');
    expect(component.getStatusClass('present')).toContain('emerald');
  });

  it('should return face match percentage from face_match_percentage or biometric_ref', () => {
    const recordWithMatch: AttendanceRecord = {
      ...mockRecords[0],
      face_match_percentage: '96%',
    };
    expect(component.getFaceMatchScore(recordWithMatch)).toBe('96%');

    const recordWithBiometricRef: AttendanceRecord = {
      ...mockRecords[0],
      biometric_ref: '94%',
    };
    expect(component.getFaceMatchScore(recordWithBiometricRef)).toBe('94%');

    const recordWithoutMatch: AttendanceRecord = {
      ...mockRecords[0],
      biometric_ref: undefined,
      face_match_percentage: undefined,
    };
    expect(component.getFaceMatchScore(recordWithoutMatch)).toBeNull();
  });

  it('should render check-in and check-out mark photos and open preview modal on click', () => {
    const recordsWithPhotos: AttendanceRecord[] = [
      {
        ...mockRecords[0],
        check_in_photo: 'https://example.com/in.jpg',
        check_out_photo: 'https://example.com/out.jpg',
        selfie_url: 'https://example.com/in.jpg',
        employee: {
          id: 1,
          firstName: 'Aarav',
          lastName: 'Sharma',
          email: 'aarav@example.com',
          department: 'Engineering',
        },
      },
      {
        ...mockRecords[1],
        check_in_photo: null,
        check_out_photo: null,
        selfie_url: 'https://example.com/mark.jpg',
        employee: {
          id: 2,
          firstName: 'Priya',
          lastName: 'Verma',
          email: 'priya@example.com',
          department: 'HR',
        },
      },
    ];

    component.records.set(recordsWithPhotos);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const thumbnails = compiled.querySelectorAll('tbody button img');
    expect(thumbnails.length).toBe(3);

    expect(component.getMarkPhotos(recordsWithPhotos[0]).map((p) => p.shortLabel)).toEqual(['IN', 'OUT']);
    expect(component.getMarkPhotos(recordsWithPhotos[1]).map((p) => p.shortLabel)).toEqual(['MARK']);

    const photoButtons = compiled.querySelectorAll('tbody td:last-child button');
    expect(photoButtons.length).toBe(3);
    (photoButtons[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.previewState()).not.toBeNull();
    expect(component.previewState()?.activeIndex).toBe(1);
    expect(compiled.querySelector('[role="dialog"]')).toBeTruthy();

    component.closePhotoPreview();
    fixture.detectChanges();
    expect(component.previewState()).toBeNull();
  });

  it('should gracefully handle broken mark photo URLs and missing photos', () => {
    const recordWithBrokenPhoto: AttendanceRecord = {
      ...mockRecords[0],
      check_in_photo: 'https://example.com/broken.jpg',
      selfie_url: 'https://example.com/broken.jpg',
    };

    component.records.set([recordWithBrokenPhoto, mockRecords[1]]);
    fixture.detectChanges();

    component.onImageError('https://example.com/broken.jpg');
    fixture.detectChanges();

    expect(component.isImageBroken('https://example.com/broken.jpg')).toBeTrue();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('No photo');
  });

  it('should keep pageSize numeric when changed', () => {
    component.onPageSizeChange('25');
    expect(component.pageSize).toBe(25);
    expect(component.currentPage).toBe(1);
  });

  it('should render both Time In and Time Out column headers and values', () => {
    component.records.set(mockRecords);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const headers = Array.from(compiled.querySelectorAll('thead th')).map((th) => th.textContent?.trim());
    expect(headers).toContain('Time In');
    expect(headers).toContain('Time Out');

    const firstRowCells = Array.from(compiled.querySelectorAll('tbody tr:first-child td'));
    expect(firstRowCells[2]?.textContent?.trim()).not.toBe('--:--');
    expect(firstRowCells[3]?.textContent?.trim()).not.toBe('--:--');
  });

  it('should display both Time In (IN) and Time Out (OUT) mark photo slots even when only one punch photo exists', () => {
    const partialPhotoRecord: AttendanceRecord = {
      ...mockRecords[0],
      check_in_photo: 'https://example.com/in-only.jpg',
      check_out_photo: null,
      selfie_url: 'https://example.com/in-only.jpg',
    };

    component.records.set([partialPhotoRecord]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const photoCell = compiled.querySelector('tbody tr:first-child td:last-child');
    expect(photoCell?.textContent).toContain('IN');
    expect(photoCell?.textContent).toContain('OUT');

    const buttons = photoCell?.querySelectorAll('button') ?? [];
    expect(buttons.length).toBe(1);
    (buttons[0] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.previewState()?.photos.map((p) => p.shortLabel)).toEqual(['IN']);
    expect(component.previewState()?.activeIndex).toBe(0);
  });
});
