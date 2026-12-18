import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

// Controlled presentation only. The parent supplies authorized server options.
// Never include integration credentials or a direct carrier request in this UI.
export function CompanyCommunicationsFields({ options, value, onChange, disabled = false, loading = false }) {
  const [open, setOpen] = useState(null);
  const unavailable = disabled || loading || !options;
  const numbers = options?.numbers ?? [];
  const agents = options?.agents ?? [];
  const choices = open === 'phoneNumberId'
    ? numbers.map(n => ({ id: n.id, label: n.label ? n.label + ' — ' + n.e164 : n.e164 }))
    : agents.map(a => ({ id: a.id, label: a.displayName }));
  const number = numbers.find(n => n.id === value.phoneNumberId);
  const agent = agents.find(a => a.id === value.profileId);
  const missing = (!!value.phoneNumberId && !number) || (!!value.profileId && !agent);
  const choose = id => {
    if (!unavailable && open && (id === null || choices.some(c => c.id === id))) {
      onChange({ ...value, [open]: id });
    }
    setOpen(null);
  };
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Communications setup (optional)</Text>
      <Text style={styles.hint}>Separate from your contact number. Choices are pending review; routing is not activated.</Text>
      {!options && <Text accessibilityLiveRegion="polite" style={styles.hint}>{loading ? 'Loading authorized choices…' : 'Available after company approval.'}</Text>}
      <Text style={styles.label}>Assigned phone number</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Assigned phone number" disabled={unavailable} onPress={() => setOpen('phoneNumberId')} style={[styles.control, unavailable && styles.disabled]}>
        <Text>{number ? number.e164 : value.phoneNumberId ? 'Previously selected — unavailable' : 'Not assigned'}</Text>
      </Pressable>
      <Text style={styles.label}>AI agent</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="AI agent" disabled={unavailable} onPress={() => setOpen('profileId')} style={[styles.control, unavailable && styles.disabled]}>
        <Text>{agent?.displayName ?? (value.profileId ? 'Previously selected — unavailable' : 'Not assigned')}</Text>
      </Pressable>
      {missing && <Text accessibilityLiveRegion="polite" style={styles.hint}>A previous choice is unavailable. Select another or leave it unassigned.</Text>}
      <Modal visible={!!open && !unavailable} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.title}>{open === 'phoneNumberId' ? 'Assigned phone number' : 'AI agent'}</Text>
            <ScrollView style={styles.list}>
              {[{ id: null, label: 'Not assigned' }, ...choices].map(c => (
                <Pressable key={c.id ?? 'none'} accessibilityRole="button" accessibilityState={{ selected: value[open] === c.id }} onPress={() => choose(c.id)} style={styles.control}>
                  <Text>{c.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" style={styles.control} onPress={() => setOpen(null)}><Text>Cancel</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 14, gap: 8 },
  title: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  hint: { fontSize: 12, color: '#475569' },
  label: { fontSize: 12, fontWeight: '600', color: '#334155' },
  control: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 12, backgroundColor: '#fff' },
  disabled: { opacity: 0.55 },
  overlay: { flex: 1, backgroundColor: '#0006', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { backgroundColor: '#fff', borderRadius: 12, padding: 16, width: '100%', maxWidth: 440, gap: 10 },
  list: { maxHeight: 360 },
});
