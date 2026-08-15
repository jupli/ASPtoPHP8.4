import { BrowserRouter as Router, Routes, Route, Link, useLocation } from "react-router-dom";
import { Upload, LayoutDashboard, Code, FileCode2, AlertCircle, Settings } from "lucide-react";
import { cn } from "./lib/utils";
import UploadProject from "./components/UploadProject";
import Dashboard from "./components/Dashboard";
import Analysis from "./components/Analysis";
import Results from "./components/Results";

function Sidebar() {
  const location = useLocation();
  const links = [
    { name: "Dashboard", path: "/", icon: LayoutDashboard },
    { name: "Upload Project", path: "/upload", icon: Upload },
    { name: "Analysis & Conversion", path: "/analysis", icon: Code },
    { name: "Results & Diff", path: "/results", icon: FileCode2 },
    { name: "Warnings & Logs", path: "/logs", icon: AlertCircle },
    { name: "Settings", path: "/settings", icon: Settings },
  ];

  return (
    <div className="w-64 bg-[#0f0f12] text-slate-300 h-screen flex flex-col border-r border-slate-800 shrink-0">
      <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
        <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center font-bold text-white">A</div>
        <h1 className="text-sm font-bold tracking-tight text-white">ASP2PHP <span className="text-indigo-400">8.4</span></h1>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        <div className="text-[10px] uppercase font-bold text-slate-500 mb-2 px-2">Migration Workflow</div>
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = location.pathname === link.path;
          return (
            <Link
              key={link.path}
              to={link.path}
              className={cn(
                "flex items-center gap-3 p-2 rounded-md text-sm font-medium transition-colors cursor-pointer",
                isActive 
                  ? "bg-indigo-600/10 text-indigo-400" 
                  : "hover:bg-slate-800/50 hover:text-slate-100 text-slate-300"
              )}
            >
              {isActive ? <span className="w-1 h-4 bg-indigo-500 rounded-full shrink-0"></span> : <span className="w-1 h-4 shrink-0"></span>}
              <Icon className="w-4 h-4 shrink-0" />
              <span>{link.name}</span>
            </Link>
          );
        })}
      </nav>
      <div className="p-4 border-t border-slate-800">
        <div className="bg-slate-900/50 rounded p-3 text-xs">
          <div className="flex justify-between mb-1">
            <span className="text-slate-500">Engine Status</span>
            <span className="text-emerald-400">Online</span>
          </div>
          <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
            <div className="bg-emerald-400 h-full w-[85%]"></div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <div className="flex h-screen bg-[#0a0a0c] text-slate-300 font-sans overflow-hidden">
        <Sidebar />
        <main className="flex-1 flex flex-col overflow-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/upload" element={<UploadProject />} />
            <Route path="/analysis" element={<Analysis />} />
            <Route path="/results" element={<Results />} />
            <Route path="/logs" element={<div className="p-8">Logs</div>} />
            <Route path="/settings" element={<div className="p-8">Settings</div>} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}
