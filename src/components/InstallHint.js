import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Banner from './Banner';
import { isIphoneSafari } from '../utils/installedApp';

const CLOSED_KEY = 'caltrack-install-hint-closed';

/** iPhones never offer to install a web app, so this says how. Gone for good once closed. */
export default function InstallHint({ style }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!isIphoneSafari()) return;
    AsyncStorage.getItem(CLOSED_KEY).then((closed) => setShown(!closed)).catch(() => {});
  }, []);

  if (!shown) return null;
  return (
    <Banner
      icon="phone-portrait-outline"
      message="เปิด CalTrack แบบแอปได้: แตะปุ่มแชร์ของ Safari (ถ้าไม่เห็น แตะ ••• ก่อน) แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” จากนั้นเข้าสู่ระบบในแอปอีกครั้ง"
      onDismiss={() => {
        setShown(false);
        AsyncStorage.setItem(CLOSED_KEY, 'yes').catch(() => {});
      }}
      style={style}
    />
  );
}
