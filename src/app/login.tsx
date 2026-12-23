import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { KeyRound, Eye, EyeOff } from 'lucide-react-native';
import { Button, Field, Notice, Screen, T, s } from '@/components/ui';
import { colors as c } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import { apiFetch } from '@/services/apiService';
import * as tokens from '@/services/tokenStore';
import type { User } from '@/types/domain';

const titles = {
  login: 'Đăng nhập bằng email trường',
  register: 'Tạo tài khoản BKonnect',
  forgot: 'Quên mật khẩu',
  sent: 'Kiểm tra email trường',
};
type Step = keyof typeof titles;
type Account = { accessToken: string; refreshToken?: string; user: User & { fullName?: string } };
export default function Login() {
  const { login } = useAppState();
  const [step, set] = useState<Step>('login'),
    [email, mail] = useState(''),
    [password, pass] = useState(''),
    [repeat, repeatPass] = useState(''),
    [name, full] = useState(''),
    [studentId, student] = useState(''),
    [error, fail] = useState(''),
    [loading, load] = useState(false),
    [show, toggle] = useState(false);
  function go(next: Step) {
    set(next);
    fail('');
    pass('');
    repeatPass('');
    toggle(false);
  }
  const entry = step === 'login',
    register = step === 'register';
  const address = email.trim().toLowerCase();
  async function submit() {
    if (loading) return;
    if (!/^[^\s@]+@hcmut\.edu\.vn$/.test(address))
      return fail('Nhập email trường có đuôi @hcmut.edu.vn.');
    if (register && (!name.trim() || !studentId.trim()))
      return fail('Vui lòng nhập họ tên và mã số sinh viên.');
    if (register && (!/\d/.test(password) || !/[A-Za-z]/.test(password) || password.length < 8))
      return fail('Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.');
    if (register && repeat !== password) return fail('Hai mật khẩu không khớp.');
    if (entry && !password) return fail('Vui lòng nhập mật khẩu.');
    load(true);
    fail('');
    try {
      const r = await apiFetch<Account>(
        entry ? '/auth/login' : register ? '/auth/register' : '/auth/forgot-password',
        {
          requiresAuth: false,
          method: 'POST',
          body: JSON.stringify(
            entry
              ? { identifier: address, password }
              : register
                ? { email: address, studentId: studentId.trim(), fullName: name.trim(), password }
                : { email: address },
          ),
        },
      );
      if (!r.success) throw Error(r.message || 'Không thể tiếp tục.');
      if (!entry) {
        go('sent');
        return;
      }
      const data = r.data;
      if (!data?.accessToken || !data.user?.id)
        throw Error('Máy chủ chưa trả về đủ thông tin tài khoản.');
      await tokens.deleteItemAsync('refreshToken');
      if (data.refreshToken) await tokens.setItemAsync('refreshToken', data.refreshToken);
      await tokens.setItemAsync('accessToken', data.accessToken);
      const u = data.user,
        display = u.fullName || u.name || address;
      login({
        ...u,
        id: String(u.id),
        name: display,
        email: u.email || address,
        initials: display
          .split(' ')
          .slice(-2)
          .map((x) => x[0])
          .join(''),
      });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      load(false);
    }
  }
  return (
    <Screen guest scrollKey={step} back={!entry && !loading ? () => go('login') : undefined}>
      <View style={{ gap: 5, marginVertical: 6 }}>
        <T b size={22}>
          {titles[step]}
        </T>
        <T color={c.textMuted}>Cộng đồng tìm đồ thất lạc HCMUT</T>
      </View>
      {step === 'sent' ? (
        <>
          <Notice>Yêu cầu đã gửi. Kiểm tra hướng dẫn trong hộp thư của bạn.</Notice>
          <Button label="Về đăng nhập" onPress={() => go('login')} />
        </>
      ) : (
        <>
          <View style={s.card}>
            <View style={s.row}>
              <KeyRound color={c.indigo} size={20} />
              <T b size={16}>
                {entry ? 'Tài khoản BKonnect' : titles[step]}
              </T>
            </View>
            {register && (
              <>
                <Field label="Họ và tên *" value={name} onChangeText={full} />
                <Field
                  label="Mã số sinh viên *"
                  keyboardType="number-pad"
                  value={studentId}
                  onChangeText={student}
                />
              </>
            )}
            <Field
              label="Email trường *"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={mail}
              placeholder="sinhvien@hcmut.edu.vn"
            />
            {(entry || register) && (
              <View>
                <Field
                  label="Mật khẩu *"
                  value={password}
                  onChangeText={pass}
                  secureTextEntry={!show}
                  style={{ paddingRight: 48 }}
                  placeholder={entry ? 'Nhập mật khẩu BKonnect' : 'Ít nhất 8 ký tự, có chữ và số'}
                  onSubmitEditing={() => entry && submit()}
                />
                <Pressable
                  accessibilityLabel={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onPress={() => toggle(!show)}
                  style={{ position: 'absolute', right: 0, bottom: 0, padding: 13 }}
                >
                  {show ? (
                    <EyeOff color={c.textMuted} size={20} />
                  ) : (
                    <Eye color={c.textMuted} size={20} />
                  )}
                </Pressable>
              </View>
            )}
            {register && (
              <Field
                label="Nhập lại mật khẩu *"
                secureTextEntry
                value={repeat}
                onChangeText={repeatPass}
              />
            )}
            {entry && (
              <Pressable
                disabled={loading}
                onPress={() => go('forgot')}
                style={{ alignSelf: 'flex-end', paddingVertical: 8 }}
              >
                <T b color={c.indigo}>
                  Quên mật khẩu?
                </T>
              </Pressable>
            )}
            {!!error && <Notice error>{error}</Notice>}
            <Button
              label={
                loading
                  ? 'Đang gửi…'
                  : entry
                    ? 'Đăng nhập'
                    : register
                      ? 'Đăng ký'
                      : 'Gửi yêu cầu khôi phục'
              }
              disabled={loading}
              onPress={() => submit()}
            />
            {entry && (
              <Button
                label="Tạo tài khoản"
                kind="outline"
                disabled={loading}
                onPress={() => go('register')}
              />
            )}
          </View>
        </>
      )}
    </Screen>
  );
}
