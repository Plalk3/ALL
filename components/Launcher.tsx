import React from 'react';
import { Truck, Users, Layout, Settings } from 'lucide-react';

interface LauncherProps {
  onSelectLedger: () => void;
  onSelectAttendance: () => void;
}

const Launcher: React.FC<LauncherProps> = ({ onSelectLedger, onSelectAttendance }) => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-900 relative overflow-hidden">
      {/* Animated Background Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/20 rounded-full blur-[120px] animate-pulse"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-emerald-600/20 rounded-full blur-[120px] animate-pulse delay-700"></div>

      <div className="z-10 w-full max-w-4xl">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-3 mb-4">
             <div className="bg-blue-600 p-3 rounded-2xl shadow-2xl shadow-blue-500/20">
                <Layout className="w-10 h-10 text-white" />
             </div>
          </div>
          <h1 className="text-5xl font-black text-white mb-4 tracking-tight">منصة إدارة النقل</h1>
          <p className="text-slate-400 text-xl font-medium">اختر النظام الذي تريد العمل عليه</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Ohda (Ledger) Card */}
          <button 
            onClick={onSelectLedger}
            className="group relative bg-slate-800/50 backdrop-blur-xl border border-white/10 p-8 rounded-[2.5rem] text-right transition-all hover:scale-[1.02] hover:bg-slate-800 hover:border-blue-500/50 shadow-2xl"
          >
            <div className="flex flex-col h-full">
              <div className="mb-6 flex justify-between items-start">
                 <div className="bg-blue-500/10 p-4 rounded-3xl group-hover:bg-blue-500 transition-colors duration-500">
                    <Truck className="w-12 h-12 text-blue-500 group-hover:text-white transition-colors duration-500" />
                 </div>
                 <span className="text-slate-500 text-sm font-bold tracking-widest uppercase opacity-0 group-hover:opacity-100 transition-opacity">دخول الآن</span>
              </div>
              <h2 className="text-4xl font-black text-white mb-3">عُهدة</h2>
              <p className="text-slate-400 text-lg leading-relaxed mb-8">إدارة العهد المالية، فواتير المصاريف، وتسويات حسابات السائقين والسيارات.</p>
              <div className="mt-auto flex items-center gap-2 text-blue-400 font-bold group-hover:translate-x-[-8px] transition-transform">
                <span>فتح النظام</span>
                <div className="w-8 h-px bg-blue-400"></div>
              </div>
            </div>
          </button>

          {/* Tamam (Attendance) Card */}
          <button 
            onClick={onSelectAttendance}
            className="group relative bg-slate-800/50 backdrop-blur-xl border border-white/10 p-8 rounded-[2.5rem] text-right transition-all hover:scale-[1.02] hover:bg-slate-800 hover:border-emerald-500/50 shadow-2xl"
          >
            <div className="flex flex-col h-full">
              <div className="mb-6 flex justify-between items-start">
                 <div className="bg-emerald-500/10 p-4 rounded-3xl group-hover:bg-emerald-500 transition-colors duration-500">
                    <Users className="w-12 h-12 text-emerald-500 group-hover:text-white transition-colors duration-500" />
                 </div>
                 <span className="text-slate-500 text-sm font-bold tracking-widest uppercase opacity-0 group-hover:opacity-100 transition-opacity">دخول الآن</span>
              </div>
              <h2 className="text-4xl font-black text-white mb-3">تمام</h2>
              <p className="text-slate-400 text-lg leading-relaxed mb-8">نظام حضور وانصراف الموظفين، مأموريات الصعيد، الورديات، والإجازات السنوية.</p>
              <div className="mt-auto flex items-center gap-2 text-emerald-400 font-bold group-hover:translate-x-[-8px] transition-transform">
                <span>فتح النظام</span>
                <div className="w-8 h-px bg-emerald-400"></div>
              </div>
            </div>
          </button>
        </div>

        <div className="mt-16 pt-8 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-4 text-slate-500 text-sm font-medium">
           <div className="flex items-center gap-4">
              <span>© 2025 نظام أبو عمر المتكامل</span>
              <span className="w-1.5 h-1.5 rounded-full bg-slate-700"></span>
              <span>جميع الحقوق محفوظة</span>
           </div>
           <button className="flex items-center gap-2 hover:text-white transition-colors">
              <Settings className="w-4 h-4" />
              <span>الإعدادات العامة</span>
           </button>
        </div>
      </div>
    </div>
  );
};

export default Launcher;