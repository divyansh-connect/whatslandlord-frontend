// Keep Expo's Android identity in sync with the staging-only Gradle flavor.
module.exports = ({config}) => {
  if (process.env.EAS_BUILD_PROFILE !== 'communications-staging' &&
      process.env.EXPO_PUBLIC_NUMBER_PILOT !== 'true') return config;
  return {...config, android:{...config.android, package:'com.essencedivine.whatslandlord.staging'}};
};
