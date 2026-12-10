// Done for you: a labelled box with a message under it. The message is red when it is an error, and screen
// readers on Android read it out when it changes. before and after are optional parts on either side of the
// box, such as the - and + buttons.
import { StyleSheet, Text, TextInput, View } from 'react-native';

export default function Field({ label, value, onChangeText, keyboardType, placeholder, error, hint, before, after }) {
  const message = error || hint;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {before}
        <TextInput
          style={[styles.input, error ? styles.inputError : null]}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor="#8b918e"
          accessibilityLabel={label}
          accessibilityHint={message}
          maxLength={14}
        />
        {after}
      </View>
      <Text style={[styles.message, error ? styles.error : null]} accessibilityLiveRegion="polite">
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: '600', color: '#26302b' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: {
    flex: 1, minHeight: 50, paddingHorizontal: 14, fontSize: 20, color: '#16201b', backgroundColor: '#ffffff',
    borderWidth: 1.5, borderColor: '#cfd6d2', borderRadius: 12,
  },
  inputError: { borderColor: '#b3261e' },
  message: { minHeight: 18, fontSize: 13, color: '#5b6560' },
  error: { color: '#b3261e', fontWeight: '600' },
});
