import React, { useState, useCallback, useRef } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, FileType, CheckCircle, Loader2, AlertCircle, FolderUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import JSZip from "jszip";

export default function UploadProject() {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const folderInputRef = useRef<HTMLInputElement>(null);

  const uploadZipFile = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/projects/upload", {
        method: "POST",
        body: formData,
      });
      
      if (!res.ok) {
        const text = await res.text();
        try {
          const json = JSON.parse(text);
          throw new Error(json.error || json.details || text);
        } catch (e) {
          throw new Error(text.substring(0, 100) + "...");
        }
      }

      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("The server returned an unexpected response (possibly a crash due to file size). Please try a smaller project.");
      }

      const data = await res.json();
      localStorage.setItem("currentProjectId", data.projectId);
      navigate("/analysis");
    } catch (err: any) {
      setError(err.message || "Failed to upload project");
      setIsUploading(false);
    }
  };

  const handleFolderSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    setIsUploading(true);
    setError(null);
    
    try {
      const zip = new JSZip();
      let fileCount = 0;
      
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.webkitRelativePath.includes('.git/') || file.webkitRelativePath.includes('node_modules/')) continue;
        
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (['asp', 'inc', 'vbs', 'html', 'htm'].includes(ext || '')) {
          zip.file(file.webkitRelativePath, file);
          fileCount++;
        }
      }
      
      if (fileCount === 0) {
        throw new Error("No valid ASP/VBScript/HTML files found in the selected folder.");
      }
      
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const zipFile = new File([zipBlob], "project-folder.zip", { type: "application/zip" });
      
      await uploadZipFile(zipFile);
    } catch (err: any) {
      setError(err.message || "Failed to process folder");
      setIsUploading(false);
    }
    
    if (folderInputRef.current) {
      folderInputRef.current.value = ""; // Reset input
    }
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;
    if (!file.name.endsWith('.zip')) {
      setError("Please upload a ZIP file, or use the 'Select Folder' button.");
      return;
    }

    setIsUploading(true);
    setError(null);
    await uploadZipFile(file);
  }, [navigate]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/zip': ['.zip'],
      'application/x-zip-compressed': ['.zip']
    },
    maxFiles: 1
  } as any);

  return (
    <div className="p-8 max-w-4xl mx-auto h-full flex flex-col">
      <div className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight text-white">Upload Project</h1>
        <p className="text-slate-500 mt-2">Upload your legacy ASP Classic / VBScript codebase as a ZIP archive or a folder.</p>
      </div>

      <div 
        {...getRootProps()} 
        className={`flex-1 flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-12 transition-all cursor-pointer ${
          isDragActive ? "border-indigo-500 bg-indigo-500/10" : "border-slate-800 hover:border-slate-700 bg-[#151518]"
        }`}
      >
        <input {...getInputProps()} />
        
        {isUploading ? (
          <div className="flex flex-col items-center text-indigo-400">
            <Loader2 className="w-12 h-12 animate-spin mb-4" />
            <h3 className="text-lg font-medium text-white">Analyzing Project...</h3>
            <p className="text-slate-500 mt-1">Extracting files and building dependency graph</p>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <div className="w-20 h-20 bg-slate-800/50 rounded-full flex items-center justify-center mb-6">
              <UploadCloud className="w-10 h-10 text-slate-400" />
            </div>
            <h3 className="text-xl font-medium text-white">Drag & Drop your ZIP file here</h3>
            <p className="text-slate-500 mt-2 mb-6 max-w-md">
              We will scan all .asp, .inc, .vbs, and .html files inside the archive or folder to prepare for conversion to PHP 8.4.
            </p>
            <div className="flex items-center gap-4">
              <button 
                onClick={(e) => { e.stopPropagation(); /* let dropzone handle if needed, or we just rely on parent click */ }}
                className="px-6 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-500 transition-colors"
              >
                Select ZIP File
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); folderInputRef.current?.click(); }}
                className="flex items-center gap-2 px-6 py-2.5 bg-slate-800 text-slate-300 font-medium rounded-lg hover:bg-slate-700 transition-colors"
              >
                <FolderUp className="w-5 h-5" /> Select Folder
              </button>
            </div>
            {/* hidden folder input */}
            <input 
              type="file" 
              ref={folderInputRef} 
              style={{ display: 'none' }} 
              // webkitdirectory is non-standard but widely supported
              webkitdirectory="" 
              directory="" 
              multiple 
              onChange={handleFolderSelect} 
            />
          </div>
        )}
      </div>

      {error && (
        <div className="mt-6 p-4 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-xl flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="mt-8 grid grid-cols-2 gap-4">
        <div className="p-5 bg-[#151518] rounded-xl border border-slate-800">
          <FileType className="w-6 h-6 text-indigo-400 mb-3" />
          <h4 className="font-medium text-white">Supported Formats</h4>
          <p className="text-sm text-slate-500 mt-1">.asp, .inc, .vbs, .html</p>
        </div>
        <div className="p-5 bg-[#151518] rounded-xl border border-slate-800">
          <CheckCircle className="w-6 h-6 text-emerald-400 mb-3" />
          <h4 className="font-medium text-white">Secure Processing</h4>
          <p className="text-sm text-slate-500 mt-1">Source files are statically analyzed, never executed.</p>
        </div>
      </div>
    </div>
  );
}
