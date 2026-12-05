
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,

  ScrollView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';

import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://192.168.0.161:5000';

export default function App() {
  const [phone, setPhone] = useState('+910000000001');
  const [otp, setOtp] = useState('');
  const [devCode, setDevCode] = useState('');
  const [token, setToken] = useState('');
  const [balance, setBalance] = useState(0);
  const [call, setCall] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);

  const actionLock = useRef(false);
  const heartbeatLock = useRef(false);
  const lastSync = useRef(null);

  async function api(path, method = 'GET', body, auth = token) {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
      },
      ...(body !== undefined
        ? { body: JSON.stringify(body) }
        : {}),
    });

    const raw = await response.text();
    let data = {};

    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = { message: raw };
      }
    }

    if (!response.ok) {
      throw new Error(data.message || `HTTP ${response.status}`);
    }

    return data;
  }

  async function perform(action) {
    if (actionLock.current) return;

    actionLock.current = true;
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await action();
    } catch (e) {
      setError(e.message || 'Something went wrong');
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  function updateCall(data) {
    setCall(previous => {
      if (
        previous?.id === data.id &&
        previous.status === 'ended' &&
        data.status === 'connected'
      ) {
        return previous;
      }

      return data;
    });

    setBalance(data.balance);
    setElapsed(data.elapsedSeconds);
    lastSync.current = {
      seconds: data.elapsedSeconds,
      time: Date.now(),
    };
  }

  async function requestOtp() {
    await perform(async () => {
      const data = await api(
        '/auth/otp/request',
        'POST',
        { phone },
        ''
      );

      setDevCode(data.devCode || '');
      setMessage('Mock OTP generated successfully.');
    });
  }

  async function verifyOtp() {
    await perform(async () => {
      const data = await api(
        '/auth/otp/verify',
        'POST',
        { phone, code: otp },
        ''
      );

      const wallet = await api(
        '/wallet',
        'GET',
        undefined,
        data.token
      );

      setToken(data.token);
      setBalance(wallet.balance);
      setDevCode('');
      setOtp('');
      setMessage('Login successful.');
    });
  }

  async function topUp() {
    await perform(async () => {
      const data = await api(
        '/wallet/topups',
        'POST',
        { amount: 5 }
      );

      setBalance(data.balance);
      setMessage('Mock top-up successful: ₹5 added.');
    });
  }

  async function startCall() {
    await perform(async () => {
      const data = await api(
        '/calls',
        'POST',
        { listenerId: 'asha' }
      );

      updateCall(data);
    });
  }

  async function endCall() {
    await perform(async () => {
      const data = await api(
        `/calls/${call.id}/end`,
        'POST'
      );

      updateCall(data);
    });
  }

  useEffect(() => {
    if (!call || call.status !== 'connected') return;

    const callId = call.id;
    let cancelled = false;

    const heartbeat = setInterval(async () => {
      if (heartbeatLock.current || actionLock.current) return;

      heartbeatLock.current = true;

      try {
        const data = await api(
          `/calls/${callId}/heartbeat`,
          'POST'
        );

        if (!cancelled && !actionLock.current) {
          updateCall(data);
          setError('');
        }
      } catch (e) {
        if (!cancelled) {
          setError('Connection error. Retrying heartbeat.');
        }
      } finally {
        heartbeatLock.current = false;
      }
    }, 15000);

    const timer = setInterval(() => {
      if (lastSync.current) {
        setElapsed(
          lastSync.current.seconds +
          Math.floor(
            (Date.now() - lastSync.current.time) / 1000
          )
        );
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(heartbeat);
      clearInterval(timer);
    };
  }, [call?.id, call?.status, token]);

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;

    return (
      String(minutes).padStart(2, '0') +
      ':' +
      String(remaining).padStart(2, '0')
    );
  }

  function Button({ title, onPress, disabled, danger }) {
    return (
      <TouchableOpacity
        style={[
          styles.button,
          danger && styles.dangerButton,
          disabled && styles.disabledButton,
        ]}
        onPress={onPress}
        disabled={disabled}
      >
        <Text style={styles.buttonText}>{title}</Text>
      </TouchableOpacity>
    );
  }

  const connected = call?.status === 'connected';

  return (
    <SafeAreaProvider><SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.brand}>PULSE.</Text>
        <Text style={styles.subtitle}>
          Connect. Talk. Feel heard.
        </Text>

        {!token ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Welcome to Pulse</Text>
            <Text style={styles.label}>Phone number</Text>

            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              editable={!busy}
            />

            <Button
              title="Request OTP"
              onPress={requestOtp}
              disabled={busy}
            />

            {!!devCode && (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>
                  Development OTP: {devCode}
                </Text>
              </View>
            )}

            <Text style={styles.label}>Enter OTP</Text>

            <TextInput
              style={styles.input}
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="6-digit OTP"
              placeholderTextColor="#64748b"
            />

            <Button
              title="Verify and Login"
              onPress={verifyOtp}
              disabled={busy || otp.length !== 6}
            />
          </View>
        ) : connected ? (
          <View style={styles.card}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>A</Text>
            </View>

            <Text style={styles.centerHeading}>Asha</Text>
            <Text style={styles.connected}>● Connected</Text>

            <Text style={styles.timer}>
              {formatTime(elapsed)}
            </Text>

            <Text style={styles.centerLabel}>
              Remaining wallet balance
            </Text>

            <Text style={styles.balance}>₹{balance}</Text>

            <Text style={styles.centerLabel}>
              Charged by server: ₹{call.chargedAmount}
            </Text>

            <Text style={styles.centerLabel}>
              Rate: ₹1 per started minute
            </Text>

            <Button
              title="End Call"
              onPress={endCall}
              disabled={busy}
              danger
            />
          </View>
        ) : call?.status === 'ended' ? (
          <View style={styles.card}>
            <Text style={styles.centerHeading}>
              Call Completed
            </Text>

            <Text style={styles.centerLabel}>
              {call.endReason === 'zero_balance'
                ? 'Call ended automatically: zero balance.'
                : 'You ended the call.'}
            </Text>

            <Text style={styles.timer}>
              {formatTime(call.elapsedSeconds)}
            </Text>

            <Text style={styles.centerLabel}>Total charged</Text>
            <Text style={styles.balance}>
              ₹{call.chargedAmount}
            </Text>

            <Text style={styles.centerLabel}>
              Remaining balance: ₹{balance}
            </Text>

            <Button
              title="Back to Wallet"
              onPress={() => {
                setCall(null);
                setElapsed(0);
                setError('');
              }}
            />
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.label}>YOUR WALLET</Text>
              <Text style={styles.balance}>₹{balance}</Text>

              <Button
                title="Mock Top-up + ₹5"
                onPress={topUp}
                disabled={busy}
              />

              <Text style={styles.centerLabel}>
                No real payment is processed.
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.heading}>
                Available Listener
              </Text>

              <View style={styles.avatar}>
                <Text style={styles.avatarText}>A</Text>
              </View>

              <Text style={styles.centerHeading}>Asha</Text>
              <Text style={styles.connected}>● Available</Text>
              <Text style={styles.centerLabel}>
                ₹1 per started minute
              </Text>

              <Button
                title="Start Audio Call"
                onPress={startCall}
                disabled={busy || balance < 1}
              />

              {balance < 1 && (
                <Text style={styles.centerLabel}>
                  Top up your wallet to start a call.
                </Text>
              )}
            </View>
          </>
        )}

        {busy && (
          <ActivityIndicator
            size="large"
            color="#38bdf8"
          />
        )}

        {!!message && (
          <Text style={styles.success}>{message}</Text>
        )}

        {!!error && (
          <Text style={styles.error}>{error}</Text>
        )}

        <Text style={styles.footer}>
          Pulse • Engineering Assessment
        </Text>

        <Text style={styles.footer}>
          Mock audio and server-controlled billing
        </Text>
      </ScrollView>
    </SafeAreaView></SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#0f172a',

  },
  container: {
    padding: 22,
    paddingBottom: 40,
    flexGrow: 1,
  },
  brand: {
    color: '#38bdf8',
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: 20,
  },
  subtitle: {
    color: '#94a3b8',
    fontSize: 15,
    marginBottom: 28,
  },
  card: {
    backgroundColor: '#1e293b',
    padding: 22,
    borderRadius: 20,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#334155',
  },
  heading: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 18,
  },
  label: {
    color: '#cbd5e1',
    fontSize: 14,
    marginBottom: 8,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#0f172a',
    color: '#ffffff',
    borderColor: '#475569',
    borderWidth: 1,
    borderRadius: 12,
    padding: 15,
    fontSize: 17,
    marginBottom: 12,
  },
  button: {
    backgroundColor: '#0284c7',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  dangerButton: {
    backgroundColor: '#dc2626',
  },
  disabledButton: {
    opacity: 0.45,
  },
  notice: {
    backgroundColor: '#164e63',
    padding: 12,
    borderRadius: 10,
    marginVertical: 10,
  },
  noticeText: {
    color: '#a5f3fc',
    fontWeight: 'bold',
  },
  balance: {
    color: '#4ade80',
    fontSize: 42,
    fontWeight: 'bold',
    textAlign: 'center',
    marginVertical: 12,
  },
  avatar: {
    width: 85,
    height: 85,
    borderRadius: 43,
    backgroundColor: '#075985',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 36,
    fontWeight: 'bold',
  },
  centerHeading: {
    color: '#ffffff',
    fontSize: 25,
    fontWeight: 'bold',
    textAlign: 'center',
    marginVertical: 10,
  },
  centerLabel: {
    color: '#94a3b8',
    textAlign: 'center',
    marginVertical: 7,
    fontSize: 14,
  },
  connected: {
    color: '#4ade80',
    textAlign: 'center',
    marginVertical: 8,
  },
  timer: {
    color: '#ffffff',
    fontSize: 48,
    fontWeight: 'bold',
    textAlign: 'center',
    marginVertical: 20,
  },
  success: {
    color: '#4ade80',
    textAlign: 'center',
    marginVertical: 10,
  },
  error: {
    color: '#fca5a5',
    textAlign: 'center',
    marginVertical: 10,
  },
  footer: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
  },
});
