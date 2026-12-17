import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getScanHistory,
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

export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const loadHistory = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      }

      setErrorMessage('');

      const records = await getScanHistory();
      setScans(records);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to load your scan history.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [loadHistory])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadHistory(false);
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString();
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Scan History</Text>
          <Text style={styles.headerSubtitle}>
            Your previous eye assessments
          </Text>
        </View>

        <Pressable
          onPress={() => loadHistory()}
          style={styles.refreshButton}
        >
          <Ionicons name="refresh-outline" size={21} color={COLORS.blue} />
        </Pressable>
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryIcon}>
          <Ionicons name="images-outline" size={24} color={COLORS.blue} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryLabel}>Total saved scans</Text>
          <Text style={styles.summaryCount}>{scans.length}</Text>
        </View>
        <View style={styles.cloudIcon}>
          <Ionicons name="save-outline" size={20} color="#29966B" />
        </View>
      </View>

      <View style={styles.listHeading}>
        <Text style={styles.listTitle}>Recent Scans</Text>
        <Text style={styles.listSubtitle}>Latest first</Text>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.blue} />
          <Text style={styles.statusText}>Loading your scans...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={38}
            color={COLORS.red}
          />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => loadHistory()}
          >
            <Text style={styles.retryText}>Try Again</Text>
          </Pressable>
        </View>
      ) : scans.length === 0 ? (
        <View style={styles.centerContainer}>
          <View style={styles.emptyIcon}>
            <Ionicons name="time-outline" size={39} color={COLORS.blue} />
          </View>
          <Text style={styles.emptyTitle}>No scans yet</Text>
          <Text style={styles.emptyDescription}>
            Your saved eye scans will appear here after you complete a scan.
          </Text>
          <Pressable
            style={styles.startButton}
            onPress={() => router.push('/scan' as never)}
          >
            <Ionicons name="scan-outline" size={19} color="#FFFFFF" />
            <Text style={styles.startButtonText}>Start Your First Scan</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.blue}
            />
          }
        >
          {scans.map((scan) => {
            const isHealthy = !scan.has_disease;
            return (
              <Pressable
                key={scan.id}
                style={styles.scanCard}
                onPress={() =>
                  router.push({
                    pathname: '/scan/result',
                    params: { scanId: scan.id },
                  })
                }
              >
                <View style={styles.thumbnailContainer}>
                  {scan.image_url ? (
                    <Image
                      source={{ uri: scan.image_url }}
                      style={styles.thumbnail}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.thumbnailPlaceholder}>
                      <Ionicons
                        name="image-outline"
                        size={27}
                        color={COLORS.muted}
                      />
                    </View>
                  )}
                </View>

                <View style={styles.scanDetails}>
                  <Text style={styles.scanTitle}>
                    {scan.predicted_disease}
                  </Text>
                  <Text style={styles.scanDate}>
                    {formatDate(scan.created_at)}
                  </Text>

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
                      name={isHealthy ? 'checkmark-circle' : 'alert-circle'}
                      size={13}
                      color={isHealthy ? COLORS.green : COLORS.red}
                    />
                    <Text
                      style={[
                        styles.statusBadgeText,
                        { color: isHealthy ? COLORS.green : COLORS.red },
                      ]}
                    >
                      {(scan.confidence_score * 100).toFixed(1)}% confidence
                    </Text>
                  </View>
                </View>

                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={COLORS.muted}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      )}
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
    paddingBottom: 17,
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
  refreshButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    marginHorizontal: 20,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryIcon: {
    width: 47,
    height: 47,
    borderRadius: 13,
    backgroundColor: COLORS.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryLabel: {
    fontSize: 11,
    color: COLORS.muted,
  },
  summaryCount: {
    fontSize: 23,
    fontWeight: '700',
    color: COLORS.navy,
    marginTop: 3,
  },
  cloudIcon: {
    width: 37,
    height: 37,
    borderRadius: 12,
    backgroundColor: '#E8F6EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listHeading: {
    marginHorizontal: 20,
    marginTop: 25,
    marginBottom: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navy,
  },
  listSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  scanCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 11,
  },
  thumbnailContainer: {
    width: 75,
    height: 75,
    borderRadius: 11,
    backgroundColor: COLORS.lightBlue,
    overflow: 'hidden',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  thumbnailPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanDetails: {
    flex: 1,
  },
  scanTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  scanDate: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 5,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
    marginTop: 8,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    paddingBottom: 50,
  },
  statusText: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 12,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 10,
  },
  retryButton: {
    marginTop: 15,
    paddingHorizontal: 23,
    paddingVertical: 11,
    backgroundColor: COLORS.blue,
    borderRadius: 10,
  },
  retryText: {
    color: COLORS.white,
    fontWeight: '600',
    fontSize: 12,
  },
  emptyIcon: {
    width: 78,
    height: 78,
    borderRadius: 24,
    backgroundColor: COLORS.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 17,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.navy,
  },
  emptyDescription: {
    fontSize: 12,
    lineHeight: 19,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  startButton: {
    minHeight: 47,
    borderRadius: 12,
    backgroundColor: COLORS.blue,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startButtonText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
});
