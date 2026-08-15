import { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { 
  Loader2, 
  Download, 
  AlertCircle, 
  FileCode, 
  CheckCircle2, 
  AlertTriangle, 
  FileWarning, 
  ArrowLeft,
  Play,
  Zap,
  MinusCircle,
  RefreshCw,
  Search,
  Check
} from "lucide-react";
import Editor from "@monaco-editor/react";
import { cn } from "../lib/utils";

export default function Results() {
  const [results, setResults] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<any>(null);
  
  const [isConvertingSingle, setIsConvertingSingle] = useState(false);
  const [isConvertingRemaining, setIsConvertingRemaining] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "converted" | "skipped" | "warnings">("all");

  const projectId = localStorage.getItem("currentProjectId");
  const navigate = useNavigate();

  useEffect(() => {
    if (!projectId) {
      navigate("/upload");
      return;
    }

    const fetchResults = async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/results`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Hasil konversi belum tersedia atau belum selesai.");
        }
        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          throw new Error("Format respons server tidak sesuai.");
        }
        const data = await res.json();
        setResults(data);
        if (data.files && data.files.length > 0) {
          // Select first converted file, or first file
          const firstConverted = data.files.find((f: any) => f.status !== "SKIPPED") || data.files[0];
          setSelectedFile(firstConverted);
        }
      } catch (err: any) {
        setError(err.message || "Gagal memuat hasil konversi");
      } finally {
        setIsLoading(false);
      }
    };

    fetchResults();
  }, [projectId, navigate]);

  const convertSelectedPaths = async (paths: string[], isRemaining = false) => {
    if (!projectId) return;
    if (isRemaining) setIsConvertingRemaining(true);
    else setIsConvertingSingle(true);

    try {
      const res = await fetch(`/api/projects/${projectId}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedPaths: paths })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Gagal mengkonversi file");
      }

      const data = await res.json();
      if (data.results) {
        setResults(data.results);
        // If single file converted, update selectedFile with the newly converted result
        if (paths.length === 1) {
          const updated = data.results.files.find((f: any) => f.sourcePath === paths[0]);
          if (updated) setSelectedFile(updated);
        } else if (selectedFile) {
          const updated = data.results.files.find((f: any) => f.sourcePath === selectedFile.sourcePath);
          if (updated) setSelectedFile(updated);
        }
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setIsConvertingSingle(false);
      setIsConvertingRemaining(false);
    }
  };

  const downloadZip = () => {
     window.location.href = `/api/projects/${projectId}/download`;
  };

  const filteredFiles = useMemo(() => {
    if (!results?.files) return [];
    return results.files.filter((f: any) => {
      const matchesSearch = f.targetPath.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            f.sourcePath.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      if (filterTab === "converted") return f.status !== "SKIPPED";
      if (filterTab === "skipped") return f.status === "SKIPPED";
      if (filterTab === "warnings") return f.status === "CONVERTED_WITH_WARNINGS" || f.status === "MANUAL_REVIEW_REQUIRED" || f.status === "VALIDATION_FAILED";
      return true;
    });
  }, [results, searchQuery, filterTab]);

  const skippedFiles = useMemo(() => {
    if (!results?.files) return [];
    return results.files.filter((f: any) => f.status === "SKIPPED");
  }, [results]);

  if (isLoading) return <div className="p-8 flex items-center gap-3"><Loader2 className="animate-spin w-5 h-5 text-indigo-500" /> Loading results...</div>;
  if (error) return <div className="p-8 text-rose-500">Error: {error}</div>;

  return (
    <div className="h-full flex flex-col bg-[#0a0a0c]">
      {/* Header */}
      <div className="px-8 py-5 border-b border-slate-800 bg-[#0f0f12]/90 backdrop-blur-md flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white flex items-center gap-2.5">
            Hasil Konversi PHP 8.4
          </h1>
          <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-400 font-medium">
             <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> {results.summary.success} Berhasil</span>
             {results.summary.warnings > 0 && (
               <span className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> {results.summary.warnings} Warnings</span>
             )}
             {results.summary.manualReview > 0 && (
               <span className="flex items-center gap-1.5"><FileWarning className="w-3.5 h-3.5 text-orange-400" /> {results.summary.manualReview} Review</span>
             )}
             {results.summary.validationFailed > 0 && (
               <span className="flex items-center gap-1.5"><AlertCircle className="w-3.5 h-3.5 text-rose-400" /> {results.summary.validationFailed} Invalid Syntax</span>
             )}
             {results.summary.skipped > 0 && (
               <span className="flex items-center gap-1.5 text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700/60">
                 <MinusCircle className="w-3.5 h-3.5 text-slate-400" /> {results.summary.skipped} Dilewati (Skipped)
               </span>
             )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/analysis" className="px-4 py-2 bg-slate-800 text-slate-300 text-sm font-medium rounded-lg hover:bg-slate-700 transition-colors border border-slate-700 flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Kembali ke Seleksi File
          </Link>
          
          {skippedFiles.length > 0 && (
            <div className="flex items-center gap-2">
              {skippedFiles.length > 100 && (
                <button 
                  onClick={() => convertSelectedPaths(skippedFiles.slice(0, 100).map((f: any) => f.sourcePath), true)}
                  disabled={isConvertingRemaining}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600/20 text-indigo-300 hover:bg-indigo-600/30 text-xs font-medium rounded-lg border border-indigo-500/30 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isConvertingRemaining ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>Konversi 100 File Sisa</span>
                </button>
              )}
              
              <button 
                onClick={() => convertSelectedPaths(skippedFiles.map((f: any) => f.sourcePath), true)}
                disabled={isConvertingRemaining}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-600/20 text-amber-300 hover:bg-amber-600/30 text-xs font-medium rounded-lg border border-amber-500/30 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isConvertingRemaining ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5 fill-current" />
                )}
                <span>Konversi Semua Sisa ({skippedFiles.length})</span>
              </button>
            </div>
          )}

          <button onClick={downloadZip} className="flex items-center gap-2 px-5 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-500 transition-colors shadow-sm cursor-pointer">
            <Download className="w-4 h-4" /> Download PHP 8.4 ZIP
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar file list */}
        <div className="w-80 bg-[#151518] border-r border-slate-800 flex flex-col shrink-0">
          {/* Search and Tabs */}
          <div className="p-3 border-b border-slate-800 space-y-2 bg-[#121215]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari file hasil..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1 bg-[#0f0f12] border border-slate-800 rounded-md text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex items-center gap-1 text-[11px]">
              <button
                onClick={() => setFilterTab("all")}
                className={cn(
                  "px-2 py-0.5 rounded font-medium transition-colors",
                  filterTab === "all" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
                )}
              >
                Semua ({results.files.length})
              </button>
              <button
                onClick={() => setFilterTab("converted")}
                className={cn(
                  "px-2 py-0.5 rounded font-medium transition-colors",
                  filterTab === "converted" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
                )}
              >
                Terkonversi ({results.files.filter((f: any) => f.status !== "SKIPPED").length})
              </button>
              {results.summary.skipped > 0 && (
                <button
                  onClick={() => setFilterTab("skipped")}
                  className={cn(
                    "px-2 py-0.5 rounded font-medium transition-colors",
                    filterTab === "skipped" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  Skipped ({results.summary.skipped})
                </button>
              )}
            </div>
          </div>

          {/* List items */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredFiles.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">Tidak ada file yang cocok.</div>
            ) : (
              filteredFiles.map((file: any, i: number) => {
                let icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
                if (file.status === "SKIPPED") icon = <MinusCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
                else if (file.status === "VALIDATION_FAILED" || file.status === "FAILED") icon = <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />;
                else if (file.status === "MANUAL_REVIEW_REQUIRED") icon = <FileWarning className="w-3.5 h-3.5 text-orange-500 shrink-0" />;
                else if (file.status === "CONVERTED_WITH_WARNINGS") icon = <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />;

                const isSelected = selectedFile?.targetPath === file.targetPath;

                return (
                  <button
                    key={i}
                    onClick={() => setSelectedFile(file)}
                    className={cn(
                      "w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer",
                      isSelected ? "bg-indigo-600/15 text-indigo-300 font-medium border border-indigo-500/20" : "hover:bg-slate-800/40 text-slate-400"
                    )}
                  >
                    <div className="flex items-center gap-2 truncate min-w-0">
                      {icon}
                      <span className="truncate font-mono">{file.targetPath}</span>
                    </div>
                    {file.status === "SKIPPED" && (
                      <span className="text-[10px] px-1.5 py-0.2 bg-slate-800 border border-slate-700 rounded text-slate-400 shrink-0 font-sans">
                        Skipped
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Editor Area */}
        <div className="flex-1 flex flex-col overflow-hidden bg-[#0f0f12]">
          {selectedFile ? (
             selectedFile.status === "SKIPPED" ? (
               /* Skipped File Placeholder with Conversion Action */
               <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-lg mx-auto">
                 <div className="w-14 h-14 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400 mb-4 shadow-lg">
                   <MinusCircle className="w-7 h-7" />
                 </div>
                 <h2 className="text-xl font-semibold text-white mb-2">File Ini Belum Dikonversi</h2>
                 <p className="text-sm text-slate-400 mb-6 leading-relaxed">
                   File <span className="font-mono text-indigo-400 text-xs bg-slate-800/80 px-1.5 py-0.5 rounded">{selectedFile.sourcePath}</span> dilewati pada proses seleksi sebelumnya. Anda dapat mengkonversi file ini secara langsung sekarang.
                 </p>
                 <button
                   onClick={() => convertSelectedPaths([selectedFile.sourcePath])}
                   disabled={isConvertingSingle}
                   className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl transition-all shadow-md cursor-pointer disabled:opacity-50"
                 >
                   {isConvertingSingle ? (
                     <Loader2 className="w-4 h-4 animate-spin" />
                   ) : (
                     <Zap className="w-4 h-4 fill-current" />
                   )}
                   <span>{isConvertingSingle ? "Sedang Mengkonversi..." : "Konversi File Ini Sekarang"}</span>
                 </button>
               </div>
             ) : (
               <>
                 <div className="h-10 bg-slate-900/40 flex items-center px-4 text-slate-400 text-xs border-b border-slate-800 shrink-0 justify-between">
                   <div className="font-mono flex items-center gap-2">
                     <FileCode className="w-4 h-4 text-indigo-400" />
                     <span>{selectedFile.targetPath}</span>
                     <span className="text-slate-600">({selectedFile.sourcePath})</span>
                   </div>
                   <div className="flex items-center gap-3">
                      <button
                        onClick={() => convertSelectedPaths([selectedFile.sourcePath])}
                        disabled={isConvertingSingle}
                        title="Kompilasi / konversi ulang file ini"
                        className="flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 transition-colors"
                      >
                        <RefreshCw className={cn("w-3 h-3", isConvertingSingle && "animate-spin")} />
                        <span>Re-convert</span>
                      </button>

                      {selectedFile.isValidPhp ? (
                         <span className="text-emerald-400 flex items-center gap-1.5 font-medium"><CheckCircle2 className="w-3.5 h-3.5"/> PHP 8.4 Valid Syntax</span>
                      ) : (
                         <span className="text-rose-400 flex items-center gap-1.5 font-medium"><AlertCircle className="w-3.5 h-3.5"/> Invalid PHP Syntax</span>
                      )}
                   </div>
                 </div>
                 <div className="flex-1 overflow-hidden relative">
                    <Editor
                      height="100%"
                      defaultLanguage="php"
                      theme="vs-dark"
                      value={selectedFile.phpContent || ''}
                      options={{
                        readOnly: true,
                        minimap: { enabled: false },
                        fontSize: 14,
                        scrollBeyondLastLine: false,
                        wordWrap: "on"
                      }}
                    />
                 </div>
                 
                 {/* Warnings Panel */}
                 {(selectedFile.warnings?.length > 0 || selectedFile.parseError) && (
                   <div className="h-56 bg-[#151518] border-t border-slate-800 p-4 overflow-y-auto text-sm shrink-0">
                      <h3 className="text-slate-500 font-bold mb-3 uppercase tracking-wider text-[10px]">
                        Diagnostik & Warning ({selectedFile.warnings?.length || 0})
                      </h3>
                      {selectedFile.parseError && (
                         <div className="mb-2 p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg text-xs">
                            <span className="font-bold">Parse Error:</span> {selectedFile.parseError}
                         </div>
                      )}
                      <ul className="space-y-1.5 font-mono text-xs">
                         {selectedFile.warnings?.map((w: any, idx: number) => (
                            <li key={idx} className="flex items-start gap-2.5 text-amber-400/90 p-2 hover:bg-slate-800/50 rounded-lg">
                               <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
                               <div className="flex-1">
                                 <span className="text-slate-500 mr-2">Line {w.line || '?'}</span>
                                 <span>{w.message}</span>
                                 <span className="ml-2 text-[10px] border border-slate-700 bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">{w.construct}</span>
                               </div>
                            </li>
                         ))}
                      </ul>
                   </div>
                 )}
               </>
             )
          ) : (
             <div className="flex-1 flex items-center justify-center text-slate-600 text-sm">
               Pilih file dari sidebar untuk melihat kode PHP 8.4 yang dihasilkan.
             </div>
          )}
        </div>
      </div>
    </div>
  );
}
