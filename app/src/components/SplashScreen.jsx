import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, Text, Animated, Easing, Image, ImageBackground } from 'react-native';
import { useThemeColors } from '../theme';

export const SplashScreen = ({ onFinish }) => {
  const { colors, isDarkMode } = useThemeColors();
  const styles = getStyles(colors, isDarkMode);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    let finished = false;
    const safeFinish = () => {
      if (!finished) {
        finished = true;
        onFinish && onFinish();
      }
    };

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 800,
        easing: Easing.out(Easing.back(1.5)),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setTimeout(() => {
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }).start(safeFinish);
      }, 700);
    });

    const fallback = setTimeout(() => {
      safeFinish();
    }, 2000);

    return () => {
      finished = true;
      clearTimeout(fallback);
    };
  }, []);

  return (
    <ImageBackground
      source={require('../../assets/luxury_apartment_login_bg.png')}
      style={styles.container}
      resizeMode="cover"
    >
      <View style={styles.overlay}>
        <Animated.View style={[styles.content, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
          <View style={styles.logoCircle}>
            <Image
              source={require('../../assets/luxury_apartment_login_bg.png')}
              style={styles.logoImage}
              resizeMode="cover"
            />
          </View>
          <Text style={styles.brandTitle} allowFontScaling={false}>WhatsLandlord</Text>
          <Text style={styles.brandSubtitle} allowFontScaling={false}>Management Platform</Text>
        </Animated.View>
      </View>
    </ImageBackground>
  );
};

const getStyles = (colors, isDarkMode) => StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  overlay: {
    flex: 1,
    backgroundColor: isDarkMode ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
  },
  logoCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: '#38bdf8',
    overflow: 'hidden',
    marginBottom: 20,
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 16,
    elevation: 10,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: 0.5,
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#38bdf8',
    marginTop: 6,
    fontWeight: '700',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
});
