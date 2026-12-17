import { Ionicons } from '@expo/vector-icons';
import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveScan } from '../../src/services/scanService';

const COLORS = {
  navy: '#123B63',
  blue: '#2674AD',
  blueDark: '#1C5C91',
  background: '#F5F8FC',
  white: '#FFFFFF',
  text: '#20364D',
  muted: '#718198',
  border: '#E3EAF2',
  lightBlue: '#EAF4FC',
  red: '#D94B59',
};

export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [showInstructions, setShowInstructions] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Opening image picker...');
  const [errorMessage, setErrorMessage] = useState('');

  const [permission, requestPermission] = useCameraPermissions();
  const [cameraVisible, setCameraVisible] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [facing, setFacing] = useState<CameraType>('back');
  const [torchEnabled, setTorchEnabled] = useState(false);
  const cameraRef = useRef<CameraView | null>(null);

  const launchNativeCameraFallback = async () => {
    try {
      const pickerPerm = await ImagePicker.requestCameraPermissionsAsync();
      if (!pickerPerm.granted) {
        setErrorMessage(
          'Camera permission is required to take an eye photo. Please allow camera access in your device settings.'
        );
        return;
      }

      setLoadingMessage('Opening camera...');
      setIsLoading(true);

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });

      if (!result.canceled && result.assets.length > 0) {
        setSelectedImage(result.assets[0].uri);
      }
    } catch {
      setErrorMessage(
        'Unable to open the camera on this device. Please choose an image from your gallery.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const takePhoto = async () => {
    setErrorMessage('');

    try {
      if (Platform.OS === 'web') {
        const available = await CameraView.isAvailableAsync();
        if (!available) {
          await launchNativeCameraFallback();
          return;
        }
      }

      if (!permission?.granted) {
        const nextPerm = await requestPermission();
        if (!nextPerm.granted) {
          setErrorMessage(
            'Camera permission is required to take an eye photo. Please allow camera access.'
          );
          return;
        }
      }

      setCameraReady(false);
      setCapturing(false);
      setCameraVisible(true);
    } catch {
      await launchNativeCameraFallback();
    }
  };

  const captureFromCameraView = async () => {
    if (!cameraRef.current || capturing) {
      return;
    }

    try {
      setCapturing(true);
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        base64: Platform.OS === 'web',
      });

      const capturedUri =
        photo?.uri ||
        (photo?.base64 ? `data:image/jpeg;base64,${photo.base64}` : null);

      if (!capturedUri) {
        throw new Error('No image was captured.');
      }

      setSelectedImage(capturedUri);
      setCameraVisible(false);
      setTorchEnabled(false);
    } catch {
      setCameraVisible(false);
      setTorchEnabled(false);
      await launchNativeCameraFallback();
    } finally {
      setCapturing(false);
    }
  };

  const chooseFromGallery = async () => {
    setErrorMessage('');

    try {
      setLoadingMessage('Opening image picker...');
      setIsLoading(true);

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });

      if (!result.canceled && result.assets.length > 0) {
        setSelectedImage(result.assets[0].uri);
      }
    } catch {
      setErrorMessage('Unable to open your gallery. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const openInstructions = () => {
    setShowInstructions(true);
  };

  const continueToDiagnosis = async () => {
    if (!selectedImage) {
      setErrorMessage('Please select an eye image first.');
      return;
    }

    try {
      setErrorMessage('');
      setLoadingMessage('Running eye disease classification model...');
      setIsLoading(true);

      const savedScan = await saveScan(selectedImage);

      router.push({
        pathname: '/scan/result',
        params: {
          scanId: savedScan.id,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Something went wrong while analyzing your scan.';

      setErrorMessage(message);
      Alert.alert('Analysis could not complete', message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>Eye Scan</Text>
          <Text style={styles.headerSubtitle}>Image-based eye assessment</Text>
        </View>

        <Pressable onPress={openInstructions} style={styles.helpButton}>
          <Ionicons
            name="information-circle-outline"
            size={25}
            color={COLORS.blue}
          />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {!selectedImage ? (
          <>
            {/* Intro */}
            <View style={styles.introSection}>
              <Text style={styles.heading}>Let&apos;s examine your eyes</Text>
              <Text style={styles.description}>
                Capture a new photo or select an existing image of your eye to
                begin.
              </Text>
            </View>

            {/* Image selection area */}
            <View style={styles.imagePlaceholder}>
              <View style={styles.eyeIconCircle}>
                <Ionicons
                  name="eye-outline"
                  size={48}
                  color={COLORS.blue}
                />
              </View>

              <Text style={styles.placeholderTitle}>
                Your eye image will appear here
              </Text>
              <Text style={styles.placeholderDescription}>
                Choose a clear and well-focused image
              </Text>
            </View>

            {/* Camera button */}
            <Pressable
              onPress={takePhoto}
              disabled={isLoading}
              style={styles.actionButton}
            >
              <LinearGradient
                colors={['#1C5C91', '#3988C5']}
                style={styles.cameraButtonGradient}
              >
                <Ionicons name="camera-outline" size={25} color="#FFFFFF" />
                <View style={styles.actionTextContainer}>
                  <Text style={styles.cameraButtonTitle}>Take a Photo</Text>
                  <Text style={styles.cameraButtonSubtitle}>
                    Use your device camera
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={22}
                  color="#FFFFFF"
                />
              </LinearGradient>
            </Pressable>

            {/* Gallery button */}
            <Pressable
              onPress={chooseFromGallery}
              disabled={isLoading}
              style={styles.galleryButton}
            >
              <Ionicons
                name="images-outline"
                size={24}
                color={COLORS.blue}
              />
              <View style={styles.actionTextContainer}>
                <Text style={styles.galleryButtonTitle}>
                  Choose from Gallery
                </Text>
                <Text style={styles.galleryButtonSubtitle}>
                  Upload an existing eye image
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={21}
                color={COLORS.muted}
              />
            </Pressable>

            <Pressable
              onPress={openInstructions}
              style={styles.instructionLink}
            >
              <Ionicons
                name="information-circle-outline"
                size={17}
                color={COLORS.blue}
              />
              <Text style={styles.instructionLinkText}>
                View image guidelines
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            {/* Image preview */}
            <View style={styles.introSection}>
              <Text style={styles.heading}>Review your image</Text>
              <Text style={styles.description}>
                Check that your eye is clearly visible before continuing.
              </Text>
            </View>

            <View style={styles.previewContainer}>
              <Image
                source={{ uri: selectedImage }}
                style={styles.previewImage}
                resizeMode="contain"
              />
            </View>

            <View style={styles.selectedLabel}>
              <Ionicons
                name="checkmark-circle"
                size={19}
                color="#29966B"
              />
              <Text style={styles.selectedLabelText}>
                Image selected successfully
              </Text>
            </View>

            <Pressable
              onPress={continueToDiagnosis}
              disabled={isLoading}
              style={styles.actionButton}
            >
              <LinearGradient
                colors={['#1C5C91', '#3988C5']}
                style={styles.continueButtonGradient}
              >
                <Text style={styles.cameraButtonTitle}>
                  {isLoading ? 'Analyzing Image...' : 'Continue to Diagnosis'}
                </Text>
                {isLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name="arrow-forward"
                    size={21}
                    color="#FFFFFF"
                  />
                )}
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={() => setSelectedImage(null)}
              disabled={isLoading}
              style={styles.changeImageButton}
            >
              <Ionicons
                name="refresh-outline"
                size={19}
                color={COLORS.blue}
              />
              <Text style={styles.changeImageText}>Choose Another Image</Text>
            </Pressable>
          </>
        )}

        {isLoading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={COLORS.blue} />
            <Text style={styles.loadingText}>{loadingMessage}</Text>
          </View>
        )}

        {!!errorMessage && (
          <View style={styles.errorContainer}>
            <Ionicons
              name="information-circle-outline"
              size={19}
              color={COLORS.red}
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        <View style={styles.bottomNote}>
          <Ionicons
            name="shield-checkmark-outline"
            size={19}
            color={COLORS.blue}
          />
          <Text style={styles.bottomNoteText}>
            Your image will be analyzed by the trained eye disease model
            (Healthy, Cataract, Conjunctivitis, Uveitis, or Eyelid Tumor). Always
            consult an eye-care professional for medical advice.
          </Text>
        </View>
      </ScrollView>

      {/* Live Camera Viewfinder Modal */}
      <Modal
        visible={cameraVisible}
        animationType="slide"
        onRequestClose={() => {
          setCameraVisible(false);
          setTorchEnabled(false);
        }}
      >
        <View style={styles.cameraContainer}>
          <StatusBar barStyle="light-content" />
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            enableTorch={torchEnabled}
            onCameraReady={() => setCameraReady(true)}
            onMountError={() => {
              setCameraVisible(false);
              setTorchEnabled(false);
              launchNativeCameraFallback();
            }}
          />

          <View style={styles.cameraOverlay}>
            <View
              style={[
                styles.cameraTopBar,
                { paddingTop: Math.max(insets.top, 16) },
              ]}
            >
              <Pressable
                style={styles.cameraIconBtn}
                onPress={() => {
                  setCameraVisible(false);
                  setTorchEnabled(false);
                }}
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </Pressable>

              <View style={styles.cameraBadge}>
                <View style={styles.cameraBadgeDot} />
                <Text style={styles.cameraBadgeText}>EYE CAMERA</Text>
              </View>

              <Pressable
                style={styles.cameraIconBtn}
                onPress={() => setTorchEnabled((prev) => !prev)}
              >
                <Ionicons
                  name={torchEnabled ? 'flash' : 'flash-off'}
                  size={22}
                  color={torchEnabled ? '#FACC15' : '#FFFFFF'}
                />
              </Pressable>
            </View>

            <View style={styles.reticleWrapper}>
              <View style={styles.reticleCircle}>
                <View style={styles.reticleInnerDot} />
              </View>
              <Text style={styles.reticleHint}>
                Center the eye inside the circle
              </Text>
            </View>

            <View
              style={[
                styles.cameraBottomBar,
                { paddingBottom: Math.max(insets.bottom, 24) },
              ]}
            >
              <Pressable
                style={styles.cameraIconBtn}
                onPress={() =>
                  setFacing((prev) => (prev === 'back' ? 'front' : 'back'))
                }
              >
                <Ionicons name="camera-reverse-outline" size={24} color="#FFFFFF" />
              </Pressable>

              <Pressable
                style={[
                  styles.shutterOuter,
                  (!cameraReady || capturing) && styles.shutterDisabled,
                ]}
                onPress={captureFromCameraView}
                disabled={!cameraReady || capturing}
              >
                <View style={styles.shutterInner}>
                  {capturing ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : null}
                </View>
              </Pressable>

              <Pressable
                style={styles.cameraIconBtn}
                onPress={() => {
                  setCameraVisible(false);
                  setTorchEnabled(false);
                  chooseFromGallery();
                }}
              >
                <Ionicons name="images-outline" size={23} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Image instructions popup */}
      <Modal
        visible={showInstructions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowInstructions(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <View style={styles.modalIconCircle}>
              <Ionicons name="eye" size={30} color={COLORS.blue} />
            </View>

            <Text style={styles.modalTitle}>Before You Scan</Text>
            <Text style={styles.modalSubtitle}>
              Follow these simple guidelines for a better-quality eye image.
            </Text>

            <View style={styles.guidelineRow}>
              <View style={styles.guidelineIcon}>
                <Ionicons name="scan-outline" size={21} color={COLORS.blue} />
              </View>
              <View style={styles.guidelineTextContainer}>
                <Text style={styles.guidelineTitle}>Focus on the eye</Text>
                <Text style={styles.guidelineDescription}>
                  Keep the affected eye clearly visible and in focus.
                </Text>
              </View>
            </View>

            <View style={styles.guidelineRow}>
              <View style={styles.guidelineIcon}>
                <Ionicons name="sunny-outline" size={21} color="#C58B25" />
              </View>
              <View style={styles.guidelineTextContainer}>
                <Text style={styles.guidelineTitle}>Choose good lighting</Text>
                <Text style={styles.guidelineDescription}>
                  Take the photo in a bright, well-lit area.
                </Text>
              </View>
            </View>

            <View style={styles.guidelineRow}>
              <View style={styles.guidelineIcon}>
                <Ionicons name="camera-outline" size={21} color={COLORS.blue} />
              </View>
              <View style={styles.guidelineTextContainer}>
                <Text style={styles.guidelineTitle}>Keep the image clear</Text>
                <Text style={styles.guidelineDescription}>
                  Avoid blurry, dark or overexposed photographs.
                </Text>
              </View>
            </View>

            <View style={styles.guidelineRow}>
              <View style={styles.guidelineIcon}>
                <Ionicons name="eye-outline" size={21} color={COLORS.blue} />
              </View>
              <View style={styles.guidelineTextContainer}>
                <Text style={styles.guidelineTitle}>Show the affected area</Text>
                <Text style={styles.guidelineDescription}>
                  Make sure the eye is not hidden by hair, shadows or objects.
                </Text>
              </View>
            </View>

            <View style={styles.guidelineRow}>
              <View style={styles.guidelineIcon}>
                <Ionicons name="ban-outline" size={21} color={COLORS.red} />
              </View>
              <View style={styles.guidelineTextContainer}>
                <Text style={styles.guidelineTitle}>Avoid filters</Text>
                <Text style={styles.guidelineDescription}>
                  Do not apply beauty filters or image effects.
                </Text>
              </View>
            </View>

            <View style={styles.tipBox}>
              <Ionicons
                name="information-circle"
                size={19}
                color={COLORS.blue}
              />
              <Text style={styles.tipText}>
                A good-quality image helps the assessment, but cannot guarantee
                a correct diagnosis.
              </Text>
            </View>

            <Pressable
              onPress={() => setShowInstructions(false)}
              style={styles.modalButton}
            >
              <LinearGradient
                colors={['#1C5C91', '#3988C5']}
                style={styles.modalButtonGradient}
              >
                <Text style={styles.modalButtonText}>
                  I Understand, Continue
                </Text>
                <Ionicons name="arrow-forward" size={19} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 15,
    backgroundColor: COLORS.background,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 13,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.navy,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  helpButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 35,
  },
  introSection: {
    marginBottom: 20,
  },
  heading: {
    fontSize: 23,
    fontWeight: '700',
    color: COLORS.navy,
  },
  description: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.muted,
    marginTop: 7,
  },
  imagePlaceholder: {
    height: 205,
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    marginBottom: 20,
  },
  eyeIconCircle: {
    width: 83,
    height: 83,
    borderRadius: 42,
    backgroundColor: COLORS.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  placeholderTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  placeholderDescription: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 6,
  },
  actionButton: {
    borderRadius: 15,
    overflow: 'hidden',
    marginBottom: 12,
  },
  cameraButtonGradient: {
    minHeight: 70,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  actionTextContainer: {
    flex: 1,
  },
  cameraButtonTitle: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  cameraButtonSubtitle: {
    color: '#E1EFFB',
    fontSize: 11,
    marginTop: 4,
  },
  galleryButton: {
    minHeight: 70,
    paddingHorizontal: 18,
    backgroundColor: COLORS.white,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  galleryButtonTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  galleryButtonSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  instructionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 17,
  },
  instructionLinkText: {
    color: COLORS.blue,
    fontSize: 12,
    fontWeight: '600',
  },
  previewContainer: {
    height: 300,
    backgroundColor: COLORS.white,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  selectedLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginVertical: 16,
  },
  selectedLabelText: {
    color: '#27845F',
    fontSize: 12,
    fontWeight: '600',
  },
  continueButtonGradient: {
    minHeight: 55,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  changeImageButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 17,
  },
  changeImageText: {
    color: COLORS.blue,
    fontSize: 13,
    fontWeight: '600',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    padding: 15,
  },
  loadingText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFF0F0',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  errorText: {
    flex: 1,
    color: COLORS.red,
    fontSize: 12,
    lineHeight: 18,
  },
  bottomNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: COLORS.lightBlue,
    borderRadius: 12,
    padding: 13,
    marginTop: 17,
  },
  bottomNoteText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
    color: COLORS.muted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(12, 32, 52, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 17,
    paddingVertical: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.white,
    borderRadius: 22,
    paddingHorizontal: 21,
    paddingTop: 23,
    maxHeight: '95%',
  },
  modalIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: COLORS.navy,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 7,
    marginBottom: 15,
  },
  guidelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 13,
  },
  guidelineIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: COLORS.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guidelineTextContainer: {
    flex: 1,
  },
  guidelineTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  guidelineDescription: {
    fontSize: 10,
    lineHeight: 15,
    color: COLORS.muted,
    marginTop: 3,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.lightBlue,
    padding: 11,
    borderRadius: 11,
    marginTop: 2,
    marginBottom: 15,
  },
  tipText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 15,
    color: COLORS.text,
  },
  modalButton: {
    borderRadius: 13,
    overflow: 'hidden',
  },
  modalButtonGradient: {
    height: 49,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  modalButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    pointerEvents: 'box-none',
  },
  cameraTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  cameraIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
  },
  cameraBadgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  cameraBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  reticleWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleCircle: {
    width: 230,
    height: 230,
    borderRadius: 115,
    borderWidth: 2.5,
    borderColor: 'rgba(57, 136, 197, 0.9)',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#3988C5',
  },
  reticleHint: {
    marginTop: 16,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    overflow: 'hidden',
  },
  cameraBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 24,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterDisabled: {
    opacity: 0.6,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#2674AD',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
