import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Switch, Text, View, type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormField, FormTextInput } from '@/components/form-field';
import { PrimaryButton } from '@/components/primary-button';
import { colors, radii, shadows } from '@/constants/theme';
import { useAuth } from '@/features/app-state/app-state-context';
import { authCopy } from '@/features/auth/auth-screen-copy';
import { API_BASE_URL, client } from '@/services/apiService';

type Page = 'login' | 'register' | 'forgot' | 'reset';
type Fields = 'name' | 'studentId' | 'email' | 'identifier' | 'password' | 'repeat' | 'code';
const blank = { name: '', studentId: '', email: '', identifier: '', password: '', repeat: '', code: '' };

export default function LoginScreen() {
  const auth = useAuth();
  const [language, changeLanguage] = useState<'vi' | 'en'>('vi');
  const t = authCopy[language];
  const [current, setPage] = useState<Page>('login');
  const page = auth.pendingEmail ? 'verify' : current;
  const [values, set] = useState(blank);
  const editingStudentId = useRef(false);
  const [remember, setRemember] = useState(false);
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, inform] = useState('');
  const [error, fail] = useState('');
  const email = (auth.pendingEmail || values.email).trim().toLowerCase();
  const enteringCode = page === 'verify' || page === 'reset';
  const choosingPassword = page === 'register' || page === 'reset';

  function go(next: Page) {
    setPage(next);
    set({ ...blank, email, identifier: email || values.identifier });
    fail('');
    inform('');
    show(false);
  }

  async function run(action: 'submit' | 'resend' | 'back' = 'submit') {
    if (busy) return;
    setBusy(true);
    fail('');
    inform('');
    try {
      if (action === 'back') {
        go('login');
        if (auth.pendingEmail) await auth.logout();
        return;
      }
      if (action === 'resend') {
        await client.code(page === 'verify' ? 'resend-verification' : 'forgot-password', { email });
        set(v => ({ ...v, code: '' }));
        inform(t.resendSuccess);
        return;
      }
      const { password, repeat, identifier, name, studentId } = values;
      const code = values.code.trim();
      if (page === 'register') {
        if (!name.trim() || name.trim().length > 120) throw new Error(t.invalidName);
        if (!/^\d{6,12}$/.test(studentId.trim())) throw new Error(t.invalidStudent);
      }
      if (page === 'register' || page === 'forgot') {
        if (!/^[a-z0-9][a-z0-9._+-]{0,63}@hcmut\.edu\.vn$/.test(email)) throw new Error(t.invalidEmail);
      }
      if (enteringCode && !code) throw new Error(t.invalidCode);
      if (page === 'login' || choosingPassword) {
        if (page === 'login' && !identifier.trim()) throw new Error(t.invalidLogin);
        if (!password.trim() || password.length < 8 || password.length > 128) throw new Error(t.invalidPassword);
        if (choosingPassword && repeat !== password) throw new Error(t.wrongPassword);
      }
      if (page === 'login') {
        await auth.login(identifier, password, remember);
        set(blank);
      } else if (page === 'register') {
        await auth.register({ fullName: name.trim(), email, studentId: studentId.trim(), password });
        go('login');
      } else if (page === 'verify') {
        await auth.verify(code);
      } else if (page === 'forgot') {
        await client.code('forgot-password', { email });
        go('reset');
      } else {
        await client.code('reset-password', { email, code, password });
        go('login');
        inform(t.resetSuccess);
      }
    } catch (e) { fail(e instanceof Error ? e.message : t.unexpected); }
    finally { setBusy(false); }
  }

  function field(key: Fields, label: string, placeholder: string, extra: TextInputProps = {}) {
    return (
      <FormField label={label}>
        <FormTextInput
          value={values[key]} accessibilityLabel={label} placeholder={placeholder}
          autoCapitalize="none" autoCorrect={false} editable={!busy} {...extra}
          onFocus={() => { if (key === 'studentId') editingStudentId.current = true; }}
          onBlur={() => { if (key === 'studentId') editingStudentId.current = false; }}
          onChangeText={value => {
            // Phone autofill can write here while the user is in another field, such as email.
            if (key === 'studentId' && !editingStudentId.current) return;
            set(v => ({ ...v, [key]: value }));
          }}
        />
      </FormField>
    );
  }
  function link(label: string, onPress: () => void) {
    return (
      <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={styles.link}>
        <Text style={styles.linkText}>{label}</Text>
      </Pressable>
    );
  }
  const hint = { login: t.loginHint, register: t.registerHint, forgot: t.forgotHint,
    reset: t.resetHint + ' ' + email, verify: t.verifyHint + ' ' + email }[page];
  const action = { login: t.login, register: t.register, forgot: t.send, reset: t.savePassword, verify: t.confirm }[page];

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled" key={page}>
          <View style={styles.inner}>
            <View style={styles.row}>
              <Text style={styles.brand}>BK<Text style={{ color: colors.blue }}>onnect</Text></Text>
              {link(language === 'vi' ? 'English' : 'Tiếng Việt', () => changeLanguage(language === 'vi' ? 'en' : 'vi'))}
            </View>
            {page === 'login' && <Text style={styles.intro}>{t.intro}</Text>}
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.heading}>{t[page]}</Text>
              <Text style={styles.note}>{hint}</Text>
              {page === 'login' && field('identifier', t.identifier, t.idPlaceholder, { autoComplete: 'username' })}
              {page === 'register' && <>
                {field('name', t.fullName, t.namePlaceholder, { autoCapitalize: 'words', autoComplete: 'name' })}
                {field('studentId', t.studentId, '2200001', {
                  keyboardType: 'number-pad', maxLength: 12, autoComplete: 'off',
                })}
              </>}
              {(page === 'register' || page === 'forgot') &&
                field('email', t.email, 'ten@hcmut.edu.vn', { keyboardType: 'email-address', autoComplete: 'email' })}
              {enteringCode && <>
                {auth.mailFailed && !message && <Text accessibilityRole="alert" style={styles.error}>
                  {language === 'vi' ? 'Chưa gửi được mã. Hãy thử gửi lại.' : 'Delivery failed. Please resend the code.'}
                </Text>}
                {field('code', page === 'verify' ? t.code : t.resetCode, t.pasteCode, { keyboardType: 'number-pad' })}
                <Text style={styles.note}>{t.codeHint}{__DEV__ ? ' ' + t.localHint : ''}</Text>
              </>}
              {(page === 'login' || choosingPassword) && <>
                {field('password', page === 'reset' ? t.newPassword : t.password,
                  choosingPassword ? t.passwordRule : t.passwordPlaceholder, {
                    secureTextEntry: !visible, autoComplete: choosingPassword ? 'new-password' : 'current-password',
                    onSubmitEditing: page === 'login' ? () => void run() : undefined,
                  })}
                {choosingPassword && field('repeat', t.repeat, t.repeat, {
                  secureTextEntry: !visible, autoComplete: 'new-password', onSubmitEditing: () => void run(),
                })}
                <View style={styles.row}>
                  {link(visible ? t.hide : t.show, () => show(!visible))}
                  {page === 'login' && link(t.forgot, () => go('forgot'))}
                </View>
              </>}
              {page === 'login' && Platform.OS !== 'web' && <View style={styles.row}>
                <Text style={styles.note}>{t.remember}</Text>
                <Switch accessibilityLabel={t.remember} value={remember} onValueChange={setRemember} />
              </View>}
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              {!!message && <Text style={styles.ok}>{message}</Text>}
              <PrimaryButton label={busy ? t.working : action} onPress={() => void run()} disabled={busy} />
              {enteringCode && link(t.resend, () => void run('resend'))}
              {page === 'login'
                ? <View style={styles.signup}><Text style={styles.note}>{t.needAccount}</Text>{link(t.register, () => go('register'))}</View>
                : link(t.back, () => void run('back'))}
            </View>
            {__DEV__ && <Text style={styles.debug}>API · {API_BASE_URL || 'Chưa cấu hình EXPO_PUBLIC_API_URL'}</Text>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.indigoTint },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 18 },
  inner: { width: '100%', maxWidth: 450, gap: 15 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  brand: { fontSize: 30, fontWeight: '900', color: colors.indigo, letterSpacing: -1.2 },
  intro: { color: colors.indigoDark, fontSize: 25, fontWeight: '700', lineHeight: 32, marginBottom: 4 },
  card: { backgroundColor: colors.white, borderRadius: 22, borderWidth: 1, borderColor: colors.border,
    padding: 20, gap: 13, ...shadows.card },
  heading: { fontWeight: '800', fontSize: 21, color: colors.text },
  note: { fontSize: 14, lineHeight: 21, color: '#475569' },
  link: { minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontWeight: '700', fontSize: 14, color: colors.indigo },
  signup: { flexDirection: 'row', justifyContent: 'center', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  error: { borderRadius: radii.medium, backgroundColor: colors.dangerSoft, color: colors.danger, padding: 10 },
  ok: { color: '#047857', backgroundColor: colors.successSoft, padding: 10 },
  debug: { textAlign: 'center', color: colors.textMuted, fontSize: 11 },
});
