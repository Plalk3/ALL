
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  ArrowRight, 
  ChevronLeft, 
  ChevronRight, 
  Download, 
  Search,
  Plus,
  Trash2,
  Edit,
  X,
  Camera,
  LayoutGrid,
  Tally5,
  Code,
  Clock,
  ArrowUp,
  ArrowDown,
  Calendar,
  Save,
  UploadCloud,
  FileJson,
  Phone
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ATTENDANCE_EMPLOYEES, STATUS_OPTIONS, Employee } from './attendanceData';
import { SourceCodeViewer } from './components/SourceCodeViewer';

interface AttendanceAppProps {
  onBack: () => void;
}

const AttendanceApp: React.FC<AttendanceAppProps> = ({ onBack }) => {
  const [viewMode, setViewMode] = useState<'LIST' | 'DETAILS' | 'CODE'>('LIST');
  const [currentDate, setCurrentDate] = useState(new Date(2026, 0, 1));
  const [attendanceData, setAttendanceData] = useState<Record<string, Record<string, string>>>({});
  const [employees, setEmployees] = useState<Employee[]>(ATTENDANCE_EMPLOYEES);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showSummary, setShowSummary] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'ADD' | 'EDIT'>('ADD');
  const [form, setForm] = useState<Partial<Employee>>({});
  const [sortBy, setSortBy] = useState('default');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [editingCell, setEditingCell] = useState<{ empId: string, dateKey: string } | null>(null);
  const [manualInputMode, setManualInputMode] = useState<{ empId: string, dateKey: string } | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedAtt = localStorage.getItem('tamam_v3_data');
    const savedEmp = localStorage.getItem('tamam_v3_employees');
    if (savedAtt) setAttendanceData(JSON.parse(savedAtt));
    if (savedEmp) setEmployees(JSON.parse(savedEmp));
  }, []);

  useEffect(() => {
    localStorage.setItem('tamam_v3_data', JSON.stringify(attendanceData));
    localStorage.setItem('tamam_v3_employees', JSON.stringify(employees));
  }, [attendanceData, employees]);

  const daysInMonth = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: lastDay }, (_, i) => {
      const date = new Date(year, month, i + 1);
      return {
        date,
        dayName: new Intl.DateTimeFormat('ar-EG', { weekday: 'short' }).format(date),
        dayNumber: i + 1,
        dateKey: `${year}-${(month + 1).toString().padStart(2, '0')}-${(i + 1).toString().padStart(2, '0')}`,
        isFriday: date.getDay() === 5
      };
    });
  }, [currentDate]);

  const filteredEmployees = useMemo(() => {
    let list = employees.filter(emp => {
      const name = emp.name || '';
      const code = emp.code || '';
      const matchesSearch = name.includes(searchQuery) || code.includes(searchQuery);
      const matchesCategory = categoryFilter === 'ALL' || emp.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });

    if (sortBy !== 'default') {
      list = [...list].sort((a, b) => {
        const valA = (a[sortBy as keyof Employee] || '').toString();
        const valB = (b[sortBy as keyof Employee] || '').toString();
        return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      });
    }
    return list;
  }, [employees, searchQuery, categoryFilter, sortBy, sortDirection]);

  const getStatus = (empId: string, dateKey: string, isFriday: boolean): string => {
    const savedValue = attendanceData[empId]?.[dateKey];
    if (savedValue) return savedValue;
    return isFriday ? 'rest' : 'work';
  };

  const getStatusLabel = (status: string) => {
    return STATUS_OPTIONS.find(o => o.value === status)?.label || status;
  };

  const getStatusClass = (status: string) => {
    return STATUS_OPTIONS.find(o => o.value === status)?.colorClass || 'bg-purple-200 text-purple-800 border-purple-300';
  };

  const handleStatusChange = (empId: string, dateKey: string, newValue: string) => {
    if (newValue === '_MANUAL_') {
      setManualInputMode({ empId, dateKey });
      setEditingCell(null);
      return;
    }
    saveStatus(empId, dateKey, newValue);
  };

  const saveStatus = (empId: string, dateKey: string, value: string) => {
    setAttendanceData(prev => ({
      ...prev,
      [empId]: { ...(prev[empId] || {}), [dateKey]: value }
    }));
    setEditingCell(null);
    setManualInputMode(null);
  };

  const getYearlyStats = (emp: Employee) => {
    const stats = { 
      workAndMissions: 0, 
      allowancesAndRests: 0, 
      annualUsed: 0, 
      annualRemaining: emp.annualBalance || 21,
      sickAndInjuries: 0, 
      holidayAllowance: 0, 
      absent: 0, 
      absentWithPerm: 0, 
      penalty: 0 
    };
    
    daysInMonth.forEach(d => {
      const status = getStatus(emp.id, d.dateKey, d.isFriday);
      if (status === 'work' || status.startsWith('mission')) {
        stats.workAndMissions++;
      } else if (status === 'rest' || (status.endsWith('_allowance') && status !== 'holiday_allowance')) {
        stats.allowancesAndRests++;
      } else if (status === 'annual') {
        stats.annualUsed++;
      } else if (status === 'sick' || status === 'injury') {
        stats.sickAndInjuries++;
      } else if (status === 'holiday_allowance') {
        stats.holidayAllowance++;
      } else if (status === 'absent') {
        stats.absent++;
      } else if (status === 'absent_with_perm') {
        stats.absentWithPerm++;
      } else if (status === 'penalty') {
        stats.penalty++;
      }
    });

    stats.annualRemaining = Math.max(0, (emp.annualBalance || 21) - stats.annualUsed);
    return stats;
  };

  const calculateAge = (dateStr?: string) => {
    if (!dateStr) return 0;
    const birth = new Date(dateStr);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
    return age;
  };

  const calculateService = (dateStr?: string) => {
    if (!dateStr) return '-';
    const hire = new Date(dateStr);
    const today = new Date();
    let years = today.getFullYear() - hire.getFullYear();
    let months = today.getMonth() - hire.getMonth();
    if (months < 0) { years--; months += 12; }
    return `${years} سنة و ${months} شهر`;
  };

  const calculateTimeToRetirement = (birthDate?: string) => {
    if (!birthDate) return '-';
    const birth = new Date(birthDate);
    const retirementYear = birth.getFullYear() + 60;
    const today = new Date();
    let years = retirementYear - today.getFullYear();
    let months = birth.getMonth() - today.getMonth();
    if (months < 0) { years--; months += 12; }
    return years > 0 ? `${years} سنة و ${months} شهر` : 'متقاعد';
  };

  const getMonthlyBreakdown = (emp: Employee) => {
    const year = currentDate.getFullYear();
    const months = Array.from({ length: 12 }, (_, i) => {
      const monthName = new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(new Date(year, i, 1));
      const mStats = { work: 0, missions: 0, annual: 0, sick: 0, holidayAllowance: 0, allowances: 0, absent: 0, penalty: 0 };
      const daysInMonthCount = new Date(year, i + 1, 0).getDate();
      
      for (let d = 1; d <= daysInMonthCount; d++) {
        const key = `${year}-${(i + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
        const isFri = new Date(year, i, d).getDay() === 5;
        const status = getStatus(emp.id, key, isFri);
        if (status === 'work') mStats.work++;
        else if (status?.startsWith('mission')) mStats.missions++;
        else if (status === 'annual') mStats.annual++;
        else if (status === 'sick' || status === 'injury') mStats.sick++;
        else if (status === 'holiday_allowance') mStats.holidayAllowance++;
        else if (status?.endsWith('_allowance')) mStats.allowances++;
        else if (status?.startsWith('absent')) mStats.absent++;
        else if (status === 'penalty') mStats.penalty++;
      }
      return { monthName, ...mStats };
    });
    return months;
  };

  const handleExport = () => {
    const headers = ['م', 'الاسم', 'الكود', 'الوظيفة', 'القطاع', 'رصيد السنوي', ...daysInMonth.map(d => d.dayNumber.toString())];
    const rows = filteredEmployees.map((emp, i) => {
      const row = [i + 1, emp.name, emp.code, emp.jobTitle, emp.category, emp.annualBalance];
      daysInMonth.forEach(d => row.push(getStatusLabel(getStatus(emp.id, d.dateKey, d.isFriday))));
      return row;
    });
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "التمام");
    XLSX.writeFile(wb, `تمام_${currentDate.getMonth() + 1}_${currentDate.getFullYear()}.xlsx`);
  };

  const saveEmployee = () => {
    if (!form.name || !form.code) return;
    const employeeData = { ...form, annualBalance: Number(form.annualBalance) || 21 } as Employee;
    
    let updatedList;
    if (modalMode === 'ADD') {
      const newEmp = { ...employeeData, id: Date.now().toString() };
      updatedList = [newEmp, ...employees];
    } else {
      updatedList = employees.map(e => e.id === form.id ? employeeData : e);
    }
    
    setEmployees(updatedList);
    
    // Update selected employee if we're editing the one currently viewed
    if (selectedEmployee && selectedEmployee.id === form.id) {
      setSelectedEmployee(employeeData);
    }
    
    setIsModalOpen(false);
  };

  const handleBackup = () => {
    const data = {
      attendance: attendanceData,
      employees: employees,
      version: "3.0",
      timestamp: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tamam_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = JSON.parse(evt.target?.result as string);
        if (data.attendance && data.employees) {
          if (window.confirm('سيتم استبدال جميع البيانات الحالية بالنسخة الاحتياطية، هل أنت متأكد؟')) {
            setAttendanceData(data.attendance);
            setEmployees(data.employees);
            alert('تم استعادة البيانات بنجاح');
          }
        } else {
          alert('ملف غير صالح');
        }
      } catch (err) {
        alert('خطأ في قراءة الملف');
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>, isModal: boolean = false) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const base64 = evt.target?.result as string;
        if (isModal) {
          setForm(prev => ({ ...prev, photoUrl: base64 }));
        } else if (selectedEmployee) {
          const updatedEmp = { ...selectedEmployee, photoUrl: base64 };
          setSelectedEmployee(updatedEmp);
          setEmployees(prev => prev.map(emp => emp.id === updatedEmp.id ? updatedEmp : emp));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-slate-50 font-sans" dir="rtl">
      {/* Header Toolbar */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-sm z-30 shrink-0">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
             <button onClick={viewMode === 'LIST' ? onBack : () => setViewMode('LIST')} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
               <ArrowRight className="w-6 h-6 text-slate-600" />
             </button>
             <h1 className="text-2xl font-black text-slate-800 hidden lg:block">برنامج تمام</h1>
          </div>
          
          <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
             <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))} className="p-2 hover:bg-white rounded-lg transition-all shadow-sm text-slate-500"><ChevronRight className="w-5 h-5" /></button>
             <span className="px-6 font-black text-slate-700 min-w-[150px] text-center text-lg">{currentDate.toLocaleString('ar-EG', { month: 'long', year: 'numeric' })}</span>
             <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))} className="p-2 hover:bg-white rounded-lg transition-all shadow-sm text-slate-500"><ChevronLeft className="w-5 h-5" /></button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex gap-2 mr-4 border-l pl-4 border-slate-200">
            <button onClick={handleBackup} className="flex items-center gap-2 px-3 py-2 bg-slate-800 text-white rounded-xl hover:bg-black font-bold text-sm shadow-sm transition-all" title="نسخة احتياطية">
              <Save className="w-4 h-4" />
              <span>نسخة احتياطية</span>
            </button>
            <label className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 font-bold text-sm shadow-sm transition-all cursor-pointer">
              <UploadCloud className="w-4 h-4" />
              <span>استعادة</span>
              <input type="file" ref={fileInputRef} onChange={handleRestore} className="hidden" accept=".json" />
            </label>
          </div>

          <button onClick={() => setShowSummary(!showSummary)} className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold border transition-all ${showSummary ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600'}`}>
            <LayoutGrid className="w-5 h-5" />
            <span>{showSummary ? 'إخفاء الملخص' : 'إظهار الملخص'}</span>
          </button>

          <button onClick={() => { setModalMode('ADD'); setForm({ annualBalance: 21 }); setIsModalOpen(true); }} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-bold shadow-lg shadow-blue-200 transition-all">
            <Plus className="w-5 h-5" />
            <span>إضافة سائق</span>
          </button>

          <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 font-bold shadow-lg shadow-green-200 transition-all">
            <Download className="w-5 h-5" />
            <span>تصدير Excel</span>
          </button>

          <button onClick={() => setViewMode('CODE')} className="p-2 text-slate-400 hover:text-indigo-600 transition-all">
             <Code className="w-6 h-6" />
          </button>
        </div>
      </header>

      {viewMode === 'LIST' ? (
        <>
          <div className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between z-20 shrink-0">
             <div className="flex items-center gap-4 flex-1">
                <div className="relative w-72">
                  <input type="text" placeholder="بحث بالاسم أو الكود..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-10 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all" />
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
                
                <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 outline-none">
                  <option value="ALL">كل الأقسام</option>
                  <option value="الحركة">الحركة</option>
                  <option value="مركبات">مركبات</option>
                  <option value="صيانة">صيانة</option>
                </select>

                <div className="flex items-center gap-2 border-r pr-4 border-slate-200">
                   <span className="text-xs font-bold text-gray-400">ترتيب:</span>
                   <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="bg-transparent border-none text-sm font-black text-slate-600 focus:ring-0 cursor-pointer">
                      <option value="default">افتراضي</option>
                      <option value="name">الاسم</option>
                      <option value="code">الكود</option>
                   </select>
                   <button onClick={() => setSortDirection(d => d === 'asc' ? 'desc' : 'asc')} className="p-1 hover:bg-slate-100 rounded">
                      {sortDirection === 'asc' ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                   </button>
                </div>
             </div>
          </div>

          <main className="flex-1 overflow-auto custom-scrollbar relative">
            <table className="min-w-full border-separate border-spacing-0 bg-white text-right">
              <thead className="sticky top-0 z-40 bg-gray-300 text-black shadow-md">
                <tr className="text-xl font-black tracking-tight leading-none h-16">
                  <th className="sticky right-0 z-50 bg-gray-300 p-2 border-b border-gray-400 w-12 text-center">#</th>
                  <th className="sticky right-12 z-50 bg-gray-300 p-2 border-b border-gray-400 min-w-[250px] sticky-name-shadow">الاسم الكامل</th>
                  <th className="p-2 border-b border-gray-400 bg-gray-200 text-slate-700 text-center w-28">كود الموظف</th>
                  <th className="p-2 border-b border-gray-400 bg-gray-200 text-slate-700 text-center w-32">الوظيفة</th>
                  
                  {showSummary && (
                    <>
                      <th className="p-2 border-b border-gray-400 bg-emerald-100 text-emerald-900 text-center w-28 whitespace-normal text-sm">عمل ومأموريات</th>
                      <th className="p-2 border-b border-gray-400 bg-blue-100 text-blue-900 text-center w-28 whitespace-normal text-sm">بدلات وراحات</th>
                      <th className="p-2 border-b border-gray-400 bg-yellow-100 text-yellow-900 text-center w-24 whitespace-normal text-sm">السنوي المستنفذ</th>
                      <th className="p-2 border-b border-gray-400 bg-teal-100 text-teal-900 text-center w-24 whitespace-normal text-sm">السنوي المتبقي</th>
                      <th className="p-2 border-b border-gray-400 bg-slate-100 text-slate-900 text-center w-24 whitespace-normal text-sm">مرضي وإصابات</th>
                      <th className="p-2 border-b border-gray-400 bg-blue-100 text-blue-900 text-center w-24 whitespace-normal text-sm">بدل عيد</th>
                      <th className="p-2 border-b border-gray-400 bg-red-100 text-red-900 text-center w-20 whitespace-normal text-sm">غياب</th>
                      <th className="p-2 border-b border-gray-400 bg-rose-100 text-rose-900 text-center w-24 whitespace-normal text-sm">غياب بإذن</th>
                      <th className="p-2 border-b border-gray-400 bg-orange-100 text-orange-900 text-center w-20 whitespace-normal text-sm">جزاءات</th>
                    </>
                  )}

                  {daysInMonth.map(d => (
                    <th key={d.dateKey} className={`min-w-[80px] border-b border-gray-400 text-center border-l border-gray-400 ${d.isFriday ? 'bg-red-400' : ''}`}>
                      <div className="flex flex-col py-1">
                        <span className="text-[10px] opacity-70 font-bold uppercase">{d.dayName}</span>
                        <span className="text-xl font-black tracking-widest">{d.dayNumber}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((emp, idx) => {
                  const stats = getYearlyStats(emp);
                  const isSupervisor = emp.jobTitle.includes('مشرف');
                  const rowBgClass = isSupervisor ? 'bg-slate-100' : 'bg-white';
                  
                  return (
                    <tr key={emp.id} className={`group transition-colors ${rowBgClass} hover:bg-blue-50/50`}>
                      <td className={`sticky right-0 z-30 p-3 border-b border-slate-100 text-center text-slate-400 font-mono text-xs transition-colors ${rowBgClass} group-hover:bg-blue-50`}>{idx + 1}</td>
                      <td className={`sticky right-12 z-30 p-3 border-b border-slate-100 sticky-name-shadow flex items-center justify-between gap-3 h-14 transition-colors ${rowBgClass} group-hover:bg-blue-50`}>
                        <div className="flex items-center gap-3 truncate">
                           <img src={emp.photoUrl || `https://i.pravatar.cc/40?u=${emp.id}`} className="w-9 h-9 rounded-lg object-cover border border-slate-200" alt="" />
                           <span onClick={() => { setSelectedEmployee(emp); setViewMode('DETAILS'); }} className="font-black text-slate-800 cursor-pointer hover:text-blue-600 truncate">{emp.name}</span>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                           <button onClick={() => { setModalMode('EDIT'); setForm(emp); setIsModalOpen(true); }} className="p-1.5 text-blue-500 hover:bg-blue-100 rounded-lg"><Edit className="w-3.5 h-3.5" /></button>
                           <button onClick={() => setEmployees(list => list.filter(e => e.id !== emp.id))} className="p-1.5 text-red-500 hover:bg-red-100 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                      
                      <td className="p-3 text-center border-b bg-gray-50 text-slate-600 font-bold text-xs truncate max-w-[130px]">{emp.code}</td>
                      <td className="p-3 text-center border-b bg-gray-50 text-slate-600 font-bold text-xs truncate max-w-[130px]">{emp.jobTitle}</td>

                      {showSummary && (
                        <>
                          <td className="p-3 text-center border-b bg-[#f0fdf4] font-black text-green-900 text-sm border-l border-green-50">{stats.workAndMissions || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#eff6ff] font-black text-blue-900 text-sm border-l border-blue-50">{stats.allowancesAndRests || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#fefce8] font-black text-yellow-900 text-sm border-l border-yellow-50">{stats.annualUsed || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#f0fdfa] font-black text-teal-900 text-sm border-l border-teal-50">{stats.annualRemaining || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#f9fafb] font-black text-slate-900 text-sm border-l border-slate-50">{stats.sickAndInjuries || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#eff6ff]/70 font-black text-blue-900 text-sm border-l border-blue-50">{stats.holidayAllowance || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#fef2f2] font-black text-red-900 text-sm border-l border-red-50">{stats.absent || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#fff1f2]/50 font-black text-red-800 text-sm border-l border-rose-50">{stats.absentWithPerm || '-'}</td>
                          <td className="p-3 text-center border-b bg-[#fff7ed] font-black text-orange-900 text-sm border-l border-orange-50">{stats.penalty || '-'}</td>
                        </>
                      )}

                      {daysInMonth.map(d => {
                        const status = getStatus(emp.id, d.dateKey, d.isFriday);
                        const isManualInput = manualInputMode?.empId === emp.id && manualInputMode?.dateKey === d.dateKey;
                        const isDropdownEditing = editingCell?.empId === emp.id && editingCell?.dateKey === d.dateKey;
                        const fridayCellBg = d.isFriday ? 'bg-[#fee2e2]/40' : '';
                        
                        const isManualValue = status && !STATUS_OPTIONS.some(o => o.value === status);
                        
                        return (
                          <td key={d.dateKey} className={`p-0 border-b border-l border-slate-100 h-14 min-w-[80px] ${fridayCellBg}`}>
                            {isManualInput ? (
                                <input 
                                  autoFocus
                                  type="text"
                                  className="w-full h-full text-[11px] font-black p-1 border-none outline-none text-center bg-blue-50"
                                  defaultValue={isManualValue ? status : ''}
                                  onBlur={(e) => saveStatus(emp.id, d.dateKey, e.target.value || 'work')}
                                  onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveStatus(emp.id, d.dateKey, (e.target as HTMLInputElement).value || 'work');
                                      if (e.key === 'Escape') setManualInputMode(null);
                                  }}
                                />
                            ) : isDropdownEditing ? (
                               <select 
                                 autoFocus
                                 className="w-full h-full text-[11px] font-black p-0 border-none outline-none text-center bg-white"
                                 value={isManualValue ? status : status}
                                 onChange={e => handleStatusChange(emp.id, d.dateKey, e.target.value)}
                                 onBlur={() => setEditingCell(null)}
                               >
                                  {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                  {isManualValue && <option value={status}>{status}</option>}
                                  <option value="_MANUAL_">يدوي...</option>
                               </select>
                            ) : (
                               <div 
                                 onClick={() => setEditingCell({ empId: emp.id, dateKey: d.dateKey })}
                                 className={`w-full h-full flex items-center justify-center text-[11px] font-black cursor-pointer transition-transform hover:scale-105 ${status === 'work' && d.isFriday ? 'text-slate-900' : getStatusClass(status)}`}
                                 title={getStatusLabel(status)}
                               >
                                  {getStatusLabel(status)}
                               </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </main>

          <footer className="bg-white border-t border-slate-200 p-4 shrink-0 flex items-center justify-between overflow-x-auto">
             <div className="flex gap-4">
                {STATUS_OPTIONS.map(opt => (
                  <div key={opt.value} className="flex items-center gap-2 px-3 py-1 rounded-lg border border-slate-100 bg-slate-50">
                    <div className={`w-3.5 h-3.5 rounded-full border shadow-inner ${opt.colorClass}`}></div>
                    <span className="text-[10px] font-black text-slate-600 whitespace-nowrap">{opt.label}</span>
                  </div>
                ))}
             </div>
             <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-4 whitespace-nowrap">نظام أبو عمر v3.0 • تمام</div>
          </footer>
        </>
      ) : viewMode === 'DETAILS' && selectedEmployee ? (
        <main className="flex-1 overflow-auto p-8 bg-slate-100 custom-scrollbar">
           <div className="max-w-6xl mx-auto space-y-8 animate-[fade-in_0.3s_ease-out]">
              <div className="flex items-center justify-between">
                <button onClick={() => setViewMode('LIST')} className="flex items-center gap-2 text-slate-600 hover:text-blue-600 font-black transition">
                  <ArrowRight className="w-6 h-6" /> العودة للجدول الرئيسي
                </button>

                <button 
                  onClick={() => { setModalMode('EDIT'); setForm(selectedEmployee); setIsModalOpen(true); }}
                  className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-full font-black hover:bg-blue-700 transition-all shadow-lg shadow-blue-200"
                >
                  <Edit className="w-5 h-5" />
                  <span>تعديل بيانات السائق</span>
                </button>
              </div>

              <div className="bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-200">
                 <div className="bg-white relative p-12 border-b border-slate-100">
                    <div className="flex items-center gap-12">
                       <div className="relative group">
                          <img 
                            src={selectedEmployee.photoUrl || `https://i.pravatar.cc/200?u=${selectedEmployee.id}`} 
                            className="w-44 h-44 rounded-[2.5rem] object-cover border-4 border-slate-100 shadow-xl transition-transform group-hover:scale-105" 
                            alt="" 
                          />
                          <button 
                            onClick={() => photoInputRef.current?.click()}
                            className="absolute bottom-2 left-2 p-3 bg-slate-900 text-white rounded-2xl shadow-lg opacity-0 group-hover:opacity-100 transition-all hover:bg-black"
                          >
                            <Camera className="w-6 h-6" />
                            <input type="file" ref={photoInputRef} className="hidden" accept="image/*" onChange={(e) => handlePhotoChange(e)} />
                          </button>
                       </div>
                       <div className="space-y-4 text-right flex-1">
                          <h2 className="text-5xl font-black text-slate-800 tracking-tight">{selectedEmployee.name}</h2>
                          <div className="flex items-center justify-end gap-4 text-slate-500 font-bold">
                             <span className="bg-blue-50 text-blue-600 px-6 py-2 rounded-full text-lg flex items-center gap-2 border border-blue-100"><Clock className="w-5 h-5" /> {selectedEmployee.jobTitle}</span>
                             <span className="text-xl">كود: <span className="text-slate-800 font-black">{selectedEmployee.code}</span></span>
                          </div>
                       </div>
                    </div>
                 </div>
                 
                 <div className="p-12 grid grid-cols-1 md:grid-cols-3 gap-10 bg-slate-50/30">
                    <div className="p-8 bg-white rounded-[2rem] border border-slate-200 shadow-sm space-y-4">
                       <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">البيانات الشخصية</h3>
                       <div className="flex justify-between items-center border-b border-slate-200/50 pb-3"><strong>تاريخ الميلاد</strong> <span className="font-bold text-slate-700">{selectedEmployee.birthDate || '-'}</span></div>
                       <div className="flex justify-between items-center border-b border-slate-200/50 pb-3"><strong>السن الحالي</strong> <span className="font-black text-slate-800 text-lg">{calculateAge(selectedEmployee.birthDate)} سنة</span></div>
                       <div className="space-y-2 pt-2">
                          <div className="flex justify-between items-center"><strong>رقم الهاتف 1</strong> <span className="font-bold text-slate-700 flex items-center gap-1"><Phone className="w-3 h-3" /> {selectedEmployee.phoneNumber || '-'}</span></div>
                          <div className="flex justify-between items-center"><strong>رقم الهاتف 2</strong> <span className="font-bold text-slate-700 flex items-center gap-1"><Phone className="w-3 h-3" /> {selectedEmployee.phoneNumber2 || '-'}</span></div>
                       </div>
                    </div>

                    <div className="p-8 bg-white rounded-[2rem] border border-slate-200 shadow-sm space-y-4">
                       <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">المعلومات الوظيفية</h3>
                       <div className="flex justify-between items-center border-b border-slate-200/50 pb-3"><strong>تاريخ التعيين</strong> <span className="font-bold text-slate-700">{selectedEmployee.hireDate || '-'}</span></div>
                       <div className="flex justify-between items-center border-b border-slate-200/50 pb-3"><strong>مدة الخدمة</strong> <span className="font-black text-emerald-700 text-lg">{calculateService(selectedEmployee.hireDate)}</span></div>
                       <div className="flex justify-between items-center"><strong>الوقت للتقاعد</strong> <span className="font-bold text-orange-600">{calculateTimeToRetirement(selectedEmployee.birthDate)}</span></div>
                    </div>

                    <div className="p-8 bg-slate-900 rounded-[2rem] text-white shadow-2xl flex flex-col justify-between">
                       <div className="flex justify-between items-start mb-6">
                          <div>
                             <h3 className="text-2xl font-black">الرصيد السنوي</h3>
                             <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">لعام {currentDate.getFullYear()}</p>
                          </div>
                          <Calendar className="w-8 h-8 text-slate-500" />
                       </div>
                       <div className="grid grid-cols-2 gap-4">
                          <div className="bg-white/10 p-4 rounded-2xl backdrop-blur-md border border-white/10">
                             <div className="text-3xl font-black text-yellow-400">{getYearlyStats(selectedEmployee).annualUsed}</div>
                             <div className="text-[10px] font-bold opacity-60">أيام مستهلكة</div>
                          </div>
                          <div className="bg-white/10 p-4 rounded-2xl backdrop-blur-md border border-white/10">
                             <div className="text-3xl font-black text-emerald-400">{getYearlyStats(selectedEmployee).annualRemaining}</div>
                             <div className="text-[10px] font-bold opacity-60">رصيد متبقي</div>
                          </div>
                       </div>
                    </div>
                 </div>
              </div>

              <div className="bg-white rounded-[2rem] shadow-xl p-10 border border-slate-200">
                 <h3 className="text-2xl font-black text-slate-800 mb-8 flex items-center gap-3"><Tally5 className="w-8 h-8 text-slate-400" /> تحليل الحضور الشهري لعام {currentDate.getFullYear()}</h3>
                 <div className="overflow-x-auto rounded-2xl border border-slate-100">
                    <table className="w-full text-center text-sm border-collapse">
                       <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase">
                          <tr>
                             <th className="p-4 border-b">الشهر</th>
                             <th className="p-4 border-b">التمام</th>
                             <th className="p-4 border-b">مأموريات</th>
                             <th className="p-4 border-b">سنوي</th>
                             <th className="p-4 border-b">مرضي</th>
                             <th className="p-4 border-b">بدل عيد</th>
                             <th className="p-4 border-b">بدلات أخرى</th>
                             <th className="p-4 border-b">غياب</th>
                             <th className="p-4 border-b">جزاءات</th>
                          </tr>
                       </thead>
                       <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
                          {getMonthlyBreakdown(selectedEmployee).map(m => (
                            <tr key={m.monthName} className="hover:bg-slate-50 transition-colors">
                               <td className="p-4 font-black text-slate-900 border-l">{m.monthName}</td>
                               <td className="p-4">{m.work || '-'}</td>
                               <td className="p-4">{m.missions || '-'}</td>
                               <td className="p-4 text-yellow-600">{m.annual || '-'}</td>
                               <td className="p-4 text-slate-800">{m.sick || '-'}</td>
                               <td className="p-4 text-blue-600">{m.holidayAllowance || '-'}</td>
                               <td className="p-4 text-blue-400 font-medium">{m.allowances || '-'}</td>
                               <td className="p-4 text-red-600">{m.absent || '-'}</td>
                               <td className="p-4 text-red-800">{m.penalty || '-'}</td>
                            </tr>
                          ))}
                       </tbody>
                    </table>
                 </div>
              </div>
           </div>
        </main>
      ) : (
        <SourceCodeViewer onClose={() => setViewMode('LIST')} />
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/60 backdrop-blur-md">
          <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-xl overflow-hidden animate-[scale-in_0.2s_ease-out]">
            <div className="px-8 py-6 bg-slate-800 flex justify-between items-center text-white">
               <h3 className="text-2xl font-black">{modalMode === 'ADD' ? 'إضافة سائق جديد' : 'تعديل البيانات'}</h3>
               <button onClick={() => setIsModalOpen(false)} className="hover:bg-white/20 p-2 rounded-xl transition-colors"><X className="w-8 h-8" /></button>
            </div>
            <div className="p-10 space-y-6 max-h-[80vh] overflow-y-auto custom-scrollbar">
               <div className="flex gap-6 items-start">
                  <div className="text-center space-y-3">
                     <div 
                        onClick={() => photoInputRef.current?.click()}
                        className="w-32 h-32 rounded-[2.5rem] bg-slate-100 flex items-center justify-center border-4 border-white shadow-xl overflow-hidden cursor-pointer group relative"
                     >
                        {form.photoUrl ? (
                          <img src={form.photoUrl} className="w-full h-full object-cover group-hover:opacity-75 transition-opacity" alt="" />
                        ) : (
                          <Camera className="w-10 h-10 text-slate-300 group-hover:text-slate-500 transition-colors" />
                        )}
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                           <Camera className="w-6 h-6 text-white" />
                        </div>
                        <input type="file" ref={photoInputRef} className="hidden" accept="image/*" onChange={(e) => handlePhotoChange(e, true)} />
                     </div>
                     <button onClick={() => photoInputRef.current?.click()} className="text-xs font-black text-slate-600 hover:underline">تغيير الصورة</button>
                  </div>
                  <div className="flex-1 space-y-4">
                     <div className="space-y-1">
                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">الاسم الثلاثي</label>
                        <input type="text" value={form.name || ''} onChange={e => setForm({...form, name: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 text-lg font-bold focus:ring-4 focus:ring-slate-100 transition-all outline-none" />
                     </div>
                     <div className="space-y-1">
                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">الكود الوظيفي</label>
                        <input type="text" value={form.code || ''} onChange={e => setForm({...form, code: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 text-lg font-mono font-black text-slate-700 focus:ring-4 focus:ring-slate-100 outline-none" />
                     </div>
                  </div>
               </div>
               <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-1">
                     <label className="text-xs font-black text-slate-400 uppercase">الوظيفة</label>
                     <input type="text" value={form.jobTitle || ''} onChange={e => setForm({...form, jobTitle: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 font-bold" />
                  </div>
                  <div className="space-y-1">
                     <label className="text-xs font-black text-slate-400 uppercase">القطاع</label>
                     <input type="text" value={form.category || ''} onChange={e => setForm({...form, category: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 font-bold" />
                  </div>
                  <div className="space-y-1">
                     <label className="text-xs font-black text-slate-400 uppercase">رقم الهاتف 1</label>
                     <input type="text" value={form.phoneNumber || ''} onChange={e => setForm({...form, phoneNumber: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 font-bold" placeholder="01xxxxxxxxx" />
                  </div>
                  <div className="space-y-1">
                     <label className="text-xs font-black text-slate-400 uppercase">رقم الهاتف 2</label>
                     <input type="text" value={form.phoneNumber2 || ''} onChange={e => setForm({...form, phoneNumber2: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 font-bold" placeholder="01xxxxxxxxx" />
                  </div>
                  <div className="space-y-1">
                     <label className="text-xs font-black text-slate-400 uppercase">تاريخ الميلاد</label>
                     <input type="date" value={form.birthDate || ''} onChange={e => setForm({...form, birthDate: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 font-bold" />
                  </div>
                  <div className="space-y-1">
                     <label className="text-xs font-black text-slate-400 uppercase">تاريخ التعيين</label>
                     <input type="date" value={form.hireDate || ''} onChange={e => setForm({...form, hireDate: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 font-bold" />
                  </div>
                  <div className="space-y-1 col-span-2">
                     <label className="text-xs font-black text-slate-600 uppercase tracking-widest flex items-center gap-2">
                        <Calendar className="w-4 h-4" /> رصيد السنوي (أيام)
                     </label>
                     <input type="number" value={form.annualBalance || ''} onChange={e => setForm({...form, annualBalance: Number(e.target.value)})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 font-black text-xl text-slate-700 focus:ring-4 focus:ring-slate-100 outline-none" />
                  </div>
               </div>
            </div>
            <div className="px-10 py-6 bg-slate-50 border-t border-slate-100 flex justify-end gap-4">
               <button onClick={() => setIsModalOpen(false)} className="px-8 py-3 text-slate-500 font-bold hover:bg-slate-200 rounded-2xl transition">إلغاء</button>
               <button onClick={saveEmployee} className="px-10 py-3 bg-slate-900 text-white font-black rounded-2xl hover:bg-black shadow-xl shadow-slate-200 active:scale-95 transition-all">حفظ البيانات</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AttendanceApp;
