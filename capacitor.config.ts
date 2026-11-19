import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ch.atentia.clinical',
  appName: 'ATENTIA',
  webDir: 'dist',
  backgroundColor: '#F7F7F5',
  ios: {
    contentInset: 'never',
    preferredContentMode: 'mobile',
    backgroundColor: '#F7F7F5',
    limitsNavigationsToAppBoundDomains: true,
  },
  android: {
    backgroundColor: '#F7F7F5',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: '#F7F7F5',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#F7F7F5',
      overlaysWebView: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_atentia_seal',
      iconColor: '#111111',
    },
  },
};

export default config;
