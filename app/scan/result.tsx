import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getScanById,
  ScanRecord,
} from '../../src/services/scanService';

const COLORS = {
  navy: '#123B63',
  blue: '#2674AD',
  background: '#F5F8FC',
  white: '#FFFFFF',
  text: '#20364D',
  muted: '#718198',
  border: '#E3EAF2',
  lightBlue: '#EAF4FC',
  green: '#29966B',
  lightGreen: '#E8F6EF',
  red: '#D94B59',
  lightRed: '#FFF0F0',
};

const MODEL_CLASS_ORDER = [
  'Cataract',
  'Conjunctivitis',
  'Uveitis',
  'Eyelid Tumor',
] as const;

export default function ResultScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scanId } = useLocalSearchParams<{ scanId: string }>();

  const [scan, setScan] = useState<ScanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let isMounted = true;

    const loadResult = async () => {
      if (!scanId) {
        setErrorMessage('Scan ID is missing.');
        setLoading(false);
        return;
      }

      try {
        const result = await getScanById(scanId);

        if (isMounted) {
          setScan(result);
        }
      } catch (error) {
        if (isMounted) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Unable to load the scan result.'
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadResult();

    return () => {
      isMounted = false;
    };
  }, [scanId]);

  const formattedDate = scan
    ? new Date(scan.created_at).toLocaleString()
    : '';

  const isHealthy = scan ? !scan.has_disease : false;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.replace('/(tabs)' as never)}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Scan Result</Text>
          <Text style={styles.headerSubtitle}>Model prediction output</Text>
        </View>

        <View style={{ width: 42 }} />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.blue} />
          <Text style={styles.loadingText}>Loading your result...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={42}
            color={COLORS.red}
          />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace('/history' as never)}
          >
            <Text style={styles.primaryButtonText}>Go to History</Text>
          </Pressable>
        </View>
      ) : scan ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.successHeading}>
            <View
              style={[
                styles.successIcon,
                {
                  backgroundColor: isHealthy
                    ? COLORS.lightGreen
                    : COLORS.lightRed,
                },
              ]}
            >
              <Ionicons
                name={isHealthy ? 'checkmark-circle' : 'alert-circle'}
                size={25}
                color={isHealthy ? COLORS.green : COLORS.red}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heading}>
                {isHealthy ? 'No Disease Detected' : 'Disease Indicator Detected'}
              </Text>
              <Text style={styles.subheading}>
                Scan saved to your local history.
              </Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Scanned Eye Image</Text>

          <View style={styles.imageCard}>
            {scan.image_url ? (
              <Image
                source={{ uri: scan.image_url }}
                style={styles.scanImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.imageUnavailable}>
                <Ionicons
                  name="image-outline"
                  size={35}
                  color={COLORS.muted}
                />
                <Text style={styles.subheading}>Image unavailable</Text>
              </View>
            )}
          </View>

          <View style={styles.resultCard}>
            <View style={styles.resultCardHeader}>
              <Ionicons
                name="analytics-outline"
                size={22}
                color={COLORS.blue}
              />
              <Text style={styles.resultCardTitle}>Classification Result</Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: isHealthy
                    ? COLORS.lightGreen
                    : COLORS.lightRed,
                },
              ]}
            >
              <Ionicons
                name={isHealthy ? 'shield-checkmark-outline' : 'warning-outline'}
                size={17}
                color={isHealthy ? COLORS.green : COLORS.red}
              />
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: isHealthy ? COLORS.green : COLORS.red },
                ]}
              >
                {isHealthy ? 'Binary Model: Healthy' : 'Binary Model: Disease Detected'}
              </Text>
            </View>

            <Text style={styles.resultLabel}>Predicted Class</Text>
            <Text style={styles.resultValue}>{scan.predicted_disease}</Text>

            <View style={styles.metricsRow}>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>Prediction Confidence</Text>
                <Text style={styles.metricValue}>
                  {(scan.confidence_score * 100).toFixed(1)}%
                </Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>Binary Score</Text>
                <Text style={styles.metricValue}>
                  {(scan.disease_probability * 100).toFixed(1)}%
                </Text>
              </View>
            </View>

            {scan.probabilities ? (
              <View style={styles.probabilitiesBlock}>
                <Text style={styles.probabilitiesTitle}>
                  Multiclass Probabilities
                </Text>
                {MODEL_CLASS_ORDER.map((className) => {
                  const prob = scan.probabilities?.[className] ?? 0;
                  const pct = Math.max(0, Math.min(100, prob * 100));
                  const isPredicted = scan.predicted_disease === className;
                  return (
                    <View key={className} style={styles.probRow}>
                      <View style={styles.probHeader}>
                        <Text
                          style={[
                            styles.probLabel,
                            isPredicted && styles.probLabelActive,
                          ]}
                        >
                          {className}
                        </Text>
                        <Text
                          style={[
                            styles.probPercent,
                            isPredicted && styles.probLabelActive,
                          ]}
                        >
                          {pct.toFixed(1)}%
                        </Text>
                      </View>
                      <View style={styles.probBarTrack}>
                        <View
                          style={[
                            styles.probBarFill,
                            {
                              width: `${pct}%`,
                              backgroundColor: isPredicted
                                ? COLORS.blue
                                : '#A9C4DC',
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.healthyNote}>
                Binary classifier score ({(scan.disease_probability * 100).toFixed(1)}%)
                is below the 60% disease threshold, so the eye is classified as
                Healthy.
              </Text>
            )}
          </View>

          <View style={styles.dateCard}>
            <Ionicons
              name="calendar-outline"
              size={20}
              color={COLORS.blue}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.dateLabel}>Scan date and time</Text>
              <Text style={styles.dateValue}>{formattedDate}</Text>
            </View>
          </View>

          <View style={styles.disclaimer}>
            <Ionicons
              name="information-circle-outline"
              size={19}
              color={COLORS.blue}
            />
            <Text style={styles.disclaimerText}>
              AI-generated predictions are intended for informational screening
              only and are not a substitute for professional medical diagnosis.
              Please consult a qualified eye-care professional.
            </Text>
          </View>

          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace('/history' as never)}
          >
            <Ionicons name="time-outline" size={19} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>View Scan History</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryButton}
            onPress={() => router.replace('/scan' as never)}
          >
            <Ionicons
              name="scan-outline"
              size={19}
              color={COLORS.blue}
            />
            <Text style={styles.secondaryButtonText}>Start New Scan</Text>
          </Pressable>
        </ScrollView>
      ) : null}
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
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 35,
  },
  successHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 22,
  },
  successIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navy,
  },
  subheading: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 10,
  },
  imageCard: {
    height: 250,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 17,
  },
  scanImage: {
    width: '100%',
    height: '100%',
  },
  imageUnavailable: {
    alignItems: 'center',
    gap: 8,
  },
  resultCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 17,
    marginBottom: 14,
  },
  resultCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 15,
  },
  resultCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navy,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 17,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  resultLabel: {
    fontSize: 11,
    color: COLORS.muted,
  },
  resultValue: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.navy,
    marginTop: 5,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  metricBox: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metricLabel: {
    fontSize: 10,
    color: COLORS.muted,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.navy,
    marginTop: 4,
  },
  probabilitiesBlock: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  probabilitiesTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 2,
  },
  probRow: {
    gap: 5,
  },
  probHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  probLabel: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '500',
  },
  probPercent: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '600',
  },
  probLabelActive: {
    color: COLORS.navy,
    fontWeight: '800',
  },
  probBarTrack: {
    height: 7,
    backgroundColor: '#E8EFF6',
    borderRadius: 4,
    overflow: 'hidden',
  },
  probBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  healthyNote: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.muted,
    marginTop: 12,
  },
  dateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 14,
  },
  dateLabel: {
    fontSize: 10,
    color: COLORS.muted,
  },
  dateValue: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 4,
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.lightBlue,
    borderRadius: 12,
    padding: 13,
    marginBottom: 18,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
    color: COLORS.text,
  },
  primaryButton: {
    minHeight: 51,
    borderRadius: 13,
    backgroundColor: COLORS.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 15,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryButton: {
    minHeight: 48,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 10,
  },
  secondaryButtonText: {
    color: COLORS.blue,
    fontSize: 13,
    fontWeight: '600',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.muted,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
});
