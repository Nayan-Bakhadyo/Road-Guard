export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export enum Severity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL'
}

export interface PotholeDetectionResult {
  detected: boolean;
  confidence: number;
  severity: Severity;
  estimatedDiameterCm: number;
  boundingBox?: BoundingBox;
  processingTimeMs: number;
  description?: string;
}

export interface PotholeRecord extends PotholeDetectionResult {
  id: string;
  timestamp: number;
  latitude: number | null;
  longitude: number | null;
  thumbnail: string; // Base64 image
}

export interface VideoSource {
  deviceId: string;
  label: string;
}