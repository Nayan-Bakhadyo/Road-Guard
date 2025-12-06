import React, { useState, useRef, useEffect, useCallback } from 'react';
import { inferenceEngine } from './services/inferenceEngine';
import { saveRecord, getAllRecords } from './services/storageService';
import { PotholeRecord, Severity, BoundingBox, VideoSource } from './types';
import { StatsView } from './components/StatsView';

// --- ICONS ---
const Icons = {
  Cpu: () => <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg>,
  Video: () => <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>,
  Record: () => <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" /></svg>,
  Stop: () => <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="1" /></svg>,
  Chart: () => <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
  Settings: () => <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
};

const App: React.FC = () => {
  // State
  const [isRunning, setIsRunning] = useState(false);
  const [view, setView] = useState<'camera' | 'stats'>('camera');
  const [videoSources, setVideoSources] = useState<VideoSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [records, setRecords] = useState<PotholeRecord[]>([]);
  const [lastResult, setLastResult] = useState<PotholeRecord | null>(null);
  const [fps, setFps] = useState(0);
  const [latency, setLatency] = useState(0);
  const [location, setLocation] = useState<{lat: number, lng: number} | null>(null);
  
  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const loopRef = useRef<number>();
  const frameCountRef = useRef(0);
  const lastTimeRef = useRef(performance.now());
  const processingRef = useRef(false);

  // --- 1. Load Resources ---
  useEffect(() => {
    inferenceEngine.loadModel().catch(console.error);
    getAllRecords().then(setRecords).catch(console.error);

    // Enumerate Cameras (Look for GoPro/Webcam)
    const getDevices = async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ video: true }); // Request perm first
        const devices = await navigator.mediaDevices.enumerateDevices();
        const cameras = devices
          .filter(d => d.kind === 'videoinput')
          .map(d => ({ deviceId: d.deviceId, label: d.label || `Camera ${d.deviceId.slice(0,4)}` }));
        setVideoSources(cameras);
        if (cameras.length > 0) setSelectedSourceId(cameras[0].deviceId);
      } catch (e) {
        console.error("Camera permissions denied", e);
      }
    };
    getDevices();
  }, []);

  // --- 2. Camera Stream Handling ---
  useEffect(() => {
    const startStream = async () => {
      if (!selectedSourceId) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { 
            deviceId: { exact: selectedSourceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 }
          }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      } catch (e) {
        console.error("Failed to start stream", e);
      }
    };
    startStream();
  }, [selectedSourceId]);

  // --- 3. GPS Tracker ---
  useEffect(() => {
    if ('geolocation' in navigator) {
      const id = navigator.geolocation.watchPosition(
        p => setLocation({ lat: p.coords.latitude, lng: p.coords.longitude }),
        e => console.warn("GPS Lost", e),
        { enableHighAccuracy: true }
      );
      return () => navigator.geolocation.clearWatch(id);
    }
  }, []);

  // --- 4. Main Inference Loop ---
  const loop = useCallback(() => {
    if (!isRunning || !videoRef.current || !canvasRef.current || !overlayRef.current) return;

    const now = performance.now();
    frameCountRef.current++;
    if (now - lastTimeRef.current >= 1000) {
      setFps(Math.round(frameCountRef.current * 1000 / (now - lastTimeRef.current)));
      frameCountRef.current = 0;
      lastTimeRef.current = now;
    }

    // Skip frames if processing is too slow (simulate hardware limitations)
    if (!processingRef.current) {
      processingRef.current = true;
      
      // Run Inference
      try {
        const result = inferenceEngine.detect(videoRef.current, canvasRef.current);
        setLatency(result.processingTimeMs);

        // Update Overlay
        const ctx = overlayRef.current.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
          
          if (result.detected && result.boundingBox) {
            const { xmin, ymin, xmax, ymax } = result.boundingBox;
            const w = overlayRef.current.width;
            const h = overlayRef.current.height;
            
            // Draw Box
            ctx.strokeStyle = result.severity === Severity.CRITICAL ? '#ef4444' : '#eab308';
            ctx.lineWidth = 3;
            ctx.strokeRect(xmin * w, ymin * h, (xmax - xmin) * w, (ymax - ymin) * h);

            // Save Record (Debounce: only if significant change or time passed? keeping simple for now)
            // For demo: Only save if we haven't saved in last 2 seconds to avoid spam
            const shouldSave = !lastResult || (now - lastResult.timestamp > 2000);
            
            if (shouldSave) {
              const record: PotholeRecord = {
                ...result,
                id: crypto.randomUUID(),
                timestamp: Date.now(),
                latitude: location?.lat || null,
                longitude: location?.lng || null,
                thumbnail: canvasRef.current.toDataURL('image/jpeg', 0.5) // Snapshot
              };
              saveRecord(record);
              setRecords(prev => [...prev, record]);
              setLastResult(record);
            }
          }
        }
      } catch (e) {
        console.error("Inference Error", e);
      } finally {
        processingRef.current = false;
      }
    }

    loopRef.current = requestAnimationFrame(loop);
  }, [isRunning, location, lastResult]);

  useEffect(() => {
    if (isRunning) {
      loopRef.current = requestAnimationFrame(loop);
    } else {
      if (loopRef.current) cancelAnimationFrame(loopRef.current);
      // Clear overlay
      if (overlayRef.current) {
        const ctx = overlayRef.current.getContext('2d');
        ctx?.clearRect(0,0, overlayRef.current.width, overlayRef.current.height);
      }
    }
    return () => { if (loopRef.current) cancelAnimationFrame(loopRef.current); };
  }, [isRunning, loop]);


  if (view === 'stats') {
    return <StatsView records={records} onBack={() => setView('camera')} />;
  }

  return (
    <div className="flex flex-col h-screen w-full bg-slate-900 text-slate-100 font-sans overflow-hidden">
      
      {/* --- TOP BAR --- */}
      <div className="h-14 bg-slate-950 flex items-center justify-between px-4 border-b border-slate-800 z-20">
        <div className="flex items-center gap-3">
           <div className={`w-3 h-3 rounded-full ${isRunning ? 'bg-green-500 animate-pulse' : 'bg-slate-600'}`}></div>
           <h1 className="font-mono font-bold text-lg tracking-wider text-slate-100">
             ROAD<span className="text-blue-500">GUARD</span>.EDGE
           </h1>
        </div>
        
        <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
           <div className="flex items-center gap-2">
             <Icons.Cpu />
             <span>LAT: {latency.toFixed(1)}ms</span>
           </div>
           <div className="flex items-center gap-2">
             <span>FPS: {fps}</span>
           </div>
           <div className={`px-2 py-0.5 rounded ${location ? 'bg-blue-900/50 text-blue-300' : 'bg-red-900/50 text-red-300'}`}>
             {location ? 'GPS LOCK' : 'NO GPS'}
           </div>
        </div>
      </div>

      {/* --- MAIN CONTENT --- */}
      <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
        {/* Helper Canvas for Inference (Hidden) */}
        <canvas ref={canvasRef} className="hidden" width="320" height="320" />
        
        {/* Live Video */}
        <video 
          ref={videoRef} 
          className="absolute inset-0 w-full h-full object-contain bg-slate-900" 
          muted 
          playsInline 
        />
        
        {/* Overlay Canvas */}
        <canvas 
          ref={overlayRef}
          width={1280}
          height={720}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />

        {/* HUD Elements */}
        {!isRunning && (
           <div className="absolute inset-0 bg-black/60 flex items-center justify-center backdrop-blur-sm z-10">
              <div className="text-center p-6 border border-slate-700 bg-slate-900/80 rounded-xl max-w-sm w-full shadow-2xl">
                 <h2 className="text-xl font-bold text-white mb-4">System Ready</h2>
                 <div className="space-y-4">
                    <div className="text-left">
                       <label className="text-xs font-mono text-slate-400 block mb-1">VIDEO SOURCE</label>
                       <div className="relative">
                         <select 
                           value={selectedSourceId}
                           onChange={(e) => setSelectedSourceId(e.target.value)}
                           className="w-full bg-slate-800 border border-slate-600 rounded p-2 text-sm text-white appearance-none focus:border-blue-500 outline-none"
                         >
                           {videoSources.length === 0 && <option>Searching for GoPro...</option>}
                           {videoSources.map(s => (
                             <option key={s.deviceId} value={s.deviceId}>{s.label}</option>
                           ))}
                         </select>
                         <div className="absolute right-3 top-2.5 pointer-events-none text-slate-400">
                            <Icons.Video />
                         </div>
                       </div>
                       <p className="text-[10px] text-slate-500 mt-1">Connect GoPro via USB for best quality.</p>
                    </div>

                    <button 
                       onClick={() => setIsRunning(true)}
                       className="w-full py-3 bg-blue-600 hover:bg-blue-500 rounded font-bold tracking-wide transition-all shadow-[0_0_15px_rgba(37,99,235,0.3)]"
                    >
                       INITIATE SCAN
                    </button>
                 </div>
              </div>
           </div>
        )}
      </div>

      {/* --- BOTTOM CONTROLS --- */}
      <div className="h-20 bg-slate-950 border-t border-slate-800 flex items-center justify-center gap-8 px-4 z-20 shrink-0">
         
         {/* Toggle Record */}
         <button 
           onClick={() => setIsRunning(!isRunning)}
           className={`
             flex flex-col items-center justify-center w-16 h-16 rounded-xl border transition-all active:scale-95
             ${isRunning 
                ? 'bg-red-500/10 border-red-500 text-red-500 hover:bg-red-500/20 shadow-[0_0_10px_rgba(239,68,68,0.2)]' 
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'}
           `}
         >
            {isRunning ? <Icons.Stop /> : <Icons.Record />}
            <span className="text-[10px] font-bold mt-1">{isRunning ? 'STOP' : 'START'}</span>
         </button>

         {/* Stats Button */}
         <button 
           onClick={() => setView('stats')}
           className="flex flex-col items-center justify-center w-16 h-16 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white transition-all active:scale-95"
         >
            <Icons.Chart />
            <span className="text-[10px] font-bold mt-1">LOGS</span>
         </button>

         {/* Info / Count */}
         <div className="flex flex-col items-center justify-center w-24 h-16 bg-slate-900 rounded-xl border border-slate-800">
            <span className="text-2xl font-mono font-bold text-white">{records.length}</span>
            <span className="text-[10px] text-slate-500 uppercase">Detections</span>
         </div>

      </div>
    </div>
  );
};

export default App;