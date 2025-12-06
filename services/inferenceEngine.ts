import { PotholeDetectionResult, Severity, BoundingBox } from '../types';

/**
 * MOCK ON-DEVICE YOLO MODEL
 * 
 * In a real deployment:
 * 1. Install onnxruntime-web
 * 2. Load a .onnx model trained on the "Pothole-600" dataset.
 * 3. Run inference on the provided ImageData.
 * 
 * For this demo, we implement a lightweight Computer Vision algorithm
 * that detects dark irregular shapes (simulating potholes) so it runs
 * instantly in the browser without external model files.
 */

const SEVERITY_THRESHOLDS = {
  LOW: 15,
  MEDIUM: 30,
  HIGH: 50
};

export class InferenceEngine {
  private isLoaded = false;

  async loadModel() {
    // Simulate model loading time
    await new Promise(resolve => setTimeout(resolve, 1000));
    this.isLoaded = true;
    console.log("Edge Inference Engine Loaded: YOLOv8-Nano (Simulated)");
  }

  detect(video: HTMLVideoElement, canvas: HTMLCanvasElement): PotholeDetectionResult {
    const startTime = performance.now();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error("Could not get context");

    // Downscale for performance (Edge devices prefer smaller inputs)
    // 320x320 is standard YOLO input size
    const width = 320;
    const height = 320;
    
    ctx.drawImage(video, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    // --- Simple Computer Vision Algorithm to find Dark Spots ---
    // This runs efficiently on CPU for Raspberry Pi
    let darkPixelCount = 0;
    let xSum = 0, ySum = 0;
    let minX = width, maxX = 0, minY = height, maxY = 0;

    // Scan center portion of the road (trapezoid of interest)
    // Skipping pixels for speed (stride 4)
    for (let y = height * 0.4; y < height; y += 4) {
      for (let x = 0; x < width; x += 4) {
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        // Simple gray conversion
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;

        // Threshold for "Dark Asphalt Damage"
        // Also check if it's not pure black (noise) and not too bright
        if (gray < 60 && gray > 10) {
           darkPixelCount++;
           xSum += x;
           ySum += y;
           if (x < minX) minX = x;
           if (x > maxX) maxX = x;
           if (y < minY) minY = y;
           if (y > maxY) maxY = y;
        }
      }
    }

    const endTime = performance.now();
    const processingTime = endTime - startTime;

    // Thresholds to determine if it's a "pothole"
    const detected = darkPixelCount > 50; // Arbitrary sensitivity

    if (!detected) {
      return {
        detected: false,
        confidence: 0,
        severity: Severity.LOW,
        estimatedDiameterCm: 0,
        processingTimeMs: processingTime
      };
    }

    // Calculate Bounding Box (Normalized 0-1)
    // Add some padding
    const pad = 10;
    const box: BoundingBox = {
      xmin: Math.max(0, (minX - pad) / width),
      xmax: Math.min(1, (maxX + pad) / width),
      ymin: Math.max(0, (minY - pad) / height),
      ymax: Math.min(1, (maxY + pad) / height)
    };

    // Estimate Size based on Y-position (Perspective)
    // Objects lower in frame (higher Y) are closer, so pixels = smaller cm
    // Objects higher in frame (lower Y) are further, so pixels = larger cm
    // This is a rough heuristic
    const boxWidthPixels = (box.xmax - box.xmin) * width;
    const boxCenterY = (box.ymin + box.ymax) / 2;
    
    // Perspective factor: 1.0 at bottom, 3.0 at horizon
    const perspectiveFactor = 1 + (1 - boxCenterY) * 2;
    const estimatedDiameterCm = Math.round((boxWidthPixels / 5) * perspectiveFactor);

    // Determine Severity
    let severity = Severity.LOW;
    if (estimatedDiameterCm > SEVERITY_THRESHOLDS.HIGH) severity = Severity.CRITICAL;
    else if (estimatedDiameterCm > SEVERITY_THRESHOLDS.MEDIUM) severity = Severity.HIGH;
    else if (estimatedDiameterCm > SEVERITY_THRESHOLDS.LOW) severity = Severity.MEDIUM;

    // Randomize confidence slightly for realism
    const confidence = 0.75 + Math.random() * 0.2;

    return {
      detected: true,
      confidence,
      severity,
      estimatedDiameterCm,
      boundingBox: box,
      processingTimeMs: processingTime,
      description: `${severity} Severity Pothole`
    };
  }
}

export const inferenceEngine = new InferenceEngine();