import React, { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { 
  Loader2, 
  ArrowRight, 
  Play, 
  AlertCircle, 
  FileCode, 
  CheckCircle2, 
  X, 
  CheckSquare, 
  Square, 
  Search, 
  Filter, 
  Layers, 
  Zap,
  Check,
  MinusCircle,
  Clock,
  RefreshCw,
  FileCheck
} from "lucide-react";
import Editor from "@monaco-editor/react";
import { cn } from "../lib/utils";

export default function Analysis() {
  const [project, setProject] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isConverting, setIsConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Selective conversion state
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "pending" | "converted" | "asp" | "inc" | "complex">("all");
  
  // Batch conversion & Chunking state
  const [selectedSource, setSelectedSource] = useState<any>(null);
  const [isSourceLoading, setIsSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [batchSize, setBatchSize] = useState<number>(50);

  // Progressive Chunk Conversion State (e.g. converting 50 files per chunk automatically until done)
  const [chunkProgress, setChunkProgress] = useState<{
    isActive: boolean;
    currentChunk: number;
    totalChunks: number;
    processedFiles: number;
    totalFiles: number;
    chunkSize: number;
    currentBatchPaths: string[];
  }>({
    isActive: false,
    currentChunk: 0,
    totalChunks: 0,
    processedFiles: 0,
    totalFiles: 0,
    chunkSize: 50,
    currentBatchPaths: []
  });

  const navigate = useNavigate();
  const projectId = localStorage.getItem("currentProjectId");

  useEffect(() => {
    if (!projectId) {
      navigate("/upload");
      return;
    }

    const fetchProject = async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}`);
        if (!res.ok) throw new Error("Failed to load project");
        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          return; // Ignore non-json responses (e.g. during server hot reload)
        }
        const data = await res.json();
        setProject(data);
        
        // Smart initialization of selected files:
        if (data?.analysis?.fileAnalyses) {
          const convertedSet = new Set(
            (data.results?.files || [])
              .filter((f: any) => f.status !== "SKIPPED")
              .map((f: any) => f.sourcePath)
          );

          const pendingList = data.analysis.fileAnalyses
            .filter((f: any) => !convertedSet.has(f.path))
            .map((f: any) => f.path);

          setSelectedPaths((prev) => {
            if (prev.size > 0) return prev;
            // If there are pending unconverted files, select them by default
            if (pendingList.length > 0) {
              return new Set(pendingList);
            }
            // Otherwise default to all files
            return new Set(data.analysis.fileAnalyses.map((f: any) => f.path));
          });
        }
      } catch (err: any) {
        if (!project) {
          setError(err.message);
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchProject();
    
    let interval: any;
    if (project?.status === "CONVERTING") {
       interval = setInterval(fetchProject, 2000);
    }
    return () => clearInterval(interval);

  }, [projectId, navigate, project?.status]);

  const allFiles: any[] = project?.analysis?.fileAnalyses || [];

  // Map of converted files
  const convertedMap = useMemo(() => {
    const map = new Map<string, any>();
    if (project?.results?.files) {
      for (const f of project.results.files) {
        if (f.status !== "SKIPPED") {
          map.set(f.sourcePath, f);
        }
      }
    }
    return map;
  }, [project?.results]);

  const convertedCount = convertedMap.size;
  const pendingCount = Math.max(0, allFiles.length - convertedCount);
  const progressPercent = allFiles.length > 0 ? Math.round((convertedCount / allFiles.length) * 100) : 0;

  const filteredFiles = useMemo(() => {
    return allFiles.filter((file) => {
      const matchesSearch = file.path.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      const isConverted = convertedMap.has(file.path);

      if (typeFilter === "pending") return !isConverted;
      if (typeFilter === "converted") return isConverted;
      if (typeFilter === "asp") return file.path.endsWith(".asp");
      if (typeFilter === "inc") return file.path.endsWith(".inc");
      if (typeFilter === "complex") return file.complexity > 10;
      return true;
    });
  }, [allFiles, searchQuery, typeFilter, convertedMap]);

  const toggleSelectFile = (path: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      filteredFiles.forEach((f) => next.add(f.path));
      return next;
    });
  };

  const selectOnlyPending = () => {
    const pendingPaths = allFiles.filter((f) => !convertedMap.has(f.path)).map((f) => f.path);
    setSelectedPaths(new Set(pendingPaths));
  };

  const selectOnlyAsp = (onlyPending: boolean = false) => {
    const aspFiles = allFiles
      .filter((f) => f.path.endsWith('.asp') || f.path.endsWith('.inc'))
      .filter((f) => !onlyPending || !convertedMap.has(f.path))
      .map((f) => f.path);
    setSelectedPaths(new Set(aspFiles));
  };

  // Batch selection helper (e.g. 50 files, 100 files, or specific batch index)
  const selectBatch = (size: number = 50, batchIndex: number = 0, targetOnlyPending: boolean = true) => {
    const sourceList = targetOnlyPending
      ? allFiles.filter((f) => !convertedMap.has(f.path))
      : filteredFiles;
    
    const start = batchIndex * size;
    const end = start + size;
    const slice = sourceList.slice(start, end).map((f) => f.path);

    setSelectedPaths(new Set(slice));
  };

  const pendingFiles = useMemo(() => {
    return allFiles.filter((f) => !convertedMap.has(f.path));
  }, [allFiles, convertedMap]);

  const pendingAspFiles = useMemo(() => {
    return allFiles.filter((f) => (f.path.endsWith('.asp') || f.path.endsWith('.inc')) && !convertedMap.has(f.path));
  }, [allFiles, convertedMap]);

  // Compute batches list based on pending files (or all files)
  const batches = useMemo(() => {
    const targetList = pendingFiles.length > 0 ? pendingFiles : allFiles;
    const totalBatches = Math.ceil(targetList.length / batchSize);
    const list = [];
    for (let i = 0; i < totalBatches; i++) {
      const start = i * batchSize;
      const end = Math.min(start + batchSize, targetList.length);
      list.push({
        index: i,
        start: start + 1,
        end: end,
        count: end - start,
        paths: targetList.slice(start, end).map((f) => f.path),
      });
    }
    return list;
  }, [pendingFiles, allFiles, batchSize]);

  // Direct 1-click single batch converter
  const convertNextBatch = (size: number = 50) => {
    const nextBatch = pendingFiles.slice(0, size).map((f) => f.path);
    if (nextBatch.length > 0) {
      setSelectedPaths(new Set(nextBatch));
      startConversion(nextBatch);
    }
  };

  // Automated Sequential Multi-Batch Converter:
  // Converts in chunks of chunkSize (e.g. 50 files) iteratively until ALL target files are done!
  const startChunkedConversion = async (targetFileList?: string[], chunkSize: number = 50) => {
    if (!projectId) return;

    const filesToProcess = targetFileList && targetFileList.length > 0 
      ? targetFileList 
      : (selectedPaths.size > 0 ? Array.from(selectedPaths) : allFiles.map((f) => f.path));

    if (filesToProcess.length === 0) return;

    // Build chunks
    const chunks: string[][] = [];
    for (let i = 0; i < filesToProcess.length; i += chunkSize) {
      chunks.push(filesToProcess.slice(i, i + chunkSize));
    }

    setIsConverting(true);
    setError(null);
    setChunkProgress({
      isActive: true,
      currentChunk: 1,
      totalChunks: chunks.length,
      processedFiles: 0,
      totalFiles: filesToProcess.length,
      chunkSize,
      currentBatchPaths: chunks[0] || []
    });

    try {
      let totalDone = 0;
      for (let c = 0; c < chunks.length; c++) {
        const currentChunkPaths = chunks[c];
        setChunkProgress({
          isActive: true,
          currentChunk: c + 1,
          totalChunks: chunks.length,
          processedFiles: totalDone,
          totalFiles: filesToProcess.length,
          chunkSize,
          currentBatchPaths: currentChunkPaths
        });

        // Send this chunk to server with auto-retry
        let success = false;
        let lastErrorMsg = "";

        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const res = await fetch(`/api/projects/${projectId}/convert`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ selectedPaths: currentChunkPaths })
            });

            if (res.ok) {
              success = true;
              break;
            } else {
              const errData = await res.json().catch(() => ({}));
              lastErrorMsg = errData.details || errData.error || `HTTP ${res.status}`;
              if (attempt === 1) {
                // Wait briefly before 2nd attempt
                await new Promise((r) => setTimeout(r, 600));
              }
            }
          } catch (netErr: any) {
            lastErrorMsg = netErr?.message || "Network request failed";
            if (attempt === 1) {
              await new Promise((r) => setTimeout(r, 600));
            }
          }
        }

        if (!success) {
          console.warn(`Batch ${c + 1} encountered an issue: ${lastErrorMsg}. Attempting to proceed with single file fallback...`);
          // Try converting the files one by one in this batch so bad files don't block the rest
          for (const singleFile of currentChunkPaths) {
            try {
              await fetch(`/api/projects/${projectId}/convert`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ selectedPaths: [singleFile] })
              });
            } catch (ignore) {
              console.error("Single file fallback skipped:", singleFile, ignore);
            }
          }
        }

        totalDone += currentChunkPaths.length;
        
        // Refresh project data to update local UI stats
        try {
          const projRes = await fetch(`/api/projects/${projectId}`);
          const cType = projRes.headers.get("content-type");
          if (projRes.ok && cType && cType.includes("application/json")) {
            const updatedProj = await projRes.json();
            if (updatedProj && updatedProj.id) {
              setProject(updatedProj);
            }
          }
        } catch (e) {
          // Ignore transient background refresh issues
        }

        // Small grace pause between chunks for server garbage collection
        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      setChunkProgress((prev) => ({ ...prev, isActive: false, processedFiles: filesToProcess.length }));
      setIsConverting(false);
      navigate("/results");

    } catch (err: any) {
      console.error("Chunk conversion error:", err);
      setError(err.message || "Terjadi kesalahan saat konversi batch.");
      setIsConverting(false);
      setChunkProgress((prev) => ({ ...prev, isActive: false }));
    }
  };

  const deselectAllFiltered = () => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      filteredFiles.forEach((f) => next.delete(f.path));
      return next;
    });
  };

  const selectAll = () => {
    setSelectedPaths(new Set(allFiles.map((f) => f.path)));
  };

  const deselectAll = () => {
    setSelectedPaths(new Set());
  };

  const viewSource = async (fileAnalysis: any) => {
    setSelectedSource({ ...fileAnalysis, content: null });
    setIsSourceLoading(true);
    setSourceError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/source?path=${encodeURIComponent(fileAnalysis.path)}`);
      if (!res.ok) throw new Error("Failed to load source code");
      const data = await res.json();
      setSelectedSource({ ...fileAnalysis, ...data });
    } catch (err: any) {
      setSourceError(err.message);
    } finally {
      setIsSourceLoading(false);
    }
  };

  const closeSource = () => {
    setSelectedSource(null);
  };

  const startConversion = async (targetPaths?: string[]) => {
    if (!projectId) return;
    const pathsToConvert = targetPaths || Array.from(selectedPaths);
    
    // If selected paths count > 50, automatically use chunked progressive conversion!
    if (pathsToConvert.length > 50) {
      return startChunkedConversion(pathsToConvert, 50);
    }

    setIsConverting(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/convert`, { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedPaths: pathsToConvert })
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to start conversion");
      }
      
      const data = await res.json();
      if (data.status === "COMPLETED") {
        setIsConverting(false);
        navigate("/results");
        return;
      }
      
      // Fallback polling
      const poll = setInterval(async () => {
         try {
           const pRes = await fetch(`/api/projects/${projectId}`);
           if (!pRes.ok) return;
           const contentType = pRes.headers.get("content-type");
           if (!contentType || !contentType.includes("application/json")) return;
           const pData = await pRes.json();
           if (pData.status === "COMPLETED") {
              clearInterval(poll);
              setIsConverting(false);
              navigate("/results");
           } else if (pData.status === "FAILED") {
              clearInterval(poll);
              setIsConverting(false);
              setError("Conversion failed");
           }
         } catch (e) {
           console.error("Polling error", e);
         }
      }, 500);

    } catch (err: any) {
      setError(err.message);
      setIsConverting(false);
    }
  };

  const convertSingleFile = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    startConversion([path]);
  };

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[50vh] gap-3 text-slate-400">
        <Loader2 className="animate-spin w-6 h-6 text-indigo-500" />
        <span>Loading project analysis...</span>
      </div>
    );
  }

  if (error && !project) {
    return (
      <div className="p-8 max-w-2xl mx-auto mt-12 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 flex flex-col gap-3">
        <div className="flex items-center gap-2 font-semibold text-lg">
          <AlertCircle className="w-5 h-5" /> Error Loading Project
        </div>
        <p className="text-sm text-slate-300">{error}</p>
        <div className="flex items-center gap-3 mt-2">
          <button 
            onClick={() => { setError(null); setIsLoading(true); window.location.reload(); }}
            className="text-xs px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-medium cursor-pointer"
          >
            Muat Ulang
          </button>
          <Link to="/upload" className="text-xs text-slate-400 hover:text-white underline">
            Kembali ke Upload
          </Link>
        </div>
      </div>
    );
  }

  const isAllSelected = allFiles.length > 0 && selectedPaths.size === allFiles.length;
  const isNoneSelected = selectedPaths.size === 0;

  return (
    <div className="p-8 max-w-5xl mx-auto relative pb-28">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">Project Analysis & Konversi Bertahap</h1>
          <p className="text-slate-400 mt-1 text-sm">
            Kelola dan konversi file ASP/VBScript ke PHP 8.4 secara bertahap atau sekaligus ({project?.name})
          </p>
        </div>
        <div className="flex items-center gap-3">
          {convertedCount > 0 && (
            <Link 
              to="/results" 
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 text-slate-200 text-sm font-medium rounded-lg hover:bg-slate-700 transition-colors border border-slate-700 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Lihat Hasil ({convertedCount})
            </Link>
          )}
          <button 
            onClick={() => startConversion()}
            disabled={isConverting || isNoneSelected}
            className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-500 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isConverting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Mengkonversi {selectedPaths.size} File...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {isNoneSelected 
                    ? "Pilih Minimal 1 File" 
                    : `Konversi Terpilih (${selectedPaths.size} File)`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Error alert banner if any during conversion */}
      {error && (
        <div className="bg-rose-500/15 border border-rose-500/30 p-4 rounded-xl mb-6 text-rose-300 text-sm flex items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <span className="font-semibold text-rose-200">Perhatian: </span>
              <span>{error}</span>
            </div>
          </div>
          <button
            onClick={() => setError(null)}
            className="px-3 py-1 bg-rose-900/40 hover:bg-rose-800/40 text-rose-200 text-xs rounded border border-rose-700/50 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Progress Bar & Conversion Status Banner */}
      <div className="bg-[#151518] p-5 rounded-xl border border-slate-800/80 mb-6 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-medium text-slate-300">
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>Progress Konversi Proyek</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-emerald-400 font-semibold">{convertedCount} Selesai</span>
            <span className="text-slate-600">•</span>
            <span className="text-amber-400 font-semibold">{pendingCount} Belum Dikonversi</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400 font-mono">{progressPercent}%</span>
          </div>
        </div>
        
        {/* Progress bar container */}
        <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden flex">
          <div 
            className="bg-emerald-500 h-full transition-all duration-500 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {convertedCount > 0 && pendingCount === 0 && (
          <div className="flex items-center gap-2 text-xs pt-1 text-emerald-400 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Semua file dalam proyek ini telah berhasil dikonversi ke PHP 8.4!</span>
          </div>
        )}
      </div>

      {/* Progressive Multi-Batch Live Overlay if chunkProgress.isActive */}
      {chunkProgress.isActive && (
        <div className="bg-gradient-to-r from-indigo-950/90 via-[#121217]/95 to-purple-950/90 border-2 border-indigo-500/60 p-6 rounded-2xl mb-6 shadow-2xl space-y-4 animate-in fade-in duration-300">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-600/30 rounded-xl border border-indigo-500/40">
                <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>Mengonversi Otomatis per 50 File...</span>
                  <span className="text-xs font-normal px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Batch {chunkProgress.currentChunk} dari {chunkProgress.totalChunks}
                  </span>
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Sistem memproses antrean secara bertahap (50 file per batch) untuk stabilitas memori optimal dan mencegah server crash.
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-mono font-bold text-indigo-400">
                {Math.min(chunkProgress.processedFiles + chunkProgress.currentBatchPaths.length, chunkProgress.totalFiles)} / {chunkProgress.totalFiles}
              </div>
              <div className="text-[11px] text-slate-400">file diproses</div>
            </div>
          </div>

          {/* Progress bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Progress Keseluruhan Batch:</span>
              <span className="font-mono font-semibold text-indigo-300">
                {Math.round(((chunkProgress.processedFiles + chunkProgress.currentBatchPaths.length) / Math.max(chunkProgress.totalFiles, 1)) * 100)}%
              </span>
            </div>
            <div className="w-full h-3 bg-slate-900 rounded-full overflow-hidden border border-slate-800 p-0.5">
              <div 
                className="bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.round(((chunkProgress.processedFiles + chunkProgress.currentBatchPaths.length) / Math.max(chunkProgress.totalFiles, 1)) * 100)}%` }}
              />
            </div>
          </div>

          {/* Batch info */}
          <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-800/80 text-xs text-slate-300 flex items-center justify-between">
            <div className="flex items-center gap-2 truncate">
              <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0 fill-current" />
              <span className="text-slate-400">Batch Aktif #{chunkProgress.currentChunk}:</span>
              <span className="font-mono text-white truncate max-w-md">
                {chunkProgress.currentBatchPaths[0] || "Memproses..."}
                {chunkProgress.currentBatchPaths.length > 1 && ` (+${chunkProgress.currentBatchPaths.length - 1} file lainnya)`}
              </span>
            </div>
            <span className="text-emerald-400 font-medium shrink-0 ml-2">Sedang berlangsung...</span>
          </div>
        </div>
      )}

      {/* Batch Conversion Options Panel (Pilihan Konversi Bertahap per 50 File) */}
      {pendingCount > 0 && !chunkProgress.isActive && (
        <div className="bg-gradient-to-r from-indigo-950/40 via-[#151518] to-purple-950/30 p-5 rounded-xl border border-indigo-800/50 mb-6 space-y-4 shadow-md">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400 fill-current" />
                <h3 className="text-sm font-semibold text-white">Konversi Otomatis Bertahap (Auto-Chunked 50 File)</h3>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-mono font-medium border border-emerald-500/30">
                  Rekomendasi Stabilitas
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
                Jalankan konversi otomatis dengan membagi proses menjadi <strong>50 file per batch</strong> secara berurutan sampai seluruh file atau file ASP selesai tanpa risiko kehabisan memori.
              </p>
            </div>

            {/* Auto Multi-Batch Convert Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Convert ALL pending in batches of 50 */}
              <button
                onClick={() => startChunkedConversion(pendingFiles.map((f) => f.path), 50)}
                disabled={isConverting || pendingCount === 0}
                className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-semibold rounded-lg shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isConverting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5 fill-current text-amber-300" />
                )}
                <span>Konversi Semua Sisa (Tiap 50 File)</span>
              </button>

              {/* Convert ASP pending only in batches of 50 */}
              {pendingAspFiles.length > 0 && (
                <button
                  onClick={() => startChunkedConversion(pendingAspFiles.map((f) => f.path), 50)}
                  disabled={isConverting}
                  className="flex items-center gap-2 px-3.5 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-semibold rounded-lg shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FileCode className="w-3.5 h-3.5 text-amber-200" />
                  <span>Konversi File ASP Saja ({pendingAspFiles.length} file, @50)</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Selection Presets & Batch Size Selector */}
          <div className="pt-3 border-t border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-medium">Pilih Cepat File:</span>
              <button
                onClick={() => selectBatch(50, 0, true)}
                className="px-3 py-1 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 font-medium rounded-md border border-indigo-500/30 transition-colors cursor-pointer"
              >
                50 File Pertama
              </button>
              <button
                onClick={() => selectBatch(100, 0, true)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-md border border-slate-700/60 transition-colors cursor-pointer"
              >
                100 File
              </button>
              <button
                onClick={() => selectOnlyAsp(true)}
                className="px-3 py-1 bg-amber-950/50 hover:bg-amber-900/50 text-amber-300 font-medium rounded-md border border-amber-500/30 transition-colors cursor-pointer"
              >
                Pilih File ASP Belum Dikonversi ({pendingAspFiles.length})
              </button>
              <button
                onClick={selectOnlyPending}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-md border border-slate-700/60 transition-colors cursor-pointer"
              >
                Pilih Semua Sisa ({pendingCount})
              </button>
            </div>

            {/* Batch Size Configurator for custom browsing */}
            <div className="flex items-center gap-2 self-end md:self-auto">
              <span className="text-slate-500">Ukuran Batch:</span>
              {[25, 50, 100].map((sz) => (
                <button
                  key={sz}
                  onClick={() => setBatchSize(sz)}
                  className={cn(
                    "px-2 py-0.5 rounded font-mono text-[11px] transition-colors cursor-pointer",
                    batchSize === sz
                      ? "bg-indigo-600 text-white font-bold"
                      : "bg-slate-800 text-slate-400 hover:text-slate-200"
                  )}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Batch Navigator (if more than 1 batch) */}
          {batches.length > 1 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Daftar Batch Manual (Tiap {batchSize} File):</span>
                <span>Total {batches.length} Batch Tersedia</span>
              </div>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto pr-1">
                {batches.map((b) => {
                  const isCurrentBatchSelected = b.paths.length > 0 && b.paths.every((p) => selectedPaths.has(p));
                  return (
                    <button
                      key={b.index}
                      onClick={() => {
                        setSelectedPaths(new Set(b.paths));
                      }}
                      className={cn(
                        "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer",
                        isCurrentBatchSelected
                          ? "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                          : "bg-[#0f0f12] text-slate-300 border-slate-800 hover:border-slate-700 hover:bg-slate-800"
                      )}
                    >
                      <span>Batch {b.index + 1}</span>
                      <span className={cn(
                        "text-[10px] font-mono px-1.5 py-0.2 rounded",
                        isCurrentBatchSelected ? "bg-indigo-700 text-indigo-100" : "bg-slate-800 text-slate-400"
                      )}>
                        #{b.start}-{b.end} ({b.count} file)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
         <div className="bg-[#151518] p-4 rounded-xl border border-slate-800/80">
            <div className="text-[11px] text-slate-500 uppercase font-semibold tracking-wider mb-1">Total File</div>
            <div className="text-2xl font-bold text-white">{allFiles.length}</div>
         </div>
         <div className="bg-[#151518] p-4 rounded-xl border border-emerald-900/30 bg-emerald-950/10">
            <div className="text-[11px] text-emerald-400/80 uppercase font-semibold tracking-wider mb-1 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Sudah Dikonversi
            </div>
            <div className="text-2xl font-bold text-emerald-400">
              {convertedCount} <span className="text-xs text-slate-500 font-normal">/ {allFiles.length}</span>
            </div>
         </div>
         <div className="bg-[#151518] p-4 rounded-xl border border-amber-900/30 bg-amber-950/10">
            <div className="text-[11px] text-amber-400/80 uppercase font-semibold tracking-wider mb-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-400" /> Belum Dikonversi
            </div>
            <div className="text-2xl font-bold text-amber-400">{pendingCount}</div>
         </div>
         <div className="bg-[#151518] p-4 rounded-xl border border-indigo-900/30 bg-indigo-950/10">
            <div className="text-[11px] text-indigo-400 uppercase font-semibold tracking-wider mb-1">Terpilih Sekarang</div>
            <div className="text-2xl font-bold text-indigo-400">
              {selectedPaths.size} <span className="text-xs text-slate-500 font-normal">file</span>
            </div>
         </div>
      </div>

      {/* File List Table with Selection & Filtering */}
      <div className="bg-[#151518] border border-slate-800/80 rounded-xl overflow-hidden shadow-sm">
         {/* Filter & Selection Toolbar */}
         <div className="p-4 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-950/40">
           {/* Search Input */}
           <div className="relative flex-1 max-w-xs">
             <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
             <input
               type="text"
               placeholder="Cari file..."
               value={searchQuery}
               onChange={(e) => setSearchQuery(e.target.value)}
               className="w-full pl-9 pr-3 py-1.5 bg-[#0f0f12] border border-slate-800 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
             />
             {searchQuery && (
               <button 
                 onClick={() => setSearchQuery("")}
                 className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
               >
                 <X className="w-3.5 h-3.5" />
               </button>
             )}
           </div>

           {/* Filter Tabs */}
           <div className="flex items-center gap-1.5 bg-[#0f0f12] p-1 rounded-lg border border-slate-800 text-xs overflow-x-auto">
             <button
               onClick={() => setTypeFilter("all")}
               className={cn(
                 "px-2.5 py-1 rounded-md font-medium transition-colors shrink-0",
                 typeFilter === "all" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
               )}
             >
               Semua ({allFiles.length})
             </button>
             <button
               onClick={() => setTypeFilter("pending")}
               className={cn(
                 "px-2.5 py-1 rounded-md font-medium transition-colors shrink-0 flex items-center gap-1.5",
                 typeFilter === "pending" ? "bg-amber-600 text-white" : "text-amber-400/90 hover:text-amber-300"
               )}
             >
               <Clock className="w-3 h-3" />
               Belum Dikonversi ({pendingCount})
             </button>
             {convertedCount > 0 && (
               <button
                 onClick={() => setTypeFilter("converted")}
                 className={cn(
                   "px-2.5 py-1 rounded-md font-medium transition-colors shrink-0 flex items-center gap-1.5",
                   typeFilter === "converted" ? "bg-emerald-600 text-white" : "text-emerald-400/90 hover:text-emerald-300"
                 )}
               >
                 <CheckCircle2 className="w-3 h-3" />
                 Sudah Dikonversi ({convertedCount})
               </button>
             )}
             <button
               onClick={() => setTypeFilter("asp")}
               className={cn(
                 "px-2.5 py-1 rounded-md font-medium transition-colors shrink-0",
                 typeFilter === "asp" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
               )}
             >
               ASP ({allFiles.filter((f) => f.path.endsWith('.asp')).length})
             </button>
             <button
               onClick={() => setTypeFilter("inc")}
               className={cn(
                 "px-2.5 py-1 rounded-md font-medium transition-colors shrink-0",
                 typeFilter === "inc" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
               )}
             >
               Inc ({allFiles.filter((f) => f.path.endsWith('.inc')).length})
             </button>
             <button
               onClick={() => setTypeFilter("complex")}
               className={cn(
                 "px-2.5 py-1 rounded-md font-medium transition-colors shrink-0",
                 typeFilter === "complex" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
               )}
             >
               Complex ({allFiles.filter((f) => f.complexity > 10).length})
             </button>
           </div>

           {/* Selection Batch Buttons */}
           <div className="flex items-center gap-2 shrink-0">
             {pendingCount > 0 && (
               <>
                 <button
                   onClick={() => selectOnlyAsp(true)}
                   className="px-2.5 py-1.5 text-xs text-amber-300 hover:bg-amber-950/40 rounded border border-amber-500/30 transition-colors font-medium cursor-pointer"
                 >
                   Pilih File ASP ({pendingAspFiles.length})
                 </button>
                 <button
                   onClick={() => selectBatch(50, 0, true)}
                   className="px-2.5 py-1.5 text-xs text-indigo-300 hover:bg-indigo-950/40 rounded border border-indigo-500/30 transition-colors font-medium cursor-pointer"
                 >
                   Pilih 50 File
                 </button>
                 <button
                   onClick={selectOnlyPending}
                   className="px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 rounded border border-slate-700/60 transition-colors font-medium"
                 >
                   Pilih Sisa ({pendingCount})
                 </button>
               </>
             )}
             <button
               onClick={selectAllFiltered}
               className="px-2.5 py-1.5 text-xs text-indigo-400 hover:bg-indigo-950/40 rounded border border-indigo-500/20 transition-colors"
             >
               Pilih Filtered
             </button>
             <button
               onClick={deselectAllFiltered}
               className="px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 rounded border border-slate-700/60 transition-colors"
             >
               Reset
             </button>
           </div>
         </div>

         {/* Selection Summary Subheader */}
         <div className="px-6 py-2.5 border-b border-slate-800/80 bg-[#121215] flex items-center justify-between text-xs text-slate-400">
           <div className="flex items-center gap-3">
             <label className="flex items-center gap-2 cursor-pointer select-none">
               <input
                 type="checkbox"
                 checked={isAllSelected}
                 onChange={() => {
                   if (isAllSelected) deselectAll();
                   else selectAll();
                 }}
                 className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0 w-4 h-4 cursor-pointer"
               />
               <span className="font-medium text-slate-300">
                 {selectedPaths.size} dari {allFiles.length} file dipilih untuk konversi
               </span>
             </label>
           </div>
           <div>
             Klik baris untuk melihat preview source ASP/VBScript
           </div>
         </div>

         {/* Files List */}
         <div className="divide-y divide-slate-800/60 max-h-[600px] overflow-y-auto">
            {filteredFiles.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                {typeFilter === "pending" 
                  ? "🎉 Semua file telah berhasil dikonversi ke PHP 8.4!" 
                  : "Tidak ada file yang cocok dengan pencarian / filter."}
              </div>
            ) : (
              filteredFiles.map((file: any, i: number) => {
                const isSelected = selectedPaths.has(file.path);
                const isConverted = convertedMap.has(file.path);
                const conversionResult = convertedMap.get(file.path);

                return (
                  <div 
                    key={i} 
                    onClick={() => viewSource(file)}
                    className={cn(
                      "px-6 py-3.5 flex items-center justify-between transition-colors cursor-pointer group",
                      isConverted ? "bg-emerald-950/5 hover:bg-slate-800/40" : "",
                      isSelected ? "hover:bg-slate-800/40 bg-slate-900/10" : "opacity-75 hover:opacity-100 hover:bg-slate-800/20"
                    )}
                  >
                     <div className="flex items-center gap-3.5 min-w-0">
                       {/* Checkbox */}
                       <div 
                         onClick={(e) => toggleSelectFile(file.path, e)}
                         className="p-1 hover:bg-slate-700/50 rounded cursor-pointer shrink-0"
                       >
                         <input
                           type="checkbox"
                           checked={isSelected}
                           onChange={() => {}} // Handled by container
                           className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0 w-4 h-4 cursor-pointer"
                         />
                       </div>

                       <FileCode className={cn("w-5 h-5 shrink-0", isConverted ? "text-emerald-400" : isSelected ? "text-indigo-400" : "text-slate-500")} />
                       
                       <div className="min-w-0">
                         <div className="flex items-center gap-2.5">
                           <span className={cn("font-medium text-sm truncate", isConverted ? "text-white" : isSelected ? "text-white" : "text-slate-400")}>
                             {file.path}
                           </span>
                           
                           {/* Conversion State Badge */}
                           {isConverted ? (
                             <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-full shrink-0">
                               <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                               Sudah Dikonversi
                             </span>
                           ) : (
                             <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium bg-amber-500/10 text-amber-400/90 border border-amber-500/20 rounded-full shrink-0">
                               <Clock className="w-2.5 h-2.5" />
                               Belum Dikonversi
                             </span>
                           )}
                         </div>

                         <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-3 font-mono">
                            <span className="uppercase text-indigo-400">{file.type}</span>
                            {file.encoding && <span>{file.encoding}</span>}
                            {file.includes?.length > 0 && <span>{file.includes.length} includes</span>}
                            <span>Complexity: {file.complexity}</span>
                         </div>
                       </div>
                     </div>

                     <div className="flex items-center gap-3 shrink-0">
                        {/* Complexity Badge */}
                        {file.complexity > 10 ? (
                           <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded">
                             <AlertCircle className="w-3.5 h-3.5" /> COMPLEX
                           </span>
                        ) : (
                           <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700/60 rounded">
                             STANDARD
                           </span>
                        )}

                        {/* Quick Convert or View Action Button */}
                        {isConverted ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate("/results");
                              }}
                              title="Lihat hasil PHP 8.4"
                              className="opacity-0 group-hover:opacity-100 flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600 hover:text-white border border-emerald-500/30 rounded transition-all"
                            >
                              <FileCheck className="w-3 h-3" />
                              <span>Lihat PHP</span>
                            </button>
                            <button
                              onClick={(e) => convertSingleFile(file.path, e)}
                              title="Konversi ulang file ini"
                              className="opacity-0 group-hover:opacity-100 p-1 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded transition-all"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => convertSingleFile(file.path, e)}
                            title="Konversi file ini sekarang"
                            className="opacity-0 group-hover:opacity-100 flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-indigo-600/20 text-indigo-300 hover:bg-indigo-600 hover:text-white border border-indigo-500/30 rounded transition-all"
                          >
                            <Zap className="w-3 h-3 fill-current" />
                            <span>Konversi File Ini</span>
                          </button>
                        )}
                     </div>
                  </div>
                );
              })
            )}
         </div>
      </div>

      {/* Floating Bottom Action Bar when files are selected */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#151518]/95 backdrop-blur-md border border-slate-700/80 px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 sm:gap-4">
        <div className="text-xs text-slate-300 font-medium">
          <span className="text-indigo-400 font-bold text-sm">{selectedPaths.size}</span> file terpilih
          {pendingCount > 0 && (
            <span className="text-slate-500 ml-1">({pendingCount} belum dikonversi)</span>
          )}
        </div>
        
        {pendingCount > 100 && (
          <>
            <div className="h-4 w-px bg-slate-700 hidden sm:block" />
            <button
              onClick={() => selectBatch(100, 0, true)}
              className="hidden sm:inline-flex px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-full border border-slate-700 transition-colors cursor-pointer"
            >
              Pilih 100 File Sisa
            </button>
          </>
        )}

        <div className="h-4 w-px bg-slate-700" />
        <button
          onClick={() => startConversion()}
          disabled={isConverting || isNoneSelected}
          className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-full transition-all shadow-md disabled:opacity-50 cursor-pointer"
        >
          {isConverting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
          <span>{isConverting ? "Mengkonversi..." : `Mulai Konversi (${selectedPaths.size} File)`}</span>
        </button>
      </div>

      {/* Source Code Modal */}
      {selectedSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-6">
           <div className="bg-[#0f0f12] border border-slate-800 rounded-xl w-full max-w-5xl h-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-[#151518]">
                 <div className="flex items-center gap-3">
                    <FileCode className="w-5 h-5 text-indigo-400" />
                    <div>
                      <h2 className="text-base font-semibold text-white flex items-center gap-2">
                        <span>{selectedSource.path}</span>
                        {convertedMap.has(selectedSource.path) && (
                          <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-sans font-medium">
                            Sudah Dikonversi
                          </span>
                        )}
                      </h2>
                      <p className="text-xs text-slate-500">Preview Source ASP / VBScript</p>
                    </div>
                 </div>
                 <div className="flex items-center gap-3">
                    <button
                      onClick={(e) => convertSingleFile(selectedSource.path, e)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-500 rounded-lg transition-colors shadow-sm"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> {convertedMap.has(selectedSource.path) ? "Konversi Ulang" : "Konversi File Ini"}
                    </button>
                    <button onClick={closeSource} className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors">
                       <X className="w-5 h-5" />
                    </button>
                 </div>
              </div>
              
              {/* Metadata Bar */}
              <div className="px-6 py-2.5 border-b border-slate-800 bg-[#151518]/50 flex gap-6 text-xs text-slate-400 font-mono overflow-x-auto shrink-0">
                 <div className="flex flex-col gap-0.5">
                   <span className="uppercase font-bold text-[10px] text-slate-500">Status</span>
                   <span className={selectedSource.status === "FILE_DECODED" ? "text-emerald-400" : "text-amber-400"}>
                     {selectedSource.status || "UNKNOWN"}
                   </span>
                 </div>
                 <div className="flex flex-col gap-0.5">
                   <span className="uppercase font-bold text-[10px] text-slate-500">Encoding</span>
                   <span className="text-white">{selectedSource.encoding || "UTF-8"}</span>
                 </div>
                 <div className="flex flex-col gap-0.5">
                   <span className="uppercase font-bold text-[10px] text-slate-500">Size</span>
                   <span className="text-white">{(selectedSource.byteLength / 1024).toFixed(1)} KB ({selectedSource.byteLength} bytes)</span>
                 </div>
                 <div className="flex flex-col gap-0.5">
                   <span className="uppercase font-bold text-[10px] text-slate-500">Lines</span>
                   <span className="text-white">{selectedSource.lineCount || 0}</span>
                 </div>
              </div>

              <div className="flex-1 overflow-hidden relative bg-[#0f0f12]">
                 {isSourceLoading ? (
                     <div className="absolute inset-0 flex items-center justify-center">
                        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
                     </div>
                 ) : sourceError ? (
                     <div className="absolute inset-0 flex items-center justify-center p-8 text-rose-500 flex-col gap-4">
                        <AlertCircle className="w-12 h-12" />
                        <p>{sourceError}</p>
                     </div>
                 ) : (
                     <Editor
                       height="100%"
                       defaultLanguage={selectedSource.path.endsWith('.html') ? 'html' : 'vb'}
                       theme="vs-dark"
                       value={selectedSource.content || ''}
                       options={{
                         readOnly: true,
                         minimap: { enabled: false },
                         fontSize: 14,
                         scrollBeyondLastLine: false,
                         wordWrap: "on"
                       }}
                     />
                 )}
              </div>
           </div>
        </div>
      )}
    </div>
  );
}

