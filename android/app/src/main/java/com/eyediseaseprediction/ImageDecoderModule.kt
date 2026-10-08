ackage com.eyediseaseprediction

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import java.io.File
import java.io.InputStream

/**
 * ImageDecoderModule
 *
 * Android native module providing hardware-accelerated image decoding for JPEG, PNG,
 * and other standard image formats from file, content, or asset URIs.
 *
 * Converts native bitmap pixels to 3-channel RGB byte array and returns dimensions
 * and Base64 encoded pixel data for zero-copy JS bridge transport.
 */
class ImageDecoderModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "ImageDecoder"

    @ReactMethod
    fun decodeImageUri(uriString: String, promise: Promise) {
        try {
            val uri = Uri.parse(uriString)
            val inputStream: InputStream? = when {
                uri.scheme.equals("content", ignoreCase = true) -> {
                    reactContext.contentResolver.openInputStream(uri)
                }
                uri.scheme.equals("android.resource", ignoreCase = true) -> {
                    reactContext.contentResolver.openInputStream(uri)
                }
                uri.scheme.equals("file", ignoreCase = true) -> {
                    val path = uri.path ?: uriString.removePrefix("file://")
                    File(path).inputStream()
                }
                uri.scheme == null -> {
                    File(uriString).inputStream()
                }
                else -> {
                    try {
                        reactContext.contentResolver.openInputStream(uri)
                    } catch (e: Exception) {
                        val path = uri.path ?: uriString
                        File(path).inputStream()
                    }
                }
            }

            if (inputStream == null) {
                promise.reject("ERR_IMAGE_DECODE", "Could not open stream for URI: $uriString")
                return
            }

            // Decode image using Android's native BitmapFactory (JPEG, PNG, WebP)
            val bitmap: Bitmap? = inputStream.use { stream ->
                BitmapFactory.decodeStream(stream)
            }

            if (bitmap == null) {
                promise.reject(
                    "ERR_IMAGE_DECODE",
                    "Failed to decode image from URI: $uriString (unsupported format or corrupted image)"
                )
                return
            }

            val width = bitmap.width
            val height = bitmap.height
            val numPixels = width * height
            val pixels = IntArray(numPixels)

            // Extract ARGB pixels
            bitmap.getPixels(pixels, 0, width, 0, 0, width, height)

            // Convert ARGB to raw 3-channel RGB byte array (order: R, G, B)
            val rgbBytes = ByteArray(numPixels * 3)
            var byteIdx = 0
            for (pixel in pixels) {
                rgbBytes[byteIdx++] = ((pixel shr 16) and 0xFF).toByte() // Red
                rgbBytes[byteIdx++] = ((pixel shr 8) and 0xFF).toByte()  // Green
                rgbBytes[byteIdx++] = (pixel and 0xFF).toByte()         // Blue
            }

            // Encode to Base64 for fast transport across RN bridge
            val base64Data = Base64.encodeToString(rgbBytes, Base64.NO_WRAP)

            val result: WritableMap = Arguments.createMap().apply {
                putInt("width", width)
                putInt("height", height)
                putInt("channels", 3)
                putString("dataBase64", base64Data)
            }

            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("ERR_IMAGE_DECODE", "Image decoding exception: ${e.message}", e)
        }
    }
}
