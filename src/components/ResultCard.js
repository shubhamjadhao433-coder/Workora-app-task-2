// Done for you: the card that shows the split. It draws only what it is given: App works out the numbers.
import { StyleSheet, Text, View } from 'react-native';

import { formatRupees } from '../logic/money';

export default function ResultCard({ split, people, tipPercent, problem, big }) {
  if (problem) {
    return (
      <View style={[styles.card, styles.waiting]} accessibilityLiveRegion="polite">
        <Text style={styles.waitingText}>{problem}</Text>
      </View>
    );
  }
  const extra = split.extraPaise > 0
    ? `That is ${formatRupees(split.extraPaise)} more than the total: leave it as extra tip.`
    : null;
  const more = split.onePaisaMore > 0
    ? `${split.onePaisaMore} of the ${people} pay ${formatRupees(split.eachPaise + 1)}, so it adds up exactly.`
    : null;
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Text style={styles.caption}>{people === 1 ? 'You pay' : `Each of ${people} people pays`}</Text>
      <Text style={[styles.each, { fontSize: big }]} adjustsFontSizeToFit numberOfLines={1}>
        {formatRupees(split.eachPaise)}
      </Text>
      <View style={styles.lines}>
        <Text style={styles.line}>Bill {formatRupees(split.totalPaise - split.tipPaise)}</Text>
        <Text style={styles.line}>Tip {tipPercent}%: {formatRupees(split.tipPaise)}</Text>
        <Text style={[styles.line, styles.total]}>Total {formatRupees(split.totalPaise)}</Text>
      </View>
      {more && <Text style={styles.note}>{more}</Text>}
      {extra && <Text style={styles.note}>{extra}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4, padding: 20, borderRadius: 20, backgroundColor: '#123d32' },
  waiting: { backgroundColor: '#e7ece9' },
  waitingText: { fontSize: 15, color: '#3d4742', textAlign: 'center' },
  caption: { fontSize: 15, color: '#cfe5dc' },
  each: { fontWeight: '800', color: '#ffffff' },
  lines: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2, marginTop: 6 },
  line: { fontSize: 14, color: '#cfe5dc' },
  total: { color: '#ffffff', fontWeight: '700' },
  note: { marginTop: 6, fontSize: 13, color: '#f3d58a' },
});
