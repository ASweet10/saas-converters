import { useState } from 'react';
import { type Accept, useDropzone } from 'react-dropzone';

interface StagedFile {
  id: string;
  fileObject: File;
  name: string;
}

interface GridAsset {
  id: string;
  originalName: string;
  previewUrl: string;
  status: 'loading' | 'completed' | 'failed';
  finalUrl?: string;
  originalSize?: string;
  compressedSize?: string;
  savings?: string;
}

type ToolType = 'image-compress' | 'pdf-to-png';

export default function App() {
  const [activeTool, setActiveTool] = useState<ToolType | null>(null);
  const [quality, setQuality] = useState<number>(75);
  const [stagedFile, setStagedFile] = useState<StagedFile | null>(null);
  const [gridAssets, setGridAssets] = useState<GridAsset[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Set file configuration accept limits depending on the active tool selection
  const getAcceptCriteria = (): Accept => {
    if (activeTool === 'pdf-to-png') {
      return { 'application/pdf': ['.pdf'] };
    }
    return { 'image/*': [] };
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: getAcceptCriteria(),
    disabled: !activeTool || isProcessing,
    multiple: false, // Core utility process singular package wrappers smoothly
    onDrop: (acceptedFiles: File[]) => {
      if (acceptedFiles.length === 0) return;
      const file = acceptedFiles[0];
      setStagedFile({
        id: `${file.name}-${Date.now()}`,
        fileObject: file,
        name: file.name
      });
      setGridAssets([]);
    },
  });

  const handleProcess = async () => {
    if (!stagedFile || !activeTool) return;
    setIsProcessing(true);

    // Populate standard placeholder layout status asset
    const initialPlaceholder: GridAsset = {
      id: stagedFile.id,
      originalName: stagedFile.name,
      previewUrl: '',
      status: 'loading'
    };
    setGridAssets([initialPlaceholder]);
    const fileToUpload = stagedFile.fileObject;
    setStagedFile(null);

    const formData = new FormData();
    formData.append('file', fileToUpload);
    formData.append('operation', activeTool);
    if (activeTool === 'image-compress') {
      formData.append('quality', quality.toString());
    }

    try {
      const response = await fetch('http://localhost:5000/api/convert', {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) throw new Error("Processing failed");
      const data = await response.json();

      // Backend returns a single array matching polymorphic returns cleanly
      const formattedResults: GridAsset[] = data.files.map((f: any, idx: number) => ({
        id: `${f.originalName}-${idx}`,
        originalName: f.originalName,
        previewUrl: f.url,
        status: 'completed',
        finalUrl: f.url,
        originalSize: f.originalSize,
        compressedSize: f.compressedSize,
        savings: f.savings
      }));
      setGridAssets(formattedResults);
    } catch (err) {
      console.error(err);
      setGridAssets([{
        id: stagedFile.id,
        originalName: stagedFile.name,
        previewUrl: '',
        status: 'failed'
      }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadZip = async () => {
    const targets = gridAssets.filter(a => a.status === 'completed' && a.finalUrl).map(a => a.finalUrl!.split('/').pop()!);
    if (targets.length === 0) return;

    try {
      const response = await fetch('http://localhost:5000/download-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filesToZip: targets })
      });
      const blob = await response.blob();
      const localUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = localUrl;
      link.download = 'converted_assets.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error("ZIP pipeline fault:", err);
    }
  };

  const hasFinishedAssets = gridAssets.length > 0 && gridAssets.every(a => a.status === 'completed');

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-8 antialiased">
      <div className="max-w-4xl mx-auto">
        
        <header className="my-8">
          <h1 className="text-6xl text-center font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-emerald-400 bg-clip-text text-transparent">
            SaaS Conversion Tools
          </h1>
        </header>

        {/* 1. Core Service Selection Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          
          {/* Image Compression Card */}
          <button
            disabled={isProcessing}
            onClick={() => { setActiveTool('image-compress'); setStagedFile(null); setGridAssets([]); }}
            className={`p-5 rounded-xl border-2 text-left transition-all duration-200 block
              ${activeTool === 'image-compress' 
                ? 'border-indigo-500 bg-indigo-500/10 shadow-lg' 
                : activeTool === null ? 'border-slate-800 bg-slate-800/40 hover:border-slate-700' : 'border-slate-800/20 bg-slate-800/10 opacity-40 cursor-not-allowed'
              }`}
          >
            <div className="text-2xl mb-2">🖼️</div>
            <h3 className="font-bold text-slate-200 text-base">Compress Image</h3>
            <p className="text-slate-400 text-xs mt-1">Convert assets into optimized WebP layers.</p>
          </button>

          {/* PDF Page Splitter Card */}
          <button
            disabled={isProcessing}
            onClick={() => { setActiveTool('pdf-to-png'); setStagedFile(null); setGridAssets([]); }}
            className={`p-5 rounded-xl border-2 text-left transition-all duration-200 block
              ${activeTool === 'pdf-to-png' 
                ? 'border-indigo-500 bg-indigo-500/10 shadow-lg' 
                : activeTool === null ? 'border-slate-800 bg-slate-800/40 hover:border-slate-700' : 'border-slate-800/20 bg-slate-800/10 opacity-40 cursor-not-allowed'
              }`}
          >
            <div className="text-2xl mb-2">📄</div>
            <h3 className="font-bold text-slate-200 text-base">PDF to PNG</h3>
            <p className="text-slate-400 text-xs mt-1">Extract multi-page documents into clean images.</p>
          </button>
        </div>

        {/* 2. Sub-menu Settings Form Options Panel */}
        {activeTool && (
          <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-5 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-bold text-slate-300">
                Configure {activeTool === 'image-compress' ? 'Compression Matrix' : 'Extraction Routine'}
              </h4>
              {activeTool === 'image-compress' ? (
                <div className="flex items-center gap-3 mt-2">
                  <input 
                    type="range" min="10" max="100" value={quality} 
                    onChange={(e) => setQuality(parseInt(e.target.value))}
                    className="h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                  <span className="text-xs font-mono text-indigo-400 font-bold">{quality}% Quality</span>
                </div>
              ) : (
                <p className="text-xs text-slate-400 mt-1">PDF will be split into high-resolution discrete individual asset files automatically.</p>
              )}
            </div>
            {stagedFile && (
              <button 
                onClick={handleProcess} disabled={isProcessing}
                className="px-6 py-2.5 bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-sm rounded-lg shadow-md self-end sm:self-auto transition-colors"
              >
                Execute Converter
              </button>
            )}
          </div>
        )}

        {/* 3. Deep Central Droppanel Box */}
        <div 
          {...getRootProps()} 
          className={`border-2 border-dashed rounded-2xl h-48 flex flex-col items-center justify-center p-6 text-center transition-all duration-200 mb-8
            ${!activeTool ? 'border-slate-800/40 bg-slate-950/20 cursor-not-allowed opacity-30' : ''}
            ${activeTool && !stagedFile ? 'border-slate-700 bg-slate-800/30 hover:border-slate-600 cursor-pointer' : ''}
            ${stagedFile ? 'border-emerald-500/50 bg-emerald-500/5' : ''}
            ${isDragActive && activeTool ? 'border-indigo-400 bg-indigo-500/10' : ''}`}
        >
          <input {...getInputProps()} />
          <div className="text-3xl mb-2">{stagedFile ? '✅' : '📥'}</div>
          <p className="text-sm font-medium text-slate-300 max-w-sm">
            {!activeTool && "Select a processing tool layout module on top to unlock drop area"}
            {activeTool && !stagedFile && (activeTool === 'pdf-to-png' ? "Drag your target PDF file here" : "Drag game asset image layer here")}
            {stagedFile && `Staged: ${stagedFile.name}`}
          </p>
        </div>

        {/* 4. Results Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
          {gridAssets.map((asset) => (
            <div key={asset.id} className="bg-slate-800/40 border border-slate-800 rounded-xl p-4 flex flex-col justify-between min-h-[200px]">
              <h4 className="text-xs font-semibold text-slate-400 truncate text-center mb-2">{asset.originalName}</h4>
              
              {asset.status === 'loading' && (
                <div className="my-auto text-center text-xl animate-spin">⏳</div>
              )}

              {asset.status === 'failed' && (
                <p className="text-rose-400 text-xs font-bold text-center my-auto">❌ Pipeline Failure</p>
              )}

              {asset.status === 'completed' && (
                <>
                  <div className="bg-slate-900/60 rounded p-2 h-24 flex items-center justify-center mb-2">
                    <img src={asset.previewUrl} className="max-w-full max-h-full object-contain rounded" />
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-400 font-mono">
                    <div className="flex justify-between"><span>Source:</span><span>{asset.originalSize}</span></div>
                    <div className="flex justify-between text-emerald-400"><span>Output:</span><span>{asset.compressedSize}</span></div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        {/* 5. Smart Contextual Inverted Download Bar */}
        {hasFinishedAssets && (
          <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4 flex items-center justify-between shadow-inner animate-in fade-in duration-300">
            <span className="text-xs text-slate-400 font-medium">Batch processing complete ({gridAssets.length} layers compiled)</span>
            <button 
              onClick={handleDownloadZip}
              className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg tracking-wide shadow transition-transform active:scale-[0.98]"
            >
              📦 Download Compilation ZIP
            </button>
          </div>
        )}

      </div>
    </div>
  );
}