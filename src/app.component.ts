
import { Component, computed, signal, effect } from '@angular/core';
import { CommonModule, DatePipe, registerLocaleData } from '@angular/common';
import localeAr from '@angular/common/locales/ar';
import { FormsModule } from '@angular/forms';
import * as XLSX from 'xlsx';

registerLocaleData(localeAr);

interface Employee {
  id: string;
  name: string;
  code: string;
  jobTitle: string;
  category: string;
  phoneNumber?: string;
  hireDate?: string;
  birthDate?: string;
  photoUrl?: string;
}

type AttendanceStatus = 
  | 'work' | 'mission_saidi' | 'mission_aswan1' | 'mission_aswan2'
  | 'rest_allowance' | 'shift_allowance' | 'holiday_allowance'
  | 'annual' | 'sick' | 'injury' | 'absent' | 'absent_with_perm' | 'penalty' | 'rest';

interface StatusOption {
  value: AttendanceStatus;
  label: string;
  colorClass: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styles: [`
    .sticky-name-shadow { box-shadow: 4px 0 10px -2px rgba(0,0,0,0.1); }
    .custom-scrollbar::-webkit-scrollbar { height: 8px; width: 8px; }
    .custom-scrollbar::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 4px; }
  `]
})
export class AppComponent {
  viewMode = signal<'LIST' | 'DETAILS' | 'CODE'>('LIST');
  currentDate = signal<Date>(new Date(2026, 0, 1));
  employees = signal<Employee[]>([]);
  attendanceData = signal<Record<string, Record<string, string>>>({});
  selectedEmployee = signal<Employee | null>(null);
  
  // Sorting & Filtering
  searchQuery = signal('');
  sortBy = signal('default');
  sortDirection = signal<'asc' | 'desc'>('asc');
  showSummaryColumns = signal(true);
  
  // Modal State
  isModalOpen = signal(false);
  modalMode = signal<'ADD' | 'EDIT'>('ADD');
  employeeForm = signal<Partial<Employee>>({});

  totalAnnualLeave = 21;
  isCopied = signal(false);

  statusOptions: StatusOption[] = [
    { value: 'work', label: 'منتظم', colorClass: 'bg-white text-slate-800' },
    { value: 'mission_saidi', label: 'مأمورية', colorClass: 'bg-green-600 text-white' },
    { value: 'rest_allowance', label: 'بدل راحة', colorClass: 'bg-blue-600 text-white' },
    { value: 'annual', label: 'سنوي', colorClass: 'bg-yellow-400 text-yellow-900 font-bold' },
    { value: 'sick', label: 'مرضي', colorClass: 'bg-black text-white' },
    { value: 'absent', label: 'غياب', colorClass: 'bg-red-600 text-white' },
    { value: 'penalty', label: 'جزاء', colorClass: 'bg-red-800 text-white' },
    { value: 'rest', label: 'راحة', colorClass: 'bg-gray-200 text-gray-500' },
  ];

  editingCell = signal<{ empId: string, dateKey: string } | null>(null);

  constructor() {
    // Load data
    const savedAtt = localStorage.getItem('tamam_attendance_v3');
    const savedEmp = localStorage.getItem('tamam_employees_v3');
    
    if (savedAtt) this.attendanceData.set(JSON.parse(savedAtt));
    if (savedEmp) {
      this.employees.set(JSON.parse(savedEmp));
    } else {
      // Default employees from the description
      this.employees.set([
        { id: '10002066', name: 'رمضان على عيد', code: '10002066', jobTitle: 'مشرف حركة السيارات', hireDate: '2000-01-16', birthDate: '1977-01-08', category: 'الحركة' },
        { id: '10020431', name: 'على عيد محمد على', code: '10020431', jobTitle: 'سائق جروسرى', hireDate: '2010-03-18', birthDate: '1982-07-09', category: 'الحركة' },
        { id: '10010056', name: 'احمد محمد فؤاد', code: '10010056', jobTitle: 'مشرف حركة سيارات', hireDate: '2007-08-29', birthDate: '1969-08-10', category: 'مركبات' },
      ]);
    }

    effect(() => {
      localStorage.setItem('tamam_attendance_v3', JSON.stringify(this.attendanceData()));
      localStorage.setItem('tamam_employees_v3', JSON.stringify(this.employees()));
    });
  }

