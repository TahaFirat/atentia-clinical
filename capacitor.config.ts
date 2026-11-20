import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ch.atentia.clinical',
  appName: 'ATENTIA',
  webDir: 'dist',
  backgroundColor: '#F4F7FB',
  ios: {
    contentInset: 'never',
    preferredContentMode: 'mobile',
    backgroundColor: '#F4F7FB',
    limitsNavigationsToAppBoundDomains: true,
  },
  android: {
    backgroundColor: '#F4F7FB',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: '#F4F7FB',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#F4F7FB',
      overlaysWebView: false,
    },
    SystemBars: {
      insetsHandling: 'css',
      style: 'LIGHT',
      hidden: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_atentia_seal',
      iconColor: '#2563EB',
    },
  },
};

export default config;
