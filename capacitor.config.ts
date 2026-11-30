// Capacitor configuration for packaging ChronoScape 3D to Google Play Store (.aab)
// Run: npm install @capacitor/core @capacitor/cli @capacitor/android && npx cap add android
const config = {
  appId: 'com.chronoscape.app',
  appName: 'ChronoScape 3D',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#090D16',
    },
  },
};

export default config;