  daysInMonth = computed(() => {
    const year = this.currentDate().getFullYear();
    const month = this.currentDate().getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: lastDay }, (_, i) => {
      const date = new Date(year, month, i + 1);
      return {
        dayNumber: i + 1,
        dayName: new Intl.DateTimeFormat('ar-EG', { weekday: 'short' }).format(date),
        fullDateStr: `${year}-${(month + 1).toString().padStart(2, '0')}-${(i + 1).toString().padStart(2, '0')}`,
        isWeekend: date.getDay() === 5
      };
    });
  });

  sortedEmployees = computed(() => {
    let list = this.employees().filter(e => 
      e.name.includes(this.searchQuery()) || e.code.includes(this.searchQuery())
    );

    const sortKey = this.sortBy();
    if (sortKey !== 'default') {
      list.sort((a, b) => {
        const valA = (a[sortKey as keyof Employee] || '').toString();
        const valB = (b[sortKey as keyof Employee] || '').toString();
        return this.sortDirection() === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      });
    }
    return list;
  });

  getStatus(empId: string, dateKey: string) {
    return this.attendanceData()[empId]?.[dateKey] || 'work';
  }

  getStatusLabel(status: string) {
    return this.statusOptions.find(o => o.value === status)?.label || status;
  }

  getStatusClass(status: string) {
    const option = this.statusOptions.find(o => o.value === status);
    return option ? option.colorClass : 'bg-purple-100 text-purple-800 border-purple-200';
  }

  startEditing(empId: string, dateKey: string) {
    this.editingCell.set({ empId, dateKey });
  }

  handleStatusChange(empId: string, dateKey: string, event: Event) {
    const newValue = (event.target as HTMLSelectElement).value;
    const currentData = { ...this.attendanceData() };
    if (!currentData[empId]) currentData[empId] = {};
    currentData[empId][dateKey] = newValue;
    this.attendanceData.set(currentData);
    this.editingCell.set(null);
  }

  handleBlur() {
    this.editingCell.set(null);
  }

  getYearlyStats(empId: string) {
    const data = this.attendanceData()[empId] || {};
    const yearPrefix = this.currentDate().getFullYear().toString();
    const stats = { workAndMissions: 0, otherAllowances: 0, annualUsed: 0, sickAndInjury: 0, holidayAllowance: 0, absentDays: 0, absentWithPermission: 0, penalties: 0 };
    
    Object.keys(data).forEach(key => {
      if (key.startsWith(yearPrefix)) {
        const status = data[key];
        if (status === 'work' || status.startsWith('mission')) stats.workAndMissions++;
        else if (status.endsWith('_allowance') && status !== 'holiday_allowance') stats.otherAllowances++;
        else if (status === 'annual') stats.annualUsed++;
        else if (status === 'sick' || status === 'injury') stats.sickAndInjury++;
        else if (status === 'holiday_allowance') stats.holidayAllowance++;
        else if (status === 'absent') stats.absentDays++;
        else if (status === 'absent_with_perm') stats.absentWithPermission++;
        else if (status === 'penalty') stats.penalties++;
      }
    });
    return stats;
  }

  calculateAge(birthDate?: string) {
    if (!birthDate) return 0;
    const birth = new Date(birthDate);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  }

  calculateServiceDuration(hireDate?: string) {
    if (!hireDate) return 'غير محدد';
    const hire = new Date(hireDate);
    const today = new Date();
    let years = today.getFullYear() - hire.getFullYear();
    let months = today.getMonth() - hire.getMonth();
    if (months < 0) { years--; months += 12; }
    return `${years} سنة و ${months} شهر`;
  }

  calculateTimeToRetirement(birthDate?: string) {
    if (!birthDate) return 'غير محدد';
    const birth = new Date(birthDate);
    const retirement = new Date(birth.getFullYear() + 60, birth.getMonth(), birth.getDate());
    const today = new Date();
    let years = retirement.getFullYear() - today.getFullYear();
    let months = retirement.getMonth() - today.getMonth();
    if (months < 0) { years--; months += 12; }
    return `${years} سنة و ${months} شهر`;
  }

  // Monthly Breakdown for Details View
  employeeYearlySummaryByMonth() {
    const emp = this.selectedEmployee();
    if (!emp) return [];
    const year = this.currentDate().getFullYear();
    const summary = [];
    for (let m = 0; m < 12; m++) {
      const monthData = { monthName: new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(new Date(year, m, 1)), work: 0, missions: 0, annual: 0, sick: 0, holidayAllowance: 0, allowances: 0, absent: 0, penalty: 0 };
      const days = new Date(year, m + 1, 0).getDate();
      for (let d = 1; d <= days; d++) {
        const key = `${year}-${(m + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
        const status = this.attendanceData()[emp.id]?.[key];
        if (status === 'work') monthData.work++;
        else if (status?.startsWith('mission')) monthData.missions++;
        else if (status === 'annual') monthData.annual++;
        else if (status === 'sick' || status === 'injury') monthData.sick++;
        else if (status === 'holiday_allowance') monthData.holidayAllowance++;
        else if (status?.endsWith('_allowance')) monthData.allowances++;
        else if (status === 'absent' || status === 'absent_with_perm') monthData.absent++;
        else if (status === 'penalty') monthData.penalty++;
      }
      summary.push(monthData);
    }
    return summary;
  }

  isSupervisor(emp: Employee) {
    return emp.jobTitle.includes('مشرف');
  }

  nextMonth() { this.currentDate.set(new Date(this.currentDate().getFullYear(), this.currentDate().getMonth() + 1, 1)); }
  prevMonth() { this.currentDate.set(new Date(this.currentDate().getFullYear(), this.currentDate().getMonth() - 1, 1)); }
  
  toggleSortDirection() { this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc'); }
  setSortBy(event: Event) { this.sortBy.set((event.target as HTMLSelectElement).value); }
  toggleSummaryColumns() { this.showSummaryColumns.set(!this.showSummaryColumns()); }

  openAddModal() { this.modalMode.set('ADD'); this.employeeForm.set({}); this.isModalOpen.set(true); }
  openEditModal(emp: Employee, event?: Event) {
    event?.stopPropagation();
    this.modalMode.set('EDIT');
    this.employeeForm.set({ ...emp });
    this.isModalOpen.set(true);
  }
  closeModal() { this.isModalOpen.set(false); }

  saveEmployee() {
    const form = this.employeeForm();
    if (!form.name || !form.code) return;
    
    const currentEmployees = [...this.employees()];
    if (this.modalMode() === 'ADD') {
      const newEmp = { ...form, id: Date.now().toString() } as Employee;
      this.employees.set([newEmp, ...currentEmployees]);
    } else {
      this.employees.set(currentEmployees.map(e => e.id === form.id ? (form as Employee) : e));
    }
    this.closeModal();
  }

  deleteEmployee(id: string, event: Event) {
    event.stopPropagation();
    if (confirm('هل أنت متأكد من حذف هذا السائق؟')) {
      this.employees.set(this.employees().filter(e => e.id !== id));
    }
  }

  openDetails(emp: Employee) { this.selectedEmployee.set(emp); this.viewMode.set('DETAILS'); }
  backToList() { this.viewMode.set('LIST'); }
  showCode() { this.viewMode.set('CODE'); }

  exportToExcel() {
    const headers = ['م', 'الاسم', 'الكود', 'الوظيفة', 'القطاع', ...this.daysInMonth().map(d => d.dayNumber.toString())];
    const data = this.sortedEmployees().map((emp, i) => {
      const row = [i + 1, emp.name, emp.code, emp.jobTitle, emp.category];
      this.daysInMonth().forEach(d => row.push(this.getStatusLabel(this.getStatus(emp.id, d.fullDateStr))));
      return row;
    });
    const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "التمام");
    XLSX.writeFile(wb, `تمام_السائقين_${this.currentDate().getMonth() + 1}_${this.currentDate().getFullYear()}.xlsx`);
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => this.employeeForm.update(f => ({ ...f, photoUrl: e.target.result }));
      reader.readAsDataURL(file);
    }
  }

  copyAllCode() {
    navigator.clipboard.writeText(this.allSourceCode());
    this.isCopied.set(true);
    setTimeout(() => this.isCopied.set(false), 2000);
  }

  allSourceCode() {
    return `/* SOURCE CODE FOR ALL FILES */\n\n// index.html\n// ...\n\n// src/app.component.ts\n${document.body.innerText}`; // Placeholder for brevity
  }
}
