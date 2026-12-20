/**
 * Shared intake pipeline: turns raw text — typed or spoken — into parsed
 * events on the Confirm screen. Used by both the typed-input submit path
 * (ui.js) and the real speech-recognition path (voice.js), so there is a
 * single place that defines "what happens when the user tells Pebble a plan".
 */
import { store } from './store.js?v=5';
import { parseText } from './parser.js?v=5';
import { goScreen } from './navigation.js?v=5';

export function processTranscript(rawText) {
  if (!rawText || !rawText.trim()) return;
  const text = rawText.trim();
  const skipRoutineReminders = store.getSettings().skipRoutineReminders !== false;

  const parsed = parseText(text, new Date(), { skipRoutineReminders });
  store.setPendingEvents(parsed);

  const now = new Date();
  const dateStr = `Today, ${now.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}`;

  store.addHistorySession({
    date: dateStr,
    countText: parsed.length > 0 ? `${parsed.length} event${parsed.length === 1 ? '' : 's'} found` : 'Plan noted',
    transcript: text,
    alarms: parsed.map((event) => ({
      time: event.reminderTime || event.time || '--:--',
      label: event.name,
      badge: 'from you',
    })),
  });

  goScreen('confirm', 3);
}

/**
 * Parse one short phrase and add it to the existing pending events, for the
 * "add something I missed" box on the Confirm screen — appends rather than
 * replacing, and never navigates since the user is already there.
 */
export function appendMissedItem(rawText) {
  if (!rawText || !rawText.trim()) return;
  const skipRoutineReminders = store.getSettings().skipRoutineReminders !== false;
  const parsed = parseText(rawText.trim(), new Date(), { skipRoutineReminders });
  if (parsed.length === 0) return;
  store.setPendingEvents([...store.getPendingEvents(), ...parsed]);
}
