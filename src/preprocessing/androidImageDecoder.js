/**
 * Android Image Input Decoding Boundary
 *
 * Provides Android-compatible decoding of JPEG, PNG, and standard image file URIs
 * into raw 3-channel RGB pixel data { width, height, data: Uint8Array, channels: 3 }
 * compatible with decodeImage() and preprocessImage().
 */

import { NativeModules } from 'react-native';
import { preprocessImage } from './index.js';

const { ImageDecoder } = NativeModules || {};

/**
 * Fast Base64 to Uint8Array decoder.
 * Uses global.atob in React Native / Hermes or standard buffer decode fallback.
 *
 * @param {string} base64
 * @returns {Uint8Array}
 */
export function base64ToUint8Array(base64) {
  if (typeof global !== 'undefined' && typeof global.atob === 'function') {
    const binaryStr = global.atob(base64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  }

  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }

  // Pure JavaScript base64 lookup fallback
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }

  const len = base64.length;
  let bufferLength = base64.length * 0.75;
  if (base64[len - 1] === '=') bufferLength--;
  if (base64[len - 2] === '=') bufferLength--;

  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const encoded1 = lookup[base64.charCodeAt(i)];
    const encoded2 = lookup[base64.charCodeAt(i + 1)];
    const encoded3 = lookup[base64.charCodeAt(i + 2)];
    const encoded4 = lookup[base64.charCodeAt(i + 3)];

    bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
    if (p < bufferLength) bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    if (p < bufferLength) bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
  }

  return bytes;
}

/**
 * Decodes a JPEG or PNG image from an Android URI into raw 3-channel RGB pixel data.
 *
 * @param {string} imageUri - File path or URI (e.g. file:///..., content://..., android.resource://...)
 * @returns {Promise<{ width: number, height: number, data: Uint8Array, channels: 3 }>}
 */
export async function decodeImageUri(imageUri) {
  if (!imageUri || typeof imageUri !== 'string') {
    throw new Error('Image decoding failed: Expected a non-empty string URI.');
  }

  if (!ImageDecoder || typeof ImageDecoder.decodeImageUri !== 'function') {
    throw new Error(
      'Image decoding failed: Native ImageDecoder module not available. ' +
      'Ensure the native Android module is registered.'
    );
  }

  const result = await ImageDecoder.decodeImageUri(imageUri);
  if (!result || typeof result !== 'object') {
    throw new Error('Image decoding failed: Native decoder returned null or invalid result.');
  }

  const { width, height, channels = 3, dataBase64 } = result;

  if (typeof width !== 'number' || typeof height !== 'number' || width <= 0 || height <= 0) {
    throw new Error('Image decoding failed: Invalid dimensions (' + width + 'x' + height + ').');
  }

  if (!dataBase64 || typeof dataBase64 !== 'string') {
    throw new Error('Image decoding failed: Missing base64 pixel data from native decoder.');
  }

  const data = base64ToUint8Array(dataBase64);

  const expectedLength = width * height * 3;
  if (data.length !== expectedLength) {
    throw new Error(
      'Image decoding failed: Pixel buffer length mismatch. Expected ' +
      expectedLength + ' (' + width + 'x' + height + 'x3), received ' + data.length + '.'
    );
  }

  return {
    width,
    height,
    data,
    channels: 3,
  };
}

/**
 * Decodes an Android image URI and preprocesses it into a model-ready TFLite tensor.
 *
 * Android image URI
 * → decodeImageUri(imageUri)
 * → preprocessImage(decodedImage)
 * → Float32Array [1, 224, 224, 3]
 *
 * @param {string} imageUri - Android image file or content URI
 * @returns {Promise<import('./tensorFormatter.js').TFLiteInputTensor>}
 */
export async function preprocessImageUri(imageUri) {
  const decodedImage = await decodeImageUri(imageUri);
  return preprocessImage(decodedImage);
}

export default {
  decodeImageUri,
  base64ToUint8Array,
  preprocessImageUri,
};
