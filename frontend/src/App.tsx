import { useState } from 'react';
import { useDropzone } from 'react-dropzone';

interface StagedAsset {
  id: string;
  originalName: string;
  fileObject: File;
  previewUrl: string;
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

export default function App() {
  const [stagedAssets, setStagedAssets] = useState<StagedAsset[]>([]);
  const [activeProcessingAssets, setActiveProcessingAssets] = useState<GridAsset[]>([]);
  const [isProcessingBatch, setIsProcessingBatch] = useState<boolean>(false);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'image/*': [] },
    onDrop: (acceptedFiles: File[]) => {
      const newStaged: Pick<StagedAsset, 'id' | 'originalName' | 'fileObject' | 'previewUrl'>[] = acceptedFiles.map((file, idx) => ({
        id: `${file.name}-${idx}-${Date.now()}`,
        originalName: file.name,
        fileObject: file,
        previewUrl: URL.createObjectURL(file), 
      }));
      setStagedAssets(newStaged);
      setActiveProcessingAssets([]);
    },
  });

  const forceDownload = async (url: string, filename: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const localUrl = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = localUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      
      document.body.removeChild(link);
      URL.revokeObjectURL(localUrl);
    } catch (err) {
      console.error("Failed to download file directly:", err);
    }
  };

  const handleDownloadAll = async () => {
    window.location.href = 'http://localhost:5000/download-zip' // Point browser to ZIP endpoint & skip complex looping
  }

  const uploadSingleFile = async (fileToUpload: File, uiAssetId: string) => {
    const formData = new FormData();
    formData.append('image', fileToUpload);

    try {
      const response = await fetch('http://localhost:5000/compress-single', {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) throw new Error("Upload failed");
      const data = await response.json();
      
      setActiveProcessingAssets((prev) =>
        prev.map((asset) =>
          asset.id === uiAssetId
            ? {
                ...asset,
                status: 'completed',
                finalUrl: data.file.url,
                originalSize: data.file.originalSize,
                compressedSize: data.file.compressedSize,
                savings: data.file.savings,
              }
            : asset
        )
      );
    } catch (err) {
      console.error(err);
      setActiveProcessingAssets((prev) =>
        prev.map((asset) => (asset.id === uiAssetId ? { ...asset, status: 'failed' } : asset))
      );
    }
  };

  const handleProcessBatch = async () => {
    if (stagedAssets.length === 0) return;
    setIsProcessingBatch(true);

    const initialLoadingState: GridAsset[] = stagedAssets.map((s) => ({
      ...s,
      status: 'loading',
    }));
    setActiveProcessingAssets(initialLoadingState);
    setStagedAssets([]);

    const uploadPromises = initialLoadingState.map((asset, idx) => {
      const correspondingFile = stagedAssets[idx].fileObject;
      return uploadSingleFile(correspondingFile, asset.id);
    });

    await Promise.all(uploadPromises);
    setIsProcessingBatch(false);
  };

  // Determine button states based on application status
  const hasCompletedAssets = activeProcessingAssets.some(a => a.status === 'completed');
  const isDownloadDisabled = !hasCompletedAssets || isProcessingBatch;

  return (
    <div style={{ padding: '30px', fontFamily: 'system-ui, sans-serif', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>Game Asset Optimizer 🎮</h1>
      <p style={{ color: '#666' }}>Batch optimize and compare game textures with polished UX.</p>
      
      {/* Control Panel Layout Grid */}
      <div style={{ display: 'flex', gap: '20px', alignItems: 'stretch', margin: '20px 0', height: '80px' }}>
        
        {/* Dropzone (Takes up 3/4 of the width) */}
        <div 
          {...getRootProps()} 
          style={{ 
            flex: '3',
            border: '2px dashed #ccc', 
            borderRadius: '8px', 
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            background: isDragActive ? '#f0f8ff' : '#fafafa',
            borderColor: isDragActive ? '#0066cc' : '#ccc',
            transition: 'all 0.2s ease-in-out',
          }}
        >
          <input {...getInputProps()} />
          {isDragActive ? (
            <p style={{ fontSize: '15px', color: '#0066cc', margin: 0 }}>Drop images here...</p>
          ) : (
            <p style={{ fontSize: '15px', color: '#666', margin: 0 }}>
              Drag game assets here, or <strong>click to select</strong>
            </p>
          )}
        </div>

        {/* Download Button (Takes up 1/4 of the width and matches height perfectly) */}
        <button 
          onClick={handleDownloadAll}
          disabled={isDownloadDisabled}
          style={{ 
            flex: '1',
            background: isDownloadDisabled ? '#e5e7eb' : '#22c55e',
            color: isDownloadDisabled ? '#9ca3af' : 'white',
            border: 'none', 
            borderRadius: '8px', 
            fontWeight: 'bold', 
            cursor: isDownloadDisabled ? 'not-allowed' : 'pointer',
            transition: 'background-color 0.2s ease',
            fontSize: '15px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          📦 Download All (.webp)
        </button>
      </div>

      {/* Pre-Upload Staging Area */}
      {stagedAssets.length > 0 && (
        <div style={{ padding: '20px', background: '#fdfdfd', border: '1px solid #ddd', borderRadius: '8px', marginBottom: '30px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <h3 style={{ margin: 0 }}>Ready for Compression ({stagedAssets.length} assets)</h3>
            <button 
              onClick={handleProcessBatch} 
              style={{ padding: '10px 25px', cursor: 'pointer', background: '#0066cc', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold' }}
            >
              Start Optimization
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '10px' }}>
            {stagedAssets.map(asset => (
              <img key={asset.id} src={asset.previewUrl} alt="staging" style={{ width: '100%', height: '100px', objectFit: 'contain', border: '1px solid #eee', borderRadius: '4px' }}/>
            ))}
          </div>
        </div>
      )}

      {/* Results Grid Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px', marginTop: '20px' }}>
        {activeProcessingAssets.map((asset) => (
          <div key={asset.id} style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '15px', textAlign: 'center', background: '#fcfcfc', minHeight: '250px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <h4 style={{ margin: '0 0 10px 0', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{asset.originalName}</h4>
            
            {asset.status === 'loading' && (
              <div style={{ margin: 'auto' }}>
                <img src={asset.previewUrl} style={{ width: '100px', height: '100px', objectFit: 'contain', margin: '0 auto', opacity: 0.3}}/>
                <div style={{ fontSize: '30px', animation: 'spin 1s linear infinite', marginTop: '10px' }}>⏳</div>
                <p style={{ fontSize: '14px', color: '#888' }}>Uploading...</p>
                <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
              </div>
            )}

            {asset.status === 'failed' && (
              <p style={{ color: 'red', margin: 'auto' }}>❌ Compression Failed</p>
            )}

            {asset.status === 'completed' && (
              <>
                <img src={asset.finalUrl} alt="optimized" style={{ maxWidth: '100%', height: '150px', objectFit: 'contain', borderRadius: '4px', background: '#eee' }} />
                <div style={{ marginTop: '10px', fontSize: '14px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Before: <strong>{asset.originalSize}</strong></span>
                  <span style={{ color: 'green' }}>After: <strong>{asset.compressedSize}</strong></span>
                </div>
                <div style={{ marginTop: '5px', fontSize: '12px', background: '#e2f9e2', color: 'green', padding: '4px', borderRadius: '4px', fontWeight: 'bold' }}>
                  Saved {asset.savings}!
                </div>
                <button 
                  onClick={() => forceDownload(asset.finalUrl!, asset.finalUrl!.split('/').pop()!)}
                  style={{ background: 'none', border: 'none', color: '#0066cc', textDecoration: 'underline', marginTop: '10px', cursor: 'pointer', fontSize: '14px' }}
                >
                  Download Asset
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}