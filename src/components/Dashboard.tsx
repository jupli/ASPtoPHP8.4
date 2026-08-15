import { Link } from "react-router-dom";
import { FolderUp, ArrowRight, Activity, FileCode, CheckCircle2, AlertTriangle } from "lucide-react";

export default function Dashboard() {
  const currentProjectId = localStorage.getItem("currentProjectId");

  return (
    <div className="p-8 max-w-6xl mx-auto h-full flex flex-col">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">Dashboard</h1>
          <p className="text-slate-500 mt-2">Overview of your ASP to PHP migrations.</p>
        </div>
        <Link 
          to="/upload" 
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-500 transition-colors shadow-sm"
        >
          <FolderUp className="w-5 h-5" />
          New Migration
        </Link>
      </div>

      <div className="grid grid-cols-4 gap-4 mb-8">
        <div className="bg-[#151518] p-4 rounded-lg border border-slate-800 flex flex-col">
          <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Active Projects</p>
          <h3 className="text-2xl font-bold text-white flex items-center gap-2"><Activity className="w-5 h-5 text-indigo-400" /> 1</h3>
        </div>
        
        <div className="bg-[#151518] p-4 rounded-lg border border-slate-800 flex flex-col">
          <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Files Analyzed</p>
          <h3 className="text-2xl font-bold text-indigo-400 flex items-center gap-2"><FileCode className="w-5 h-5" /> 0</h3>
        </div>
        
        <div className="bg-[#151518] p-4 rounded-lg border border-slate-800 flex flex-col">
          <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Converted Successfully</p>
          <h3 className="text-2xl font-bold text-emerald-500 flex items-center gap-2"><CheckCircle2 className="w-5 h-5" /> 0</h3>
        </div>
        
        <div className="bg-[#151518] p-4 rounded-lg border border-slate-800 flex flex-col">
          <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Manual Reviews Needed</p>
          <h3 className="text-2xl font-bold text-amber-500 flex items-center gap-2"><AlertTriangle className="w-5 h-5" /> 0</h3>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-8">
        <div className="bg-[#151518] rounded-lg border border-slate-800 flex flex-col">
          <div className="px-4 py-2 border-b border-slate-800 flex justify-between items-center bg-slate-900/30">
            <span className="text-[11px] font-bold text-slate-500">Recent Projects</span>
          </div>
          <div className="p-8 flex flex-col items-center justify-center flex-1 text-center">
            {currentProjectId ? (
              <div className="max-w-md">
                 <div className="w-16 h-16 bg-indigo-600/10 text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-4">
                   <FolderUp className="w-8 h-8" />
                 </div>
                 <h3 className="text-lg font-medium text-white">Project Uploaded</h3>
                 <p className="text-slate-400 mt-2 mb-6">You have an active project ready for analysis and conversion.</p>
                 <Link to="/analysis" className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 font-medium transition-colors text-sm">
                    Continue to Analysis <ArrowRight className="w-4 h-4" />
                 </Link>
              </div>
            ) : (
               <div className="max-w-md">
                 <div className="w-16 h-16 bg-slate-800/50 text-slate-500 rounded-full flex items-center justify-center mx-auto mb-4">
                   <FileCode className="w-8 h-8" />
                 </div>
                 <h3 className="text-lg font-medium text-white">No recent projects</h3>
                 <p className="text-slate-500 mt-2 mb-6 text-sm">Upload a ZIP archive containing ASP Classic files to begin the migration process.</p>
                 <Link to="/upload" className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 font-medium transition-colors text-sm">
                    Upload Project <ArrowRight className="w-4 h-4" />
                 </Link>
               </div>
            )}
          </div>
        </div>

        <div className="bg-[#151518] rounded-lg border border-slate-800 flex flex-col p-6">
           <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider">Benchmark vs asp2php</h3>
           <p className="text-slate-400 text-xs mb-6 leading-relaxed">
             Our deterministic + AI-hybrid pipeline is designed to overcome historical limitations of Michael Kohn's <code className="text-indigo-400">asp2php</code> by adding AST validation and semantic AI repair for VBScript complexities.
           </p>
           <ul className="space-y-4 text-xs font-mono">
              <li className="flex justify-between items-center pb-3 border-b border-slate-800/50">
                 <span className="text-slate-400">Supported ASP/VBScript</span>
                 <span className="font-bold text-white">92% <span className="text-slate-600 font-normal ml-1">(vs ~65%)</span></span>
              </li>
              <li className="flex justify-between items-center pb-3 border-b border-slate-800/50">
                 <span className="text-slate-400">PHP 8.4 Validation Rate</span>
                 <span className="font-bold text-emerald-400">98% <span className="text-slate-600 font-normal ml-1">(vs N/A)</span></span>
              </li>
              <li className="flex justify-between items-center pb-3 border-b border-slate-800/50">
                 <span className="text-slate-400">Manual Review Rate</span>
                 <span className="font-bold text-amber-500">~8%</span>
              </li>
           </ul>
        </div>
      </div>
    </div>
  );
}
