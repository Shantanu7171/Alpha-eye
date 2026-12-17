import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getUserProfile } from '../../src/services/profileService';

const { width } = Dimensions.get('window');

const COLORS = {
  navy: '#123B63',
  blue: '#2674AD',
  blueDark: '#1C5C91',
  background: '#F5F8FC',
  white: '#FFFFFF',
  text: '#20364D',
  muted: '#718198',
  red: '#D94B59',
};

const eyeCareCards = [
  {
    title: 'Your Eyes Deserve Attention',
    subtitle: 'Give your eyes the care and attention they need every day.',
    icon: 'heart',
    color: '#FCE7EA',
    iconColor: '#D93445',
  },
  {
    title: 'Enjoy the Sunshine',
    subtitle: 'Protect your eyes from harsh sunlight. Wear sunglasses outdoors.',
    icon: 'sunny',
    color: '#FFF2D2',
    iconColor: '#E4A51B',
  },
  {
    title: 'Follow the 20-20-20 Rule',
    subtitle: 'Every 20 minutes, look 20 feet away for 20 seconds.',
    icon: 'eye',
    color: '#E1EEFC',
    iconColor: '#3478B8',
  },
  {
    title: 'Stay Hydrated',
    subtitle: 'Drink enough water to support your overall eye health.',
    icon: 'water',
    color: '#DDF2F6',
    iconColor: '#2994A8',
  },
  {
    title: 'Get Enough Sleep',
    subtitle: 'Give your eyes enough rest after a long day.',
    icon: 'moon',
    color: '#EAE5F8',
    iconColor: '#8066B8',
  },
];

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [userName, setUserName] = useState('there');
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [activeCard, setActiveCard] = useState(0);

  const [drawerAnimation] = useState(() => new Animated.Value(0));
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const CARD_WIDTH = width - 40;
  const CARD_GAP = 12;
  const CARD_STEP = CARD_WIDTH + CARD_GAP;

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      getUserProfile().then((profile) => {
        if (mounted && profile.full_name) {
          const firstName = profile.full_name.trim().split(' ')[0];
          if (firstName && firstName !== 'Patient') {
            setUserName(firstName);
          } else {
            setUserName('there');
          }
        }
      });
      return () => {
        mounted = false;
      };
    }, [])
  );

  // Automatically move the eye-care carousel.
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveCard((current) => {
        const next = (current + 1) % eyeCareCards.length;

        scrollRef.current?.scrollTo({
          x: next * CARD_STEP,
          animated: true,
        });

        return next;
      });
    }, 3500);

    return () => clearInterval(timer);
  }, [CARD_STEP]);

  // Drawer opening animation.
  useEffect(() => {
    if (drawerVisible) {
      drawerAnimation.setValue(0);

      Animated.spring(drawerAnimation, {
        toValue: 1,
        useNativeDriver: true,
        tension: 65,
        friction: 11,
      }).start();
    }
  }, [drawerVisible, drawerAnimation]);

  const openDrawer = () => {
    setDrawerVisible(true);
  };

  const closeDrawer = () => {
    Animated.timing(drawerAnimation, {
      toValue: 0,
      duration: 250,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setDrawerVisible(false);
      }
    });
  };

  const navigateFromDrawer = (route?: '/scan' | '/history' | '/profile') => {
    if (drawerVisible) {
      closeDrawer();
    }
    if (route) {
      router.push(route as never);
    }
  };

  const openScan = () => {
    if (drawerVisible) {
      closeDrawer();
    }
    router.push('/scan' as never);
  };

  const drawerTranslate = drawerAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [-320, 0],
  });

  const backdropOpacity = drawerAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.45],
  });

  const handleCardScroll = (event: { nativeEvent: { contentOffset: { x: number } } }) => {
    const offset = event.nativeEvent.contentOffset.x;
    const index = Math.round(offset / CARD_STEP);

    setActiveCard(Math.max(0, Math.min(index, eyeCareCards.length - 1)));
  };

  const renderDrawerItem = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    route?: '/scan' | '/history' | '/profile'
  ) => (
    <Pressable
      style={styles.drawerItem}
      onPress={() => navigateFromDrawer(route)}
    >
      <Ionicons name={icon} size={20} color={COLORS.blue} />
      <Text style={styles.drawerItemText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color="#91A5B9" />
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 12) + 4,
          paddingBottom: 95 + insets.bottom,
        }}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <Pressable onPress={openDrawer} style={styles.headerIcon}>
            <Ionicons name="menu-outline" size={26} color={COLORS.navy} />
          </Pressable>

          <View style={styles.brandContainer}>
            <View style={styles.brandIcon}>
              <Ionicons name="eye" size={21} color={COLORS.white} />
            </View>
            <Text style={styles.brandName}>EyeCare</Text>
          </View>

          <Pressable
            style={styles.headerIcon}
            onPress={() => router.push('/history' as never)}
          >
            <Ionicons
              name="time-outline"
              size={22}
              color={COLORS.navy}
            />
          </Pressable>
        </View>

        {/* USER GREETING */}
        <View style={styles.greetingSection}>
          <Text style={styles.greetingSmall}>WELCOME BACK</Text>

          <Text style={styles.greetingTitle}>Hello, {userName}!</Text>

          <Text style={styles.greetingSubtitle}>
            Let&apos;s keep your eyes healthy and happy.
          </Text>
        </View>

        {/* DAILY EYE CARE */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Daily Eye Care</Text>
            <Text style={styles.sectionSubtitle}>
              Small habits make a big difference
            </Text>
          </View>

          <View style={styles.sectionIcon}>
            <Ionicons name="sparkles" size={18} color={COLORS.blue} />
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={CARD_STEP}
          snapToAlignment="start"
          decelerationRate="fast"
          onMomentumScrollEnd={handleCardScroll}
          contentContainerStyle={styles.carouselContent}
        >
          {eyeCareCards.map((card, index) => {
            const isActive = activeCard === index;

            return (
              <View
                key={card.title}
                style={[
                  styles.careCard,
                  {
                    width: CARD_WIDTH,
                    backgroundColor: card.color,
                    transform: [{ scale: isActive ? 1 : 0.98 }],
                  },
                ]}
              >
                <View style={styles.careCardTop}>
                  <View style={styles.careIconCircle}>
                    <Ionicons
                      name={card.icon as keyof typeof Ionicons.glyphMap}
                      size={22}
                      color={card.iconColor}
                    />
                  </View>

                  <Text style={styles.cardNumber}>0{index + 1}</Text>
                </View>

                <View style={styles.careCardContent}>
                  <Text style={styles.careCardTitle}>{card.title}</Text>

                  <Text style={styles.careCardDescription}>
                    {card.subtitle}
                  </Text>
                </View>

                <View style={styles.cardBottom}>
                  <Text style={styles.cardReadMore}>DAILY EYE CARE TIP</Text>
                  <Ionicons
                    name="arrow-forward-circle"
                    size={21}
                    color={COLORS.navy}
                  />
                </View>
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.pagination}>
          {eyeCareCards.map((_, index) => (
            <View
              key={index}
              style={[
                styles.paginationDot,
                activeCard === index && styles.paginationActive,
              ]}
            />
          ))}
        </View>

        {/* SCAN FEATURE */}
        <View style={styles.sectionHeaderScan}>
          <View>
            <Text style={styles.sectionTitle}>Eye Health Check</Text>
            <Text style={styles.sectionSubtitle}>
              Start your eye screening
            </Text>
          </View>
        </View>

        <LinearGradient
          colors={['#1C568B', '#3988C5']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.scanCard}
        >
          <View style={styles.scanTextContainer}>
            <Text style={styles.scanEyebrow}>YOUR EYE HEALTH MATTERS</Text>

            <Text style={styles.scanTitle}>
              Check your eyes with a quick scan
            </Text>

            <Text style={styles.scanDescription}>
              Upload or capture an eye image to screen for Healthy, Cataract,
              Conjunctivitis, Uveitis, or Eyelid Tumor.
            </Text>

            <Pressable style={styles.scanButton} onPress={openScan}>
              <Text style={styles.scanButtonText}>Scan Now</Text>
              <Ionicons
                name="arrow-forward"
                size={16}
                color={COLORS.navy}
              />
            </Pressable>
          </View>

          <View style={styles.scanIllustration}>
            <Ionicons name="scan-outline" size={59} color="#FFFFFF" />
            <View style={styles.scanSmallCircle}>
              <Ionicons name="eye-outline" size={21} color={COLORS.navy} />
            </View>
          </View>
        </LinearGradient>

        {/* MODEL CLASSIFICATION COVERAGE */}
        <View style={styles.sectionHeaderHospital}>
          <View>
            <Text style={styles.sectionTitle}>Model Classification</Text>
            <Text style={styles.sectionSubtitle}>
              Classes supported by the TFLite model
            </Text>
          </View>

          <Pressable onPress={() => router.push('/history' as never)}>
            <Text style={styles.seeAll}>History</Text>
          </Pressable>
        </View>

        <Pressable style={styles.hospitalCard} onPress={openScan}>
          <View style={styles.hospitalIcon}>
            <Ionicons name="medical-outline" size={27} color="#347A62" />
          </View>

          <View style={styles.hospitalText}>
            <Text style={styles.hospitalTitle}>5 Supported Classifications</Text>
            <Text style={styles.hospitalDescription}>
              Healthy, Cataract, Conjunctivitis, Uveitis, and Eyelid Tumor.
            </Text>
            <Text style={styles.hospitalLink}>Start screening →</Text>
          </View>

          <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
        </Pressable>

        <Text style={styles.footerText}>
          Take care of your eyes. They help you see the world.
        </Text>
      </ScrollView>

      {/* BOTTOM NAVIGATION */}
      <View
        style={[
          styles.bottomNavigation,
          { paddingBottom: Math.max(insets.bottom, 9) },
        ]}
      >
        <Pressable
          style={styles.navItem}
          onPress={() => router.replace('/(tabs)' as never)}
        >
          <Ionicons name="home" size={21} color={COLORS.blue} />
          <Text style={styles.navActiveText}>Home</Text>
        </Pressable>

        <Pressable style={styles.navItem} onPress={openScan}>
          <Ionicons name="scan-outline" size={21} color={COLORS.muted} />
          <Text style={styles.navText}>Scan</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/history' as never)}
        >
          <Ionicons name="time-outline" size={21} color={COLORS.muted} />
          <Text style={styles.navText}>History</Text>
        </Pressable>

        <Pressable
          style={styles.navItem}
          onPress={() => router.push('/profile' as never)}
        >
          <Ionicons name="person-outline" size={21} color={COLORS.muted} />
          <Text style={styles.navText}>Profile</Text>
        </Pressable>
      </View>

      {/* SIDE DRAWER */}
      <Modal
        visible={drawerVisible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeDrawer}
      >
        <View style={styles.modalContainer}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeDrawer}>
            <Animated.View
              style={[
                styles.drawerBackdrop,
                { opacity: backdropOpacity },
              ]}
            />
          </Pressable>

          <Animated.View
            style={[
              styles.drawer,
              {
                paddingTop: Math.max(insets.top, 20) + 12,
                paddingBottom: Math.max(insets.bottom, 15),
                transform: [{ translateX: drawerTranslate }],
              },
            ]}
          >
            <View style={styles.drawerHeader}>
              <View style={styles.drawerBrandIcon}>
                <Ionicons name="eye" size={26} color="#FFFFFF" />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.drawerBrand}>EyeCare</Text>
                <Text style={styles.drawerTagline}>
                  Your vision, our priority
                </Text>
              </View>

              <Pressable onPress={closeDrawer}>
                <Ionicons
                  name="close-circle-outline"
                  size={26}
                  color={COLORS.muted}
                />
              </Pressable>
            </View>

            <View style={styles.drawerDivider} />

            <Text style={styles.drawerSectionLabel}>MENU</Text>

            {renderDrawerItem('home-outline', 'Home')}
            {renderDrawerItem('scan-outline', 'Eye Scan', '/scan')}
            {renderDrawerItem('time-outline', 'Scan History', '/history')}
            {renderDrawerItem('person-outline', 'My Profile', '/profile')}

            <View style={styles.drawerSpacer} />

            <View style={styles.drawerDivider} />

            <Text style={styles.drawerVersion}>
              EyeCare App · Version 1.0
            </Text>
          </Animated.View>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 17,
  },
  headerIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D2E1EF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.blue,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandName: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.navy,
    letterSpacing: -0.5,
  },
  greetingSection: {
    paddingHorizontal: 22,
    marginBottom: 19,
  },
  greetingSmall: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: COLORS.blue,
    marginBottom: 4,
  },
  greetingTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.navy,
    letterSpacing: -0.7,
  },
  greetingSubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
  },
  sectionHeader: {
    paddingHorizontal: 22,
    marginBottom: 8,
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.navy,
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  sectionIcon: {
    width: 33,
    height: 33,
    borderRadius: 11,
    backgroundColor: '#DFECF9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  carouselContent: {
    paddingHorizontal: 20,
    paddingVertical: 3,
    gap: 12,
    alignItems: 'center',
  },
  careCard: {
    height: 126,
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 10,
    justifyContent: 'space-between',
  },
  careCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  careIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardNumber: {
    fontSize: 10,
    fontWeight: '800',
    color: '#6E8297',
  },
  careCardContent: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 3,
  },
  careCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
  },
  careCardDescription: {
    fontSize: 10,
    color: '#53677C',
    lineHeight: 14,
    marginTop: 3,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardReadMore: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: COLORS.navy,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 7,
    marginBottom: 11,
  },
  paginationDot: {
    width: 6,
    height: 6,
    borderRadius: 4,
    backgroundColor: '#B7C9DA',
  },
  paginationActive: {
    width: 18,
    backgroundColor: COLORS.blue,
  },
  sectionHeaderScan: {
    paddingHorizontal: 22,
    marginBottom: 8,
    marginTop: 1,
  },
  scanCard: {
    marginHorizontal: 20,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    minHeight: 143,
  },
  scanTextContainer: {
    flex: 1,
    paddingRight: 8,
  },
  scanEyebrow: {
    fontSize: 8,
    color: '#E0F0FF',
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 5,
  },
  scanTitle: {
    fontSize: 16,
    lineHeight: 21,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  scanDescription: {
    fontSize: 10,
    lineHeight: 14,
    color: '#E7F2FC',
    marginTop: 5,
  },
  scanButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    marginTop: 9,
  },
  scanButtonText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.navy,
  },
  scanIllustration: {
    width: 66,
    height: 83,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanSmallCircle: {
    position: 'absolute',
    bottom: 5,
    right: 4,
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionHeaderHospital: {
    paddingHorizontal: 22,
    marginBottom: 8,
    marginTop: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  seeAll: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.blue,
  },
  hospitalCard: {
    marginHorizontal: 20,
    backgroundColor: '#E7F3ED',
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  hospitalIcon: {
    width: 47,
    height: 47,
    borderRadius: 14,
    backgroundColor: '#D1E9DC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hospitalText: {
    flex: 1,
  },
  hospitalTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#285C49',
  },
  hospitalDescription: {
    fontSize: 10,
    lineHeight: 14,
    color: '#668575',
    marginTop: 3,
  },
  hospitalLink: {
    fontSize: 10,
    fontWeight: '800',
    color: '#347A62',
    marginTop: 5,
  },
  footerText: {
    textAlign: 'center',
    marginHorizontal: 30,
    marginTop: 16,
    color: '#8B9BAC',
    fontSize: 10,
    lineHeight: 15,
  },
  bottomNavigation: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#D6E3EF',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 9,
    elevation: 12,
    shadowColor: '#1A3650',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    flex: 1,
  },
  navText: {
    fontSize: 9,
    color: COLORS.muted,
    fontWeight: '600',
  },
  navActiveText: {
    fontSize: 9,
    color: COLORS.blue,
    fontWeight: '800',
  },
  modalContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  drawerBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#071C30',
  },
  drawer: {
    width: Math.min(width * 0.82, 320),
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 19,
    elevation: 20,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 15,
    shadowOffset: { width: 5, height: 0 },
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  drawerBrandIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: COLORS.blue,
    justifyContent: 'center',
    alignItems: 'center',
  },
  drawerBrand: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.navy,
  },
  drawerTagline: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 3,
  },
  drawerDivider: {
    height: 1,
    backgroundColor: '#E5ECF3',
    marginVertical: 12,
  },
  drawerSectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#8A9BAD',
    letterSpacing: 1.3,
    marginBottom: 8,
    marginLeft: 3,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    gap: 13,
    borderRadius: 11,
  },
  drawerItemText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  drawerSpacer: {
    flex: 1,
    minHeight: 15,
  },
  drawerVersion: {
    fontSize: 10,
    color: '#9AA9B8',
    textAlign: 'center',
    marginTop: 13,
  },
});
