
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Transaction, BalanceStatus, Expenses } from '../types';
import { formatCurrency, formatDate, calculateTransaction, toArabicNumerals, getArabicDayName, evaluateMathExpression, getColumnValue } from '../utils';
import { Trash2, Edit, Check, ChevronUp, Filter, X, Search } from 'lucide-react';
import { DRIVER_NAMES } from '../drivers';

interface TransactionTableProps {
  transactions: Transaction[];
  onDelete: (id: string) => void;
  onEdit: (transaction: Transaction) => void;
  onCashUpdate: (id: string, value: number) => void;
  onCustodyUpdate: (id: string, value: number) => void;
  onExpenseUpdate: (id: string, field: keyof Expenses, value: number) => void;
  onQuickAdd: (transaction: Transaction) => void;
  onSettlementDateUpdate: (id: string, date: string) => void;
  isExternalFilter: boolean;
  activeFilters: Record<string, string[]>;
  onFilterChange: (filters: Record<string, string[]>) => void;
}

// InlineInput now supports Math expressions (e.g., "50+20")
const InlineInput = ({ value, onChange, className }: { value: number | string, onChange: (val: string) => void, className?: string }) => {
  const [localValue, setLocalValue] = useState<string>(value === 0 ? '' : String(value));

  // Sync with props if they change externally
  useEffect(() => {
    setLocalValue(value === 0 ? '' : String(value));
  }, [value]);

  const handleBlur = () => {
    const calculated = evaluateMathExpression(localValue);
    // Update local view with the calculated result
    setLocalValue(calculated === 0 ? '' : String(calculated));
    // Send valid number to parent
    onChange(String(calculated));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  return (
    <input 
      type="text" 
      dir="ltr"
      value={localValue} 
      placeholder="-"
      onChange={(e) => setLocalValue(e.target.value)} 
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={`w-full px-1 py-1 text-base text-center font-bold bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded focus:ring-1 focus:ring-blue-500 outline-none transition-all ${className || 'text-slate-800'}`} 
    />
  );
};

const TransactionTable: React.FC<TransactionTableProps> = ({ 
  transactions, 
  onDelete, 
  onEdit, 
  onCashUpdate, 
  onCustodyUpdate,
  onExpenseUpdate,
  onQuickAdd, 
  onSettlementDateUpdate, 
  isExternalFilter,
  activeFilters,
  onFilterChange
}) => {
  const defaultNewRow = {
    date: new Date().toISOString().split('T')[0],
    driverName: '',
    vehicleNumber: '',
    supervisor: '',
    branchesCount: '',
    route: '',
    custodyAmount: '',
    cashRepayment: '',
    expenses: { fuel: '', roadTolls: '', scale: '', maintenance: '', tips: '', trafficFines: '' },
    settlementDate: '',
    notes: ''
  };

  const [newRow, setNewRow] = useState(defaultNewRow);
  const [dailyManualInputs, setDailyManualInputs] = useState<Record<string, string>>({});
  const [dailySupervisorNames, setDailySupervisorNames] = useState<Record<string, string>>({});
  const [dailySupervisorCash, setDailySupervisorCash] = useState<Record<string, string>>({});
  
  const [visibleCount, setVisibleCount] = useState(50);
  
  const [openFilterColumn, setOpenFilterColumn] = useState<string | null>(null);
  const [filterSearchQuery, setFilterSearchQuery] = useState('');

  const handleLoadMore = () => {
    setVisibleCount(prev => prev + 50);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.filter-container')) return;
      setOpenFilterColumn(null);
      setFilterSearchQuery('');
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getUniqueValues = (key: string) => {
    const values = new Set<string>();
    transactions.forEach(t => {
      const val = getColumnValue(t, key);
      if (val !== undefined && val !== null) values.add(val);
    });
    return Array.from(values).sort();
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      return Object.entries(activeFilters).every(([key, selectedValues]) => {
        const values = selectedValues as string[];
        if (!values || values.length === 0) return true; 
        const val = getColumnValue(t, key);
        return values.includes(val);
      });
    });
  }, [transactions, activeFilters]);

  const isFiltering = isExternalFilter || Object.values(activeFilters).some((v: any) => v && v.length > 0);

  const visibleTransactions = useMemo(() => {
    if (filteredTransactions.length <= visibleCount) return filteredTransactions;
    return filteredTransactions.slice(filteredTransactions.length - visibleCount);
  }, [filteredTransactions, visibleCount]);

  // Handle calculation for new row inputs
  const calculateNewRowValue = (val: string) => evaluateMathExpression(val);

  const liveCalculations = useMemo(() => {
    const expenses = {
      fuel: evaluateMathExpression(newRow.expenses.fuel),
      roadTolls: evaluateMathExpression(newRow.expenses.roadTolls),
      scale: evaluateMathExpression(newRow.expenses.scale),
      maintenance: evaluateMathExpression(newRow.expenses.maintenance),
      tips: evaluateMathExpression(newRow.expenses.tips),
      trafficFines: evaluateMathExpression(newRow.expenses.trafficFines),
    };
    
    const totalExpenses = Object.values(expenses).reduce((a, b) => a + b, 0);
    const custody = evaluateMathExpression(newRow.custodyAmount);
    const cash = evaluateMathExpression(newRow.cashRepayment);
    const netBalance = (totalExpenses + cash) - custody;

    return { totalExpenses, netBalance };
  }, [newRow]);

  const dailyTotals = useMemo(() => {
    if (isFiltering) return {};
    
    const totals: Record<string, any> = {};
    filteredTransactions.forEach(t => {
      const dateKey = t.date.split('T')[0];
      if (!totals[dateKey]) {
        totals[dateKey] = {
          custody: 0, ahmedCustody: 0, fuel: 0, roadTolls: 0, scale: 0, 
          maintenance: 0, tips: 0, trafficFines: 0, totalExpenses: 0, 
          cashRepayment: 0, netBalance: 0
        };
      }
      totals[dateKey].custody += t.custodyAmount;
      if (t.supervisor && t.supervisor.includes('احمد')) {
        totals[dateKey].ahmedCustody += t.custodyAmount;
      }
      totals[dateKey].fuel += (t.expenses.fuel || 0);
      totals[dateKey].roadTolls += (t.expenses.roadTolls || 0);
      totals[dateKey].scale += (t.expenses.scale || 0);
      totals[dateKey].maintenance += (t.expenses.maintenance || 0);
      totals[dateKey].tips += (t.expenses.tips || 0);
      totals[dateKey].trafficFines += (t.expenses.trafficFines || 0);
      totals[dateKey].totalExpenses += t.totalExpenses;
      totals[dateKey].cashRepayment += (t.cashRepayment || 0);
      totals[dateKey].netBalance += t.netBalance;
    });
    return totals;
  }, [filteredTransactions, isFiltering]);

  const grandTotal = useMemo(() => {
      if (!isFiltering) return null;
      return filteredTransactions.reduce((acc, t) => ({
          custody: acc.custody + t.custodyAmount,
          roadTolls: acc.roadTolls + (t.expenses.roadTolls || 0),
          scale: acc.scale + (t.expenses.scale || 0),
          fuel: acc.fuel + (t.expenses.fuel || 0),
          tips: acc.tips + (t.expenses.tips || 0),
          trafficFines: acc.trafficFines + (t.expenses.trafficFines || 0),
          maintenance: acc.maintenance + (t.expenses.maintenance || 0),
          totalExpenses: acc.totalExpenses + t.totalExpenses,
          cashRepayment: acc.cashRepayment + (t.cashRepayment || 0),
          netBalance: acc.netBalance + t.netBalance
      }), { custody: 0, roadTolls: 0, scale: 0, fuel: 0, tips: 0, trafficFines: 0, maintenance: 0, totalExpenses: 0, cashRepayment: 0, netBalance: 0 });
  }, [filteredTransactions, isFiltering]);

  const handleQuickSave = () => {
    if (!newRow.driverName) return;

    let finalSettlementDate = undefined;
    if (newRow.settlementDate) {
        finalSettlementDate = newRow.settlementDate;
    } else if (liveCalculations.netBalance === 0) {
        finalSettlementDate = newRow.date;
    }

    const transaction = calculateTransaction({
      date: newRow.date,
      driverName: newRow.driverName,
      vehicleNumber: newRow.vehicleNumber,
      supervisor: newRow.supervisor,
      branchesCount: Number(newRow.branchesCount) || 0,
      route: newRow.route,
      custodyAmount: calculateNewRowValue(String(newRow.custodyAmount)),
      cashRepayment: calculateNewRowValue(String(newRow.cashRepayment)),
      settlementDate: finalSettlementDate,
      expenses: {
        fuel: calculateNewRowValue(String(newRow.expenses.fuel)),
        roadTolls: calculateNewRowValue(String(newRow.expenses.roadTolls)),
        scale: calculateNewRowValue(String(newRow.expenses.scale)),
        maintenance: calculateNewRowValue(String(newRow.expenses.maintenance)),
        tips: calculateNewRowValue(String(newRow.expenses.tips)),
        trafficFines: calculateNewRowValue(String(newRow.expenses.trafficFines)),
      },
      notes: newRow.notes
    });
    onQuickAdd(transaction);
    setNewRow(defaultNewRow);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleQuickSave();
  };

  const updateNewRow = (field: string, value: any) => setNewRow(prev => ({ ...prev, [field]: value }));
  const updateNewExpense = (field: keyof Expenses, value: any) => setNewRow(prev => ({ ...prev, expenses: { ...prev.expenses, [field]: value } }));

  const toggleFilter = (key: string, value: string) => {
    // We update via prop
    const current = activeFilters[key];
    const allValues = getUniqueValues(key);
    const currentSelection = current === undefined ? allValues : current;
    
    let newSelection;
    if (currentSelection.includes(value)) {
       newSelection = currentSelection.filter(v => v !== value);
    } else {
       newSelection = [...currentSelection, value];
    }

    const newFilters = { ...activeFilters };
    if (newSelection.length === allValues.length) {
        delete newFilters[key];
    } else {
        newFilters[key] = newSelection;
    }
    onFilterChange(newFilters);
  };

  // Helper for bottom input row
  const NewRowInput = ({ value, onChange, placeholder, className }: any) => (
    <input 
      type="text" 
      dir="ltr"
      placeholder={placeholder} 
      value={value} 
      onChange={e => onChange(e.target.value)} 
      onBlur={(e) => {
        // Calculate on blur for the add row
        const val = evaluateMathExpression(e.target.value);
        onChange(val === 0 ? '' : val);
      }}
      onKeyDown={handleKeyDown} 
      className={className || inputStyle} 
    />
  );

  const FilterHeader = ({ label, columnKey, width, className }: { label: string, columnKey: string, width: string, className?: string }) => {
    const uniqueValues = useMemo(() => getUniqueValues(columnKey), [transactions, columnKey]);
    
    // Safety check for toLowerCase on potentially non-string values
    const filteredUniqueValues = useMemo(() => 
      uniqueValues.filter(v => String(v).toLowerCase().includes(filterSearchQuery.toLowerCase())),
      [uniqueValues, filterSearchQuery]
    );
    
    const isActive = activeFilters[columnKey] !== undefined;
    const isOpen = openFilterColumn === columnKey;
    const isAllSelected = activeFilters[columnKey] === undefined || activeFilters[columnKey].length === uniqueValues.length;

    const handleSelectAll = () => {
        if (isAllSelected) {
            onFilterChange({ ...activeFilters, [columnKey]: [] });
        } else {
            const { [columnKey]: _, ...rest } = activeFilters;
            onFilterChange(rest);
        }
    };

    return (
      <th className={`${width} px-1 py-2 text-center relative group ${className || ''}`}>
        <div className="flex items-center justify-center gap-1">
           <span>{label}</span>
           <button 
             onClick={(e) => { e.stopPropagation(); setOpenFilterColumn(isOpen ? null : columnKey); setFilterSearchQuery(''); }}
             className={`p-0.5 rounded hover:bg-slate-200 ${isActive ? 'text-blue-600 bg-blue-50' : 'text-slate-400 opacity-50 group-hover:opacity-100'}`}
           >
             <Filter className="w-3 h-3" strokeWidth={3} />
           </button>
        </div>
        
        {isOpen && (
           <div className="filter-container absolute top-full right-0 mt-1 w-56 bg-white rounded-lg shadow-xl border border-slate-200 z-50 text-right overflow-hidden flex flex-col max-h-80">
             <div className="p-2 border-b border-slate-700 bg-slate-900 flex flex-col gap-2 rounded-t-lg">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-300">تصفية {label}</span>
                  <button onClick={() => setOpenFilterColumn(null)}><X className="w-4 h-4 text-slate-400 hover:text-white" /></button>
                </div>
                {/* Search box with white font as requested */}
                <div className="relative">
                  <input 
                    autoFocus
                    type="text" 
                    placeholder="اكتب للبحث..."
                    value={filterSearchQuery}
                    onChange={(e) => setFilterSearchQuery(e.target.value)}
                    className="w-full text-xs p-2 pr-8 bg-slate-800 border border-slate-700 rounded outline-none focus:border-blue-500 text-white placeholder:text-slate-500 shadow-inner"
                  />
                  <Search className="w-3 h-3 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
             </div>
             <div className="overflow-y-auto flex-1 p-2 space-y-1 bg-white">
                {!filterSearchQuery && (
                  <label className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 p-1.5 rounded border-b border-slate-100 mb-1">
                      <input 
                          type="checkbox"
                          checked={isAllSelected}
                          onChange={handleSelectAll}
                          className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                      />
                      <span className="text-xs font-bold text-slate-800">اختيار الكل</span>
                  </label>
                )}

                {filteredUniqueValues.map(val => {
                   const isChecked = activeFilters[columnKey] === undefined || activeFilters[columnKey].includes(val);
                   return (
                     <label key={val} className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 p-1.5 rounded">
                       <input 
                         type="checkbox" 
                         checked={isChecked}
                         onChange={() => toggleFilter(columnKey, val)}
                         className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                       />
                       <span className="text-xs text-slate-700 truncate">{val === 'CREDIT' ? 'له' : val === 'DEBIT' ? 'عليه' : val === 'BALANCED' ? 'خالص' : val}</span>
                     </label>
                   )
                })}
                {filteredUniqueValues.length === 0 && <div className="text-center py-4 text-xs text-slate-400">لا توجد نتائج</div>}
             </div>
           </div>
        )}
      </th>
    );
  };

  const renderBalanceCell = (amount: number, status: string | BalanceStatus) => {
      let colorClass = "bg-green-100 text-green-900 font-bold border-green-300";
      let label = "خالص";
      if (amount > 0) {
        colorClass = "bg-yellow-100 text-yellow-900 font-bold border-yellow-300";
        label = "له";
      } else if (amount < 0) {
        colorClass = "bg-red-100 text-red-900 font-bold border-red-300";
        label = "عليه";
      }
      return (
        <div className={`px-1 py-1 rounded border text-center flex flex-col items-center justify-center w-full h-full ${colorClass}`}>
          <span className="text-base font-black leading-none">{formatCurrency(Math.abs(amount))}</span>
          <span className="text-[10px] opacity-80">{label}</span>
        </div>
      );
  };

  const inputStyle = "w-full text-base px-1 py-1 border border-slate-300 rounded bg-white text-slate-900 focus:ring-1 focus:ring-blue-500 outline-none transition-shadow placeholder:text-slate-400 text-center";

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col h-[calc(100vh-14rem)]">
      <datalist id="quick-driver-list">
        {DRIVER_NAMES.map(name => <option key={name} value={name} />)}
      </datalist>
      <div 
        dir="ltr"
        className={`overflow-auto flex-1 [&::-webkit-scrollbar]:w-3 [&::-webkit-scrollbar]:h-3 [&::-webkit-scrollbar-track]:bg-slate-100 [&::-webkit-scrollbar-thumb]:bg-slate-600 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-slate-700`}
      >
        <table dir="rtl" className="w-full text-sm text-right border-collapse relative">
          <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold sticky top-0 z-30 shadow-sm text-sm select-none">
            <tr>
              <FilterHeader label="اليوم" columnKey="day" width="w-24" />
              <FilterHeader label="التاريخ" columnKey="date" width="w-20" />
              <FilterHeader label="السيارة" columnKey="vehicleNumber" width="w-16" />
              <FilterHeader label="السائق" columnKey="driverName" width="w-24" />
              
              <FilterHeader label="المشرف" columnKey="supervisor" width="w-16" />
              <FilterHeader label="الفروع" columnKey="branchesCount" width="w-12" />
              <FilterHeader label="الخط" columnKey="route" width="w-16" />
              
              <FilterHeader label="العهدة" columnKey="custodyAmount" width="w-20" />
              
              <FilterHeader label="كارتة" columnKey="roadTolls" width="w-12" />
              <FilterHeader label="ميزان" columnKey="scale" width="w-12" />
              <FilterHeader label="سولار" columnKey="fuel" width="w-12" />
              <FilterHeader label="اكرامية" columnKey="tips" width="w-12" />
              <FilterHeader label="مصالحة" columnKey="trafficFines" width="w-12" />
              <FilterHeader label="صيانة" columnKey="maintenance" width="w-12" />
              <FilterHeader label="المصاريف" columnKey="totalExpenses" width="w-20" />
              
              <FilterHeader label="نقدي" columnKey="cashRepayment" width="min-w-[120px]" className="text-green-800 bg-green-50/50" />
              <FilterHeader label="ت. التسوية" columnKey="settlementDate" width="w-28" className="text-slate-700 bg-slate-50 text-xs" />

              <FilterHeader label="الصافي" columnKey="status" width="w-20" />
              <th className="px-1 py-2 w-20 text-center font-bold text-indigo-800 bg-indigo-50/50">تراكمي</th>
              <th className="px-1 py-2 w-32 text-center bg-slate-50">ملاحظات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-base">
             {visibleTransactions.length === 0 && (
                <tr><td colSpan={20} className="text-center py-8 text-slate-400">لا توجد بيانات تطابق التصفية الحالية</td></tr>
             )}
             {filteredTransactions.length > visibleCount && (
              <tr>
                <td colSpan={20} className="p-2 text-center bg-slate-50">
                  <button 
                    onClick={handleLoadMore}
                    className="flex items-center justify-center gap-2 mx-auto px-4 py-2 text-blue-600 font-bold hover:bg-blue-50 rounded-lg transition-colors text-sm"
                  >
                    <ChevronUp className="w-4 h-4" />
                    عرض المعاملات السابقة
                  </button>
                </td>
              </tr>
            )}
            {visibleTransactions.map((t, index) => {
              const cumBal = t.cumulativeBalance || 0;
              const dateKey = t.date.split('T')[0];
              const isNewDay = index > 0 && dateKey !== visibleTransactions[index - 1].date.split('T')[0];
              const isLastOfDay = index === visibleTransactions.length - 1 || dateKey !== visibleTransactions[index + 1].date.split('T')[0];
              
              const isAhmed = t.supervisor && t.supervisor.includes('احمد');

              let rowClass = "hover:bg-slate-50 transition-colors group";
              if (isAhmed) rowClass = "bg-amber-100 hover:bg-amber-200 transition-colors group";

              let driverColorClass = "text-slate-900";
              if (t.netBalance > 0) driverColorClass = "text-yellow-600";
              else if (t.netBalance < 0) driverColorClass = "text-red-600";
              else driverColorClass = "text-green-600";

              return (
                <React.Fragment key={t.id}>
                  <tr className={`${rowClass} ${isNewDay ? '!border-t-2 !border-slate-900' : ''}`}>
                    <td className="px-1 py-2 text-center text-slate-500 text-sm bg-slate-50/50">{getArabicDayName(t.date)}</td>
                    <td className="px-1 py-2 text-center text-sm">{formatDate(t.date)}</td>
                    <td className={`px-1 py-2 text-center font-bold text-slate-700 text-lg`}>{toArabicNumerals(t.vehicleNumber)}</td>
                    <td className={`px-1 py-2 text-center font-bold text-sm ${driverColorClass} break-words`}>{t.driverName}</td>
                    
                    <td className="px-1 py-2 text-center text-sm text-slate-700">{t.supervisor}</td>
                    <td className="px-1 py-2 text-center font-bold text-lg text-slate-900">{toArabicNumerals(t.branchesCount) || '-'}</td>
                    <td className="px-1 py-2 text-center text-sm">{t.route}</td>
                    
                    <td className="px-1 py-2 bg-blue-50/30">
                        <InlineInput value={t.custodyAmount} onChange={(v) => onCustodyUpdate(t.id, Number(v))} className="text-blue-700" />
                    </td>
                    
                    <td className="px-0.5 py-2"><InlineInput value={t.expenses.roadTolls} onChange={(v) => onExpenseUpdate(t.id, 'roadTolls', Number(v))} /></td>
                    <td className="px-0.5 py-2"><InlineInput value={t.expenses.scale} onChange={(v) => onExpenseUpdate(t.id, 'scale', Number(v))} /></td>
                    <td className="px-0.5 py-2"><InlineInput value={t.expenses.fuel} onChange={(v) => onExpenseUpdate(t.id, 'fuel', Number(v))} /></td>
                    <td className="px-0.5 py-2"><InlineInput value={t.expenses.tips} onChange={(v) => onExpenseUpdate(t.id, 'tips', Number(v))} /></td>
                    <td className="px-0.5 py-2"><InlineInput value={t.expenses.trafficFines} onChange={(v) => onExpenseUpdate(t.id, 'trafficFines', Number(v))} /></td>
                    <td className="px-0.5 py-2"><InlineInput value={t.expenses.maintenance} onChange={(v) => onExpenseUpdate(t.id, 'maintenance', Number(v))} /></td>

                    <td className="px-1 py-2 text-center font-bold text-slate-900 text-lg">{formatCurrency(t.totalExpenses)}</td>
                    
                    <td className="px-1 py-2 bg-green-50/30 min-w-[120px]">
                       <InlineInput value={t.cashRepayment} onChange={(v) => onCashUpdate(t.id, Number(v))} className="text-green-700 font-bold border-green-300 bg-white/50" />
                    </td>
                    <td className="px-1 py-2 text-center relative group w-full h-full min-h-[1.5rem]">
                        <input 
                            type="date" 
                            value={t.settlementDate ? t.settlementDate.split('T')[0] : ''} 
                            onChange={(e) => onSettlementDateUpdate(t.id, e.target.value)} 
                            className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10" 
                        />
                        <span className="text-sm text-slate-600 block text-center w-full h-full flex items-center justify-center pointer-events-none">
                            {formatDate(t.settlementDate)}
                        </span>
                    </td>
                    <td className="px-1 py-1">{renderBalanceCell(t.netBalance, t.status)}</td>
                    <td className="px-1 py-1 bg-indigo-50/20">{renderBalanceCell(cumBal, 'BALANCED')}</td>
                    
                    <td className="px-1 py-2 relative">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs text-slate-700 truncate w-full" title={t.notes}>{t.notes || '-'}</span>
                        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity absolute left-0 bg-white shadow-sm border rounded">
                          <button onClick={() => onEdit(t)} className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50"><Edit className="w-4 h-4" /></button>
                          <button onClick={() => onDelete(t.id)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </td>
                  </tr>
                  {!isFiltering && isLastOfDay && dailyTotals[dateKey] && (() => {
                     const total = dailyTotals[dateKey];
                     const adjustedCustody = total.custody - total.ahmedCustody;
                     const manualAmount = Number(dailyManualInputs[dateKey]) || 0;
                     const supervisorCash = Number(dailySupervisorCash[dateKey]) || 0;
                     const remaining = manualAmount - adjustedCustody;
                     const finalDifference = remaining - supervisorCash;

                     return (
                      <tr className="bg-slate-800 text-white font-bold border-t-2 border-slate-900 text-sm">
                         <td className="px-1 py-2 text-center" colSpan={7}>
                            <div className="flex items-center gap-4 justify-start px-2">
                               <span>{formatDate(t.date)}</span>
                               <span className="text-xs font-normal text-slate-300 opacity-75">بدون أحمد: {formatCurrency(adjustedCustody)}</span>
                               
                               <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-slate-400">اسم المشرف:</span>
                                  <input type="text" value={dailySupervisorNames[dateKey] || ''} onChange={(e) => setDailySupervisorNames(prev => ({...prev, [dateKey]: e.target.value}))} className="w-24 px-1 py-0.5 text-center text-slate-900 rounded font-normal bg-white text-xs border-none" placeholder="مناول" />
                               </div>
                            </div>
                         </td>
                         <td className="px-1 py-2 text-center text-lg text-blue-200">{formatCurrency(total.custody)}</td>
                         <td className="px-0.5 py-2 text-center text-base opacity-75">{toArabicNumerals(total.roadTolls)}</td>
                         <td className="px-0.5 py-2 text-center text-base opacity-75">{toArabicNumerals(total.scale)}</td>
                         <td className="px-0.5 py-2 text-center text-base opacity-75">{toArabicNumerals(total.fuel)}</td>
                         <td className="px-0.5 py-2 text-center text-base opacity-75">{toArabicNumerals(total.tips)}</td>
                         <td className="px-0.5 py-2 text-center text-base opacity-75">{toArabicNumerals(total.trafficFines)}</td>
                         <td className="px-0.5 py-2 text-center text-base opacity-75">{toArabicNumerals(total.maintenance)}</td>
                         <td className="px-1 py-2 text-center text-lg text-orange-200">{formatCurrency(total.totalExpenses)}</td>
                         <td className="px-1 py-2 text-center text-lg text-green-200 min-w-[120px]">{formatCurrency(total.cashRepayment)}</td>
                         <td colSpan={1}></td>
                         <td className="px-1 py-2 text-center" colSpan={4}>
                            <div className="flex items-center gap-1 justify-end px-1 text-xs">
                               
                               <div className="flex flex-col items-center"><span className="text-[10px] text-slate-400">يدوي</span><input type="number" value={dailyManualInputs[dateKey] || ''} onChange={(e) => setDailyManualInputs(prev => ({...prev, [dateKey]: e.target.value}))} className="w-16 px-1 py-0 text-center text-slate-900 rounded font-bold bg-white text-sm border-white text-black" placeholder="0" /></div>
                               
                               <span className="text-slate-500">-</span>
                               
                               <div className="flex flex-col items-center"><span className="text-[10px] text-slate-400">عهدة</span><span className="text-blue-200">{formatCurrency(adjustedCustody)}</span></div>
                               
                               <span className="text-slate-500">=</span>

                               <div className="flex flex-col items-center"><span className="text-[10px] text-slate-400">متبقي</span><span className={`text-base font-bold ${remaining < 0 ? 'text-green-400' : 'text-red-400'}`}>{formatCurrency(remaining)}</span></div>
                               
                               <span className="text-slate-500">-</span>

                               <div className="flex flex-col items-center"><span className="text-[10px] text-slate-400">نقدي مشرف</span><input type="number" value={dailySupervisorCash[dateKey] || ''} onChange={(e) => setDailySupervisorCash(prev => ({...prev, [dateKey]: e.target.value}))} className="w-16 px-1 py-0 text-center text-slate-900 rounded font-bold bg-white text-sm border-white text-black" placeholder="0" /></div>
                               
                               <span className="text-slate-500">=</span>
                               
                               <div className="flex flex-col items-center"><span className="text-[10px] text-slate-400">الفرق</span><span className={`text-base font-bold ${finalDifference > 0 ? 'text-red-400' : 'text-green-400'}`}>{formatCurrency(finalDifference)}</span></div>
                            </div>
                         </td>
                      </tr>
                     );
                  })()}
                </React.Fragment>
              );
            })}
            
            {isFiltering && grandTotal && (
               <tr className="bg-slate-900 text-white font-bold text-sm border-t-4 border-slate-700">
                  <td colSpan={7} className="px-4 py-3 text-center text-xl">إجمالي التصفية</td>
                  <td className="px-1 py-2 text-center text-xl text-blue-300">{formatCurrency(grandTotal.custody)}</td>
                  <td className="px-0.5 py-2 text-center text-lg text-slate-300">{toArabicNumerals(grandTotal.roadTolls)}</td>
                  <td className="px-0.5 py-2 text-center text-lg text-slate-300">{toArabicNumerals(grandTotal.scale)}</td>
                  <td className="px-0.5 py-2 text-center text-lg text-slate-300">{toArabicNumerals(grandTotal.fuel)}</td>
                  <td className="px-0.5 py-2 text-center text-lg text-slate-300">{toArabicNumerals(grandTotal.tips)}</td>
                  <td className="px-0.5 py-2 text-center text-lg text-slate-300">{toArabicNumerals(grandTotal.trafficFines)}</td>
                  <td className="px-0.5 py-2 text-center text-lg text-slate-300">{toArabicNumerals(grandTotal.maintenance)}</td>
                  <td className="px-1 py-2 text-center text-xl text-orange-300">{formatCurrency(grandTotal.totalExpenses)}</td>
                  <td className="px-1 py-2 text-center text-xl text-green-300 min-w-[120px]">{formatCurrency(grandTotal.cashRepayment)}</td>
                  <td colSpan={1}></td>
                  <td className="px-1 py-2 text-center text-xl">
                      <span className={grandTotal.netBalance > 0 ? 'text-yellow-300' : grandTotal.netBalance < 0 ? 'text-red-300' : 'text-green-300'}>
                         {formatCurrency(Math.abs(grandTotal.netBalance))}
                      </span>
                  </td>
                  <td colSpan={2}></td>
               </tr>
            )}

            <tr className="bg-white border-t border-slate-200 hover:bg-slate-50 transition-colors">
               <td className="px-1 py-2 text-center text-slate-400 text-sm">{newRow.date ? getArabicDayName(newRow.date) : '-'}</td>
               <td className="px-1 py-2"><input type="date" value={newRow.date} onChange={e => updateNewRow('date', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-1 py-2"><input type="text" placeholder="السيارة" value={newRow.vehicleNumber} onChange={e => updateNewRow('vehicleNumber', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-1 py-2"><input type="text" placeholder="السائق" list="quick-driver-list" value={newRow.driverName} onChange={e => updateNewRow('driverName', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               
               <td className="px-1 py-2"><input type="text" placeholder="مشرف" value={newRow.supervisor} onChange={e => updateNewRow('supervisor', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="#" value={newRow.branchesCount} onChange={e => updateNewRow('branchesCount', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-1 py-2"><input type="text" placeholder="خط" value={newRow.route} onChange={e => updateNewRow('route', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-1 py-2 bg-blue-50/30"><NewRowInput placeholder="عهدة" value={newRow.custodyAmount} onChange={(v: any) => updateNewRow('custodyAmount', v)} className={`${inputStyle} text-blue-700 font-bold`} /></td>
               <td className="px-0.5 py-2"><NewRowInput placeholder="ك" value={newRow.expenses.roadTolls} onChange={(v: any) => updateNewExpense('roadTolls', v)} className={inputStyle} /></td>
               <td className="px-0.5 py-2"><NewRowInput placeholder="م" value={newRow.expenses.scale} onChange={(v: any) => updateNewExpense('scale', v)} className={inputStyle} /></td>
               <td className="px-0.5 py-2"><NewRowInput placeholder="س" value={newRow.expenses.fuel} onChange={(v: any) => updateNewExpense('fuel', v)} className={inputStyle} /></td>
               {/* Fixed: Changed newRow.tips to newRow.expenses.tips */}
               <td className="px-0.5 py-2"><NewRowInput placeholder="إ" value={newRow.expenses.tips} onChange={(v: any) => updateNewExpense('tips', v)} className={inputStyle} /></td>
               <td className="px-0.5 py-2"><NewRowInput placeholder="م" value={newRow.expenses.trafficFines} onChange={(v: any) => updateNewExpense('trafficFines', v)} className={inputStyle} /></td>
               <td className="px-0.5 py-2"><NewRowInput placeholder="ص" value={newRow.expenses.maintenance} onChange={(v: any) => updateNewExpense('maintenance', v)} className={inputStyle} /></td>
               <td className="px-1 py-2 font-bold text-slate-900 text-center text-lg">{liveCalculations.totalExpenses > 0 ? formatCurrency(liveCalculations.totalExpenses) : '-'}</td>
               <td className="px-1 py-2 bg-green-50/30 min-w-[120px]"><NewRowInput placeholder="نقدي" value={newRow.cashRepayment} onChange={(v: any) => updateNewRow('cashRepayment', v)} className={`${inputStyle} text-green-700 font-bold border-green-300`} /></td>
               <td className="px-1 py-2 text-center text-slate-300">
                  <input type="date" value={newRow.settlementDate} onChange={e => updateNewRow('settlementDate', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-xs px-0`} />
               </td>
               <td className="px-1 py-2">
                 <div className={`px-1 py-1 rounded border text-center flex flex-col items-center justify-center w-full h-full ${liveCalculations.netBalance > 0 ? 'bg-yellow-100 text-yellow-900 font-bold border-yellow-300' : liveCalculations.netBalance < 0 ? 'bg-red-100 text-red-900 font-bold border-red-300' : 'bg-green-100 text-green-900 font-bold border-green-300'}`}>
                    <span className="text-base font-black leading-none">{liveCalculations.netBalance !== 0 ? formatCurrency(Math.abs(liveCalculations.netBalance)) : '-'}</span>
                    <span className="text-[10px] opacity-80 mt-0.5">{liveCalculations.netBalance > 0 ? 'له' : liveCalculations.netBalance < 0 ? 'عليه' : 'خالص'}</span>
                 </div>
               </td>
               <td className="px-1 py-2 text-center text-slate-300">-</td>
               <td className="px-1 py-2 relative flex items-center gap-1">
                 <input type="text" placeholder="ملاحظات" value={newRow.notes} onChange={e => updateNewRow('notes', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} />
                 <button onClick={handleQuickSave} disabled={!newRow.driverName} className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"><Check className="w-4 h-4" /></button>
               </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TransactionTable;
