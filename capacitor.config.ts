import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.examcompass.africa',
  appName: 'ExamCompass Africa',
  webDir: 'www',
  bundledWebRuntime: false,
  backgroundColor: '#ffffff',
  android: {
    allowMixedContent: false
  }
};

export default config;
