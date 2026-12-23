import React, { useRef, useState } from 'react';
import { View, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../components/AppText';
import { TextInput } from '../components/AppTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import PrimaryButton from '../components/PrimaryButton';
import Banner from '../components/Banner';
import { useApp } from '../context/AppContext';
import AuthPreviewCard from '../components/AuthPreviewCard';
import PressableScale from '../components/PressableScale';
import SegmentedControl from '../components/SegmentedControl';
import { requestPasswordReset, resetPassword } from '../services/atlasService';
import { colors } from '../theme/colors';
import { darkModeAvailable, useDarkMode } from '../utils/colorScheme';
import useDeviceLayout from '../utils/useDeviceLayout';
import TrialScanScreen from './TrialScanScreen';
import styles from '../style/screens/AuthScreenStyles';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IS_WEB = Platform.OS === 'web';

const MODE_OPTIONS = [
  { value: 'login', label: 'เข้าสู่ระบบ' },
  { value: 'signup', label: 'สมัครสมาชิก' },
];

const HEADINGS = {
  login: ['ยินดีที่ได้เจอกัน', 'เข้าสู่ระบบเพื่อบันทึกมื้ออาหารต่อจากที่ค้างไว้'],
  signup: ['เริ่มต้นกับ CalTrack', 'ใช้อีเมลและรหัสผ่าน ก็เริ่มบันทึกมื้อแรกได้เลย'],
  forgot: ['ลืมรหัสผ่าน?', 'กรอกอีเมลที่ใช้สมัคร เราจะส่งรหัสยืนยันไปให้'],
  code: ['เช็กอีเมลของคุณ', 'กรอกรหัสจากอีเมล แล้วตั้งรหัสผ่านใหม่'],
};

// On web, /register opens the sign-up form straight away.
const initialMode = () =>
  Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.pathname === '/register'
    ? 'signup'
    : 'login';

function friendlyAuthError(error) {
  const msg = typeof error === 'string' ? error : error?.message || '';
  if (msg.toLowerCase().includes('invalid credentials')) {
    return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  }
  if (msg.toLowerCase().includes('email already exists')) {
    return 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบแทน';
  }
  if (msg.toLowerCase().includes('invalid or expired code')) {
    return 'รหัสยืนยันไม่ถูกต้องหรือหมดอายุแล้ว กรุณาตรวจสอบหรือขอรหัสใหม่';
  }
  if (msg.toLowerCase().includes('password reset email is not configured')) {
    return 'ระบบยังไม่ได้ตั้งค่าการส่งอีเมล กรุณาติดต่อผู้ดูแลระบบ';
  }
  if (msg.toLowerCase().includes('could not send the reset code')) {
    return 'ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง';
  }
  if (msg.toLowerCase().includes('database is unavailable')) {
    return 'ฐานข้อมูลยังไม่พร้อม กรุณาลองใหม่ภายหลัง';
  }
  if (
    msg.toLowerCase().includes('failed to fetch') ||
    msg.toLowerCase().includes('network error') ||
    msg.toLowerCase().includes('network request failed')
  ) {
    return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่อ';
  }
  return msg || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง';
}

export default function AuthScreen() {
  const { login, register, sessionNotice, startDemo } = useApp();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Forgot password: 'email' asks for the address, 'code' takes the emailed code + new password.
  const [resetStep, setResetStep] = useState('email');
  const [resetCode, setResetCode] = useState('');
  const [trialOpen, setTrialOpen] = useState(false);

  const [dark, toggleDark] = useDarkMode();
  const { isDesktop } = useDeviceLayout();
  const wide = IS_WEB && isDesktop;
  const scrollRef = useRef(null);
  const previewY = useRef(0);

  const isSignup = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isLogin = mode === 'login';
  const trimmedEmail = email.trim();
  // Field-level messages only appear once the person starts typing.
  const emailError = trimmedEmail.length > 0 && !EMAIL_PATTERN.test(trimmedEmail)
    ? 'รูปแบบอีเมลยังไม่ถูกต้อง เช่น name@example.com'
    : '';
  const passwordError = password.length > 0 && password.length < 6
    ? 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'
    : '';
  const cleanCode = resetCode.replace(/\D/g, '');
  const emailValid = EMAIL_PATTERN.test(trimmedEmail);
  let canSubmit = emailValid && password.length >= 6 && !submitting;
  if (isForgot) {
    canSubmit = resetStep === 'email'
      ? emailValid && !submitting
      : emailValid && cleanCode.length === 6 && password.length >= 6 && !submitting;
  }

  const switchMode = (next) => {
    setError('');
    setNotice('');
    setPassword('');
    setShowPassword(false);
    setResetCode('');
    setResetStep('email');
    setMode(next);
  };

  const sendResetCode = async () => {
    await requestPasswordReset(trimmedEmail);
    setResetCode('');
    setResetStep('code');
    setNotice(`ถ้า ${trimmedEmail} มีบัญชีอยู่ เราได้ส่งรหัส 6 หลักไปทางอีเมลแล้ว (ใช้ได้ 15 นาที)`);
  };

  const resendResetCode = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await sendResetCode();
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async () => {
    if (!canSubmit) return;
    setError('');
    setSubmitting(true);
    const cleanEmail = trimmedEmail;

    try {
      if (isForgot && resetStep === 'email') {
        await sendResetCode();
      } else if (isForgot) {
        await resetPassword(cleanEmail, cleanCode, password);
        // The new password works right away, so sign straight in.
        await login(cleanEmail, password);
      } else if (isSignup) {
        await register(cleanEmail, password, displayName.trim());
      } else {
        // Admin accounts get their adminToken from /auth/login (stored by AppContext).
        await login(cleanEmail, password);
      }
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setSubmitting(false);
    }
  };

  if (trialOpen) {
    return (
      <TrialScanScreen
        onClose={() => setTrialOpen(false)}
        onSignup={() => {
          setTrialOpen(false);
          switchMode('signup');
        }}
      />
    );
  }

  const [title, subtitle] = HEADINGS[isForgot && resetStep === 'code' ? 'code' : mode];

  const form = (
    // The app puts the form straight on the page; web frames it in a card.
    <View style={IS_WEB && [styles.formCard, wide && styles.formCardWide]}>
      {isForgot ? (
        <Pressable
          onPress={() => switchMode('login')}
          accessibilityRole="button"
          accessibilityLabel="กลับไปเข้าสู่ระบบ"
          style={styles.backLink}
        >
          <Ionicons name="arrow-back" size={18} color={colors.primary} />
          <Text style={styles.backText}>กลับไปเข้าสู่ระบบ</Text>
        </Pressable>
      ) : (
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={(next) => next !== mode && switchMode(next)} label="เข้าสู่ระบบหรือสมัครสมาชิก" muted />
      )}
      {isForgot && resetStep === 'code' && (
        <View style={styles.mailTile}>
          <Ionicons name="mail-outline" size={22} color={colors.primary} />
        </View>
      )}
      {!IS_WEB && isLogin && <Text style={styles.eyebrow}>CalTrack</Text>}
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>

      {isSignup && (
        <>
          <Text style={styles.fieldLabel}>ชื่อที่แสดง</Text>
          <View>
            <Ionicons name="person-outline" size={20} color={colors.inkMuted} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, styles.inputWithIcon]}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="เช่น สุรัตน์"
              placeholderTextColor={colors.inkFaint}
              autoCapitalize="words"
              autoComplete="name"
              maxLength={40}
              accessibilityLabel="ชื่อที่แสดง"
            />
          </View>
        </>
      )}

      <Text style={styles.fieldLabel}>อีเมล</Text>
      <View>
        <Ionicons name="mail-outline" size={20} color={colors.inkMuted} style={styles.inputIcon} />
        <TextInput
          style={[styles.input, styles.inputWithIcon, !!emailError && styles.inputError]}
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            if (error) setError('');
          }}
          placeholder="name@example.com"
          placeholderTextColor={colors.inkFaint}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          accessibilityLabel="อีเมล"
          onSubmitEditing={submit}
          editable={!(isForgot && resetStep === 'code')}
        />
      </View>
      {!!emailError && <Text style={styles.fieldError}>{emailError}</Text>}

      {isForgot && resetStep === 'code' && (
        <>
          <Text style={styles.fieldLabel}>รหัสยืนยัน 6 หลัก</Text>
          <View>
            <Ionicons name="key-outline" size={20} color={colors.inkMuted} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, styles.inputWithIcon]}
              value={resetCode}
              onChangeText={(text) => {
                setResetCode(text.replace(/\D/g, '').slice(0, 6));
                if (error) setError('');
              }}
              placeholder="123456"
              placeholderTextColor={colors.inkFaint}
              keyboardType="number-pad"
              maxLength={6}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              accessibilityLabel="รหัสยืนยัน 6 หลัก"
            />
          </View>
        </>
      )}

      {!(isForgot && resetStep === 'email') && (
        <>
          <Text style={styles.fieldLabel}>{isForgot ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'}</Text>
          <View>
          <Ionicons name="lock-closed-outline" size={20} color={colors.inkMuted} style={styles.inputIcon} />
          <TextInput
            style={[styles.input, styles.inputWithIcon, styles.inputWithButton, !!passwordError && styles.inputError]}
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (error) setError('');
            }}
            placeholder={isLogin ? 'กรอกรหัสผ่าน' : 'อย่างน้อย 6 ตัวอักษร'}
            placeholderTextColor={colors.inkFaint}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            accessibilityLabel={isForgot ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <Pressable
            onPress={() => setShowPassword((shown) => !shown)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
            style={styles.showPassword}
          >
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.inkMuted} />
          </Pressable>
          </View>
          {!!passwordError && <Text style={styles.fieldError}>{passwordError}</Text>}
        </>
      )}

      {isLogin && (
        <View style={[styles.rowBetween, styles.rowEnd]}>
          <Pressable
            onPress={() => switchMode('forgot')}
            accessibilityRole="button"
            accessibilityLabel="ลืมรหัสผ่าน"
            hitSlop={8} style={styles.inlineLink}
          >
            <Text style={styles.linkText}>ลืมรหัสผ่าน?</Text>
          </Pressable>
        </View>
      )}

      {isForgot && resetStep === 'code' && (
        <View style={[styles.rowBetween, styles.rowEnd]}>
          <Pressable
            onPress={resendResetCode}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityLabel="ส่งรหัสยืนยันอีกครั้ง"
            hitSlop={8} style={styles.inlineLink}
          >
            <Text style={styles.linkText}>ส่งรหัสอีกครั้ง</Text>
          </Pressable>
        </View>
      )}

      {isLogin && !!sessionNotice && !notice && !error && (
        <View style={styles.errorBox}>
          <Banner tone="warning" message={sessionNotice} />
        </View>
      )}

      {!!notice && !error && (
        <View style={styles.errorBox}>
          <Banner tone="success" message={notice} />
        </View>
      )}

      {!!error && (
        <View style={styles.errorBox}>
          <Banner tone="error" message={error} />
        </View>
      )}

      <View style={styles.buttonGroup}>
        <PrimaryButton
          title={
            isSignup
              ? 'สร้างบัญชี'
              : isForgot
                ? resetStep === 'email' ? 'ส่งรหัสยืนยัน' : 'ตั้งรหัสผ่านใหม่'
                : 'เข้าสู่ระบบ'
          }
          onPress={submit}
          disabled={!canSubmit}
          loading={submitting}
          trailingIcon={isForgot && resetStep === 'email' ? 'mail-outline' : 'arrow-forward'}
        />
      </View>

      {IS_WEB && isLogin && (
        <View style={styles.helperRow}>
          <Ionicons name="lock-closed-outline" size={14} color={colors.inkMuted} />
          <Text style={styles.helperText}>อีเมลของคุณใช้สำหรับจัดการบัญชี</Text>
        </View>
      )}
    </View>
  );

  const preview = (
    <AuthPreviewCard
      large={wide}
      title={IS_WEB ? `รู้ว่าแต่ละมื้อ${wide ? '\n' : ''}ให้พลังงานเท่าไหร่` : 'ลองสแกนมื้อแรก'}
      body={
        IS_WEB
          ? 'ดูแคลอรี่และสารอาหารจากข้อมูลจำลอง หรือทดลองสแกนมื้ออาหารก่อนสมัคร'
          : 'ดูตัวอย่างแคลอรี่และสารอาหารได้เลย'
      }
      onTryScan={() => setTrialOpen(true)}
      onOpenDemo={startDemo}
      onLayout={(event) => { previewY.current = event.nativeEvent.layout.y; }}
    />
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.page, wide && styles.pageWide]}>
            <View style={styles.header}>
              <View style={styles.brandBadge}>
                <Ionicons name="scan-outline" size={24} color={colors.white} />
              </View>
              {IS_WEB && <Text style={styles.brandName}>CalTrack</Text>}
              <View style={styles.fill} />
              {darkModeAvailable && (
                <PressableScale
                  onPress={toggleDark}
                  accessibilityRole="button"
                  accessibilityLabel={dark ? 'ใช้โหมดสว่าง' : 'ใช้โหมดมืด'}
                  style={styles.headerPill}
                >
                  <Ionicons name={dark ? 'sunny-outline' : 'moon-outline'} size={16} color={colors.primary} />
                  {wide && <Text style={styles.headerPillText}>{dark ? 'โหมดสว่าง' : 'โหมดมืด'}</Text>}
                </PressableScale>
              )}
              {!wide && (
                <PressableScale
                  onPress={() => scrollRef.current?.scrollTo({ y: previewY.current, animated: true })}
                  accessibilityRole="button"
                  accessibilityHint="เลื่อนลงไปดูตัวอย่างและทดลองสแกน"
                  style={styles.headerPill}
                >
                  <Ionicons name="arrow-down" size={16} color={colors.primary} />
                  <Text style={styles.headerPillText}>ลองใช้ก่อน</Text>
                </PressableScale>
              )}
            </View>

            {wide ? (
              // Form first in the tree, so Tab and screen readers reach it before the preview.
              <View style={styles.columns}>
                <View style={styles.formColumn}>{form}</View>
                <View style={styles.previewColumn}>{preview}</View>
              </View>
            ) : (
              <>
                {form}
                {preview}
              </>
            )}

            {IS_WEB && (
              <View style={styles.footer}>
                <Text style={styles.footerText}>© CalTrack</Text>
                <Text style={styles.footerText}>บันทึกมื้ออาหารในแบบของคุณ</Text>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
