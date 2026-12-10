// The tip choices: one button for each value in TIPS, and the one that is chosen looks pressed in.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TIPS } from '../logic/money';

export default function TipPicker({ value, onChange }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Tip">
      {TIPS.map((tip) => {
        const chosen = tip === value;
        return (
          <Pressable
            key={tip}
            onPress={() => onChange(tip)}
            accessibilityRole="radio"
            accessibilityState={{ checked: tip === value }}
            style={[styles.chip, chosen && styles.chosen]}
          >
            <Text style={[styles.chipText, chosen && styles.chosenText]}>
              {tip === 0 ? 'No tip' : `${tip}%`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minWidth: 64, minHeight: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
    borderRadius: 22, borderWidth: 1.5, borderColor: '#cfd6d2', backgroundColor: '#ffffff',
  },
  chosen: { borderColor: '#123d32', backgroundColor: '#123d32' },
  chipText: { fontSize: 15, fontWeight: '600', color: '#26302b' },
  chosenText: { color: '#ffffff' },
});
