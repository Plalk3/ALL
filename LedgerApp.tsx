import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Plus, 
  FileSpreadsheet, 
  Download, 
  Wallet, 
  Truck,
  Code,
  Save,
  UploadCloud,
  Search,
  Filter,
  Calendar,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowRight,
  FileJson
} from 'lucide-react';
import * as XLSX from 'xlsx';
import TransactionTable from './components/TransactionTable';
import TransactionForm from './components/TransactionForm';
import StatCard from './components/StatCard';
import { SourceCodeViewer } from './components/SourceCodeViewer';
import { Transaction, EXCEL_HEADERS, Expenses } from './types';
import { calculateTransaction, calculateCumulativeBalances, formatCurrency, getArabicDayName, getColumnValue } from './utils';

const INITIAL_DATA_RAW: any[] = [];
const INITIAL_DATA = INITIAL_DATA_RAW.map((d, i) => calculateTransaction({
  ...d,
  id: `init-${i}`,
  date: new Date().toISOString(),
  notes: ''
}));

interface LedgerAppProps {
  onBack: () => void;
}

const LedgerApp: React.FC<LedgerAppProps> = ({ onBack }) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [isCodeViewOpen, setIsCodeViewOpen] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'RED' | 'YELLOW' | 'GREEN'>('ALL');
  const [settlementDateFilter, setSettlementDateFilter] = useState('');
  const [activeColumnFilters, setActiveColumnFilters] = useState<Record<string, string[]>>({});
  const [manualCustody, setManualCustody] = useState<number | null>(null);

  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('abu_omar_transactions');
    const savedCustody = localStorage.getItem('abu_omar_manual_custody');
    if (saved) setTransactions(JSON.parse(saved));
    else setTransactions(INITIAL_DATA);
    if (savedCustody) setManualCustody(JSON.parse(savedCustody));
  }, []);

  useEffect(() => {
    localStorage.setItem('abu_omar_transactions', JSON.stringify(transactions));
    localStorage.setItem('abu_omar_manual_custody', JSON.stringify(manualCustody));
  }, [transactions, manualCustody]);

  const handleSaveTransaction = (transaction: Transaction) => {
    setTransactions(prev => {
      let updated;
      if (editingTransaction) {
        updated = prev.map(t => t.id === transaction.id ? transaction : t);
      } else {
        updated = [...prev, transaction];
      }
      setEditingTransaction(null);
      return updated;
    });
  };

  const handleDeleteTransaction = (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه الحركة؟')) {
      setTransactions(prev => prev.filter(t => t.id !== id));
    }
  };

  const handleEditTransaction = (transaction: Transaction) => {
    setEditingTransaction(transaction);
    setIsFormOpen(true);
  };

  const handleInlineCashUpdate = (id: string, val: number) => {
    setTransactions(prev => prev.map(t => {
      if (t.id === id) {
        return calculateTransaction({ ...t, cashRepayment: val });
      }
      return t;
    }));
  };

  const handleInlineCustodyUpdate = (id: string, val: number) => {
    setTransactions(prev => prev.map(t => {
      if (t.id === id) {
        return calculateTransaction({ ...t, custodyAmount: val });
      }
      return t;
    }));
  };

  const handleInlineExpenseUpdate = (id: string, field: keyof Expenses, val: number) => {
    setTransactions(prev => prev.map(t => {
      if (t.id === id) {
        return calculateTransaction({ 
          ...t, 
          expenses: { ...t.expenses, [field]: val }
        });
      }
      return t;
    }));
  };

  const handleInlineSettlementDateUpdate = (id: string, date: string) => {
    setTransactions(prev => prev.map(t => {
      if (t.id === id) {
        return { ...t, settlementDate: date };
      }
      return t;
    }));
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
      const headerRow = data[0] as string[];
      const offset = headerRow && (headerRow[0] === 'اليوم' || headerRow[0] === 'Day') ? 1 : 0;
      const newTransactions: Transaction[] = (data.slice(1) as any[]).map((row: any) => {
        const expenses = {
          roadTolls: Number(row[7 + offset]) || 0,
          scale: Number(row[8 + offset]) || 0,
          fuel: Number(row[9 + offset]) || 0,
          tips: Number(row[10 + offset]) || 0,
          trafficFines: Number(row[11 + offset]) || 0,
          maintenance: Number(row[12 + offset]) || 0,
        };
        const dateVal = row[0 + offset];
        const dateStr = dateVal ? new Date(dateVal).toISOString() : new Date().toISOString();
        const settlementVal = row[15 + offset];
        return calculateTransaction({
          date: dateStr,
          driverName: row[1 + offset] || '',
          vehicleNumber: row[2 + offset] || '',
          supervisor: row[3 + offset] || '',
          branchesCount: Number(row[4 + offset]) || 0,
          route: row[5 + offset] || '',
          custodyAmount: Number(row[6 + offset]) || 0,
          expenses,
          cashRepayment: Number(row[14 + offset]) || 0,
          settlementDate: settlementVal ? new Date(settlementVal).toISOString() : undefined,
          notes: row[18 + offset] || ''
        });
      });
      setTransactions(prev => [...prev, ...newTransactions]);
    };
    reader.readAsBinaryString(file);
  };

  const processedTransactions = useMemo(() => {
    let filtered = transactions;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(t => 
        (t.driverName || '').toLowerCase().includes(q) ||
        String(t.vehicleNumber || '').includes(q) ||
        (t.route || '').includes(q) ||
        (t.supervisor || '').includes(q)
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter(t => {
        if (statusFilter === 'YELLOW') return t.netBalance > 0;
        if (statusFilter === 'RED') return t.netBalance < 0;
        if (statusFilter === 'GREEN') return t.netBalance === 0;
        return true;
      });
    }
    if (settlementDateFilter) {
      filtered = filtered.filter(t => t.settlementDate && t.settlementDate.startsWith(settlementDateFilter));
    }
    return calculateCumulativeBalances(filtered);
  }, [transactions, searchQuery, statusFilter, settlementDateFilter]);

  const handleExportExcel = () => {
    const finalFilteredData = processedTransactions.filter(t => {
      return Object.entries(activeColumnFilters).every(([key, selectedValues]) => {
        const values = selectedValues as string[];
        if (!values || values.length === 0) return true; 
        const val = getColumnValue(t, key);
        return values.includes(val);
      });
    });
    const processedData = finalFilteredData.map(t => [
      getArabicDayName(t.date), t.date.split('T')[0], t.driverName, t.vehicleNumber, t.supervisor, t.branchesCount, t.route, t.custodyAmount, t.expenses.roadTolls, t.expenses.scale, t.expenses.fuel, t.expenses.tips, t.expenses.trafficFines, t.expenses.maintenance, t.totalExpenses, t.cashRepayment, t.settlementDate ? t.settlementDate.split('T')[0] : '', t.netBalance, t.cumulativeBalance, t.notes
    ]);
    const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS, ...processedData]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "العمليات");
    XLSX.writeFile(wb, "تقرير_حركات_السائقين.xlsx", { cellDates: true });
  };

  const stats = useMemo(() => {
    const totalCustody = transactions.reduce((acc, t) => acc + t.custodyAmount, 0);
    const totalDebt = transactions.reduce((acc, t) => t.netBalance < 0 ? acc + Math.abs(t.netBalance) : acc, 0);
    const totalCredit = transactions.reduce((acc, t) => t.netBalance > 0 ? acc + t.netBalance : acc, 0);
    const effectiveCustody = manualCustody !== null ? manualCustody : totalCustody;
    const calculatedCash = effectiveCustody - totalDebt;
    return { totalCustody: effectiveCustody, totalDebt, totalCredit, calculatedCash, originalTotalCustody: totalCustody };
  }, [transactions, manualCustody]);

  const isFiltered = !!searchQuery || statusFilter !== 'ALL' || !!settlementDateFilter || Object.keys(activeColumnFilters).length > 0;

  const handleBackupJson = () => {
    const data = {
      transactions: transactions,
      manualCustody: manualCustody,
      version: "3.0",
      timestamp: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ohda_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = JSON.parse(evt.target?.result as string);
        if (data.transactions && Array.isArray(data.transactions)) {
          if (window.confirm('سيتم استبدال جميع حركات العهدة الحالية بالنسخة الاحتياطية، هل أنت متأكد؟')) {
            setTransactions(data.transactions);
            if (data.manualCustody !== undefined) setManualCustody(data.manualCustody);
            alert('تم استعادة بيانات العهدة بنجاح');
          }
        } else {
          alert('ملف نسخة احتياطية غير صالح');
        }
      } catch (err) {
        alert('خطأ في معالجة الملف');
      }
    };
    reader.readAsText(file);
    if (restoreInputRef.current) restoreInputRef.current.value = '';
  };

  return (
    <div className="flex flex-col h-screen">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-[1920px] mx-auto px-4 py-2 flex flex-col xl:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full xl:w-auto justify-between xl:justify-start">
            <div className="flex items-center gap-3">
              <button onClick={onBack} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <ArrowRight className="w-6 h-6 text-slate-600" />
              </button>
              <div className="bg-blue-600 p-2 rounded-lg shadow-lg shadow-blue-200">
                <Truck className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-2xl font-black text-slate-800 tracking-tight">عُهدة</h1>
            </div>

            <div className="flex gap-2 mr-4">
               <button onClick={handleBackupJson} className="p-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg transition-all shadow-sm" title="نسخة احتياطية JSON">
                  <Save className="w-5 h-5" />
               </button>
               <label className="p-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg transition-all shadow-sm cursor-pointer" title="استعادة من JSON">
                  <UploadCloud className="w-5 h-5" />
                  <input type="file" ref={restoreInputRef} onChange={handleRestoreJson} className="hidden" accept=".json" />
               </label>
            </div>
          </div>

          <div className="flex-1 flex flex-col md:flex-row items-center gap-3 w-full">
             <div className="relative group w-full md:w-1/3">
                <input type="text" placeholder="بحث..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full bg-slate-100 border-2 border-transparent focus:bg-white focus:border-blue-500 rounded-lg px-10 py-2 text-base transition-all outline-none text-slate-800" />
                <Search className="w-5 h-5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
             </div>
             <div className="relative w-full md:w-1/4">
               <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className="w-full appearance-none bg-slate-100 border-2 border-transparent focus:bg-white focus:border-blue-500 rounded-lg pr-10 pl-4 py-2 text-base text-slate-700 font-medium cursor-pointer">
                 <option value="ALL">كل الحالات</option>
                 <option value="YELLOW">له</option>
                 <option value="RED">عليه</option>
                 <option value="GREEN">خالص</option>
               </select>
               <Filter className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
             </div>
             <div className="relative w-full md:w-1/4">
               <input type="date" value={settlementDateFilter} onChange={(e) => setSettlementDateFilter(e.target.value)} className="w-full bg-slate-100 border-2 border-transparent focus:bg-white focus:border-blue-500 rounded-lg pr-10 pl-4 py-2 text-base text-slate-700 font-medium" />
               <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
             </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto xl:overflow-visible pb-2 xl:pb-0">
            <button onClick={() => setIsCodeViewOpen(true)} className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-all" title="كود المصدر"><Code className="w-5 h-5" /></button>
            
            <label className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer transition-all shadow-sm text-sm font-bold whitespace-nowrap">
              <UploadCloud className="w-4 h-4 text-emerald-600" />
              <span>استيراد Excel</span>
              <input type="file" accept=".xlsx, .xls" onChange={handleImportExcel} className="hidden" />
            </label>

            <button onClick={handleExportExcel} className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 transition-all shadow-sm text-sm font-bold whitespace-nowrap">
              <Download className="w-4 h-4 text-blue-600" />
              <span>تصدير Excel</span>
            </button>
            
            <button onClick={() => { setEditingTransaction(null); setIsFormOpen(true); }} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all text-sm font-bold whitespace-nowrap">
              <Plus className="w-5 h-5" />
              <span>حركة جديدة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto max-w-[1920px] mx-auto px-4 py-4 space-y-4 w-full">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="العهد" value={manualCustody !== null ? manualCustody.toString() : stats.originalTotalCustody.toString()} icon={Wallet} colorClass="bg-blue-500" isEditable={true} onChange={(val) => setManualCustody(val === '' ? null : Number(val))} />
          <StatCard title="إجمالي عليهم" value={formatCurrency(stats.totalDebt)} icon={ArrowDownCircle} colorClass="bg-red-500" />
          <StatCard title="إجمالي لهم" value={formatCurrency(stats.totalCredit)} icon={ArrowUpCircle} colorClass="bg-yellow-500" />
          <StatCard title="الفرق (نقدية متوقعة)" value={formatCurrency(stats.calculatedCash)} icon={Wallet} colorClass="bg-green-500" />
        </div>
        <TransactionTable 
          transactions={processedTransactions}
          onDelete={handleDeleteTransaction}
          onEdit={handleEditTransaction}
          onCashUpdate={handleInlineCashUpdate}
          onCustodyUpdate={handleInlineCustodyUpdate}
          onExpenseUpdate={handleInlineExpenseUpdate}
          onQuickAdd={handleSaveTransaction}
          onSettlementDateUpdate={handleInlineSettlementDateUpdate}
          isExternalFilter={isFiltered}
          activeFilters={activeColumnFilters}
          onFilterChange={setActiveColumnFilters}
        />
      </main>

      {isFormOpen && <TransactionForm initialData={editingTransaction} onSave={handleSaveTransaction} onClose={() => { setIsFormOpen(false); setEditingTransaction(null); }} />}
      {isCodeViewOpen && <SourceCodeViewer onClose={() => setIsCodeViewOpen(false)} />}
    </div>
  );
};

export default LedgerApp;