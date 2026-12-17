import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

export type ModelDiseaseClass =
  | 'Healthy'
  | 'Cataract'
  | 'Conjunctivitis'
  | 'Uveitis'
  | 'Eyelid Tumor';

export type ModelClassProbabilities = {
  Cataract: number;
  Conjunctivitis: number;
  Uveitis: number;
  'Eyelid Tumor': number;
};

export type ScanRecord = {
  id: string;
  image_path: string;
  image_url: string;
  predicted_disease: ModelDiseaseClass;
  has_disease: boolean;
  confidence_score: number;
  binary_confidence: number;
  disease_probability: number;
  probabilities: ModelClassProbabilities | null;
  status: 'COMPLETED_NO_DISEASE' | 'COMPLETED_DISEASE_DETECTED';
  created_at: string;
};

const SCAN_HISTORY_STORAGE_KEY = '@eyecare_scan_history_v1';
const MODEL_PORT = '8001';
const REQUEST_TIMEOUT_MS = 30000;

export function getModelServerCandidates(): string[] {
  const envUrl = process.env.EXPO_PUBLIC_MODEL_API_URL?.trim();
  if (envUrl) {
    return [envUrl.replace(/\/+$/, '')];
  }

  const candidates: string[] = [];

  if (Platform.OS === 'web') {
    const webHost =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'localhost';
    candidates.push(`http://${webHost}:${MODEL_PORT}`);
    if (webHost !== 'localhost') {
      candidates.push(`http://localhost:${MODEL_PORT}`);
    }
    return candidates;
  }

  // On Expo Go / physical devices, Constants.expoConfig?.hostUri exposes the dev machine LAN IP
  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(':')[0];
  if (host && host !== '127.0.0.1' && host !== 'localhost') {
    candidates.push(`http://${host}:${MODEL_PORT}`);
  }

  if (Platform.OS === 'android') {
    candidates.push(`http://10.0.2.2:${MODEL_PORT}`);
    candidates.push(`http://127.0.0.1:${MODEL_PORT}`);
  } else {
    if (host) {
      candidates.push(`http://${host}:${MODEL_PORT}`);
    }
    candidates.push(`http://localhost:${MODEL_PORT}`);
  }

  return Array.from(new Set(candidates));
}

export function getModelServerUrl(): string {
  return getModelServerCandidates()[0];
}

async function imageUriToBase64(imageUri: string): Promise<string> {
  if (imageUri.startsWith('data:')) {
    const parts = imageUri.split(',');
    if (parts.length > 1 && parts[1]) {
      return parts[1];
    }
    throw new Error('Selected image data URI is invalid.');
  }

  if (Platform.OS === 'web') {
    const response = await fetch(imageUri);
    if (!response.ok) {
      throw new Error('Unable to read the selected image.');
    }
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        if (!base64) {
          reject(new Error('Selected image could not be encoded.'));
          return;
        }
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Unable to read image data.'));
      reader.readAsDataURL(blob);
    });
  }

  const fileInfo = await FileSystem.getInfoAsync(imageUri);
  if (!fileInfo.exists) {
    throw new Error('Selected image file does not exist or is inaccessible.');
  }
  if (fileInfo.isDirectory || !fileInfo.size) {
    throw new Error('Selected image is empty or invalid.');
  }

  const base64Image = await FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (!base64Image) {
    throw new Error('Selected image could not be converted.');
  }

  return base64Image;
}

async function persistLocalImage(imageUri: string, scanId: string): Promise<string> {
  if (Platform.OS === 'web' || imageUri.startsWith('data:')) {
    return imageUri;
  }

  try {
    const docDir = FileSystem.documentDirectory;
    if (!docDir) return imageUri;

    const scansDir = `${docDir}eye-scans/`;
    const dirInfo = await FileSystem.getInfoAsync(scansDir);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(scansDir, { intermediates: true });
    }

    const ext = imageUri.split('?')[0].split('.').pop()?.toLowerCase();
    const safeExt = ext === 'png' || ext === 'webp' ? ext : 'jpg';
    const destUri = `${scansDir}${scanId}.${safeExt}`;
    await FileSystem.copyAsync({ from: imageUri, to: destUri });
    return destUri;
  } catch {
    return imageUri;
  }
}

type ModelServerResponse = {
  status: 'COMPLETED_NO_DISEASE' | 'COMPLETED_DISEASE_DETECTED';
  hasDisease: boolean;
  predictedClass: ModelDiseaseClass;
  confidence: number;
  binaryConfidence: number;
  diseaseProbability: number;
  multiConfidence: number | null;
  probabilities: ModelClassProbabilities | null;
  error?: string;
};

async function runModelPrediction(base64Image: string): Promise<ModelServerResponse> {
  const candidates = getModelServerCandidates();
  let lastNetworkError: Error | null = null;

  for (const serverUrl of candidates) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${serverUrl}/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ imageBase64: base64Image }),
        signal: controller.signal,
      });

      const data = (await response.json()) as Partial<ModelServerResponse> & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || `Model server returned HTTP ${response.status}`);
      }

      if (!data.predictedClass || typeof data.confidence !== 'number' || !data.status) {
        throw new Error('Model server returned an invalid prediction payload.');
      }

      return data as ModelServerResponse;
    } catch (error) {
      const isNetworkOrTimeout =
        error instanceof Error &&
        (error.name === 'AbortError' ||
          /network request failed|failed to fetch/i.test(error.message));

      if (isNetworkOrTimeout) {
        lastNetworkError = error;
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  const tried = candidates.join(', ');
  if (lastNetworkError?.name === 'AbortError') {
    throw new Error(
      `Model server timed out (${tried}). Please ensure the TFLite model server is running.`
    );
  }
  throw new Error(
    `Cannot reach TFLite model server (${tried}). Start it with: npm run model-server`
  );
}

async function readStoredScans(): Promise<ScanRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScanRecord[]) : [];
  } catch {
    return [];
  }
}

export async function saveScan(imageUri: string): Promise<ScanRecord> {
  const base64Image = await imageUriToBase64(imageUri);
  const prediction = await runModelPrediction(base64Image);

  const id = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const storedUri = await persistLocalImage(imageUri, id);

  const record: ScanRecord = {
    id,
    image_path: storedUri,
    image_url: storedUri,
    predicted_disease: prediction.predictedClass,
    has_disease: prediction.hasDisease,
    confidence_score: prediction.confidence,
    binary_confidence: prediction.binaryConfidence,
    disease_probability: prediction.diseaseProbability,
    probabilities: prediction.probabilities,
    status: prediction.status,
    created_at: new Date().toISOString(),
  };

  const existing = await readStoredScans();
  const updated = [record, ...existing];
  await AsyncStorage.setItem(SCAN_HISTORY_STORAGE_KEY, JSON.stringify(updated));

  return record;
}

export async function getScanHistory(): Promise<ScanRecord[]> {
  const records = await readStoredScans();
  return records.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function getScanById(scanId: string): Promise<ScanRecord> {
  const records = await readStoredScans();
  const match = records.find((item) => item.id === scanId);
  if (!match) {
    throw new Error('Scan record could not be found.');
  }
  return match;
}

export async function deleteScanById(scanId: string): Promise<void> {
  const records = await readStoredScans();
  const filtered = records.filter((item) => item.id !== scanId);
  await AsyncStorage.setItem(SCAN_HISTORY_STORAGE_KEY, JSON.stringify(filtered));
}
