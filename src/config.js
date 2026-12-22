// src/config.js
import { Platform } from 'react-native';

// Only EXPO_PUBLIC_* values reach the app bundle, so never put secrets here.
// Physical devices need EXPO_PUBLIC_API_BASE_URL set to the computer's LAN URL.
const defaultApiBaseUrl = Platform.OS === 'android'
  ? 'http://10.0.2.2:3001/api'
  : 'http://localhost:3001/api';
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || defaultApiBaseUrl;
