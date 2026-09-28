import React from 'react';
import { StyleSheet, Text, View, SafeAreaView, StatusBar } from 'react-native';

/**
 * Root Application Component.
 *
 * NOTE: UI screens are deliberately not implemented yet as per project specifications.
 * This serves as the initial mount point and architecture shell for the offline-first
 * Eye Disease Prediction mobile application.
 */
export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <View style={styles.content}>
        <Text style={styles.title}>Eye Disease Prediction</Text>
        <Text style={styles.subtitle}>Offline-First On-Device AI Architecture</Text>
        <Text style={styles.description}>
          Backend: None (100% on-device){'\n'}
          Pipeline: Two-Stage On-Device ML Ready
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#f8fafc',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#38bdf8',
    marginBottom: 16,
    textAlign: 'center',
  },
  description: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 18,
  },
});
