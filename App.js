// Fair Share: split a restaurant bill between friends, with a tip, worked out as you type.
import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Field from './src/components/Field';
import ResultCard from './src/components/ResultCard';
import TipPicker from './src/components/TipPicker';
import { RUPEE, formatRupees, readAmount, readPeople, splitBill, stepPeople } from './src/logic/money';

// Until a function in src/logic/money.js is written, the screen shows its TODO line instead of a red error
// screen. You can leave this as it is.
function orTodo(fn, ...args) {
  try {
    return fn(...args);
  } catch (err) {
    if (/^TODO \d/.test(err.message)) return { todo: err.message };
    throw err;
  }
}

export default function App() {
  const [billText, setBillText] = useState('');
  const [tip, setTip] = useState(10);
  const [peopleText, setPeopleText] = useState('2');
  const [roundUp, setRoundUp] = useState(false);

  const { width } = useWindowDimensions();
  const big = width < 360 ? 34 : 44;

  const amount = orTodo(readAmount, billText);
  const count = orTodo(readPeople, peopleText);
  const formatTodo = orTodo(formatRupees, 0).todo;
  const problem = amount.todo || count.todo || formatTodo || amount.error || count.error || '';
  const split = problem
    ? null
    : splitBill({ billPaise: amount.paise, tipPercent: tip, people: count.people, roundUp });

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.page}>
              <Text style={styles.title} accessibilityRole="header">Fair Share</Text>
              <Text style={styles.subtitle}>Split a bill between friends, tip included.</Text>

              <Field
                label={`Bill amount (${RUPEE})`}
                value={billText}
                onChangeText={setBillText}
                keyboardType="decimal-pad"
                placeholder="0.00"
                error={billText.trim() ? amount.error : ''}
              />

              <View style={styles.block}>
                <Text style={styles.label}>Tip</Text>
                <TipPicker value={tip} onChange={setTip} />
              </View>

              <Field
                label="People paying"
                value={peopleText}
                onChangeText={setPeopleText}
                keyboardType="number-pad"
                placeholder="2"
                error={count.error}
                before={
                  <StepButton
                    label="-"
                    what="One person fewer"
                    onPress={() => setPeopleText(stepPeople(peopleText, -1))}
                  />
                }
                after={
                  <StepButton
                    label="+"
                    what="One person more"
                    onPress={() => setPeopleText(stepPeople(peopleText, 1))}
                  />
                }
              />

              <View style={styles.switchRow}>
                <Text style={styles.switchText}>Round each share up to whole rupees</Text>
                <Switch
                  value={roundUp}
                  onValueChange={setRoundUp}
                  accessibilityLabel="Round each share up to whole rupees"
                />
              </View>

              <ResultCard split={split} people={count.people} tipPercent={tip} problem={problem} big={big} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
        <StatusBar style="dark" />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// A round - or + button beside the people box.
function StepButton({ label, what, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={what}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f4f6f2' },
  scroll: { flexGrow: 1, padding: 20 },
  page: { gap: 18, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { fontSize: 30, fontWeight: '800', color: '#123d32' },
  subtitle: { marginTop: -12, fontSize: 15, color: '#4c5752' },
  block: { gap: 8 },
  label: { fontSize: 15, fontWeight: '600', color: '#26302b' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchText: { flex: 1, fontSize: 15, color: '#26302b' },
  step: {
    width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#dfe8e3',
  },
  pressed: { opacity: 0.7 },
  stepText: { fontSize: 24, fontWeight: '700', color: '#123d32' },
});
