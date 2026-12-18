/**
 * Shared intake pipeline: turns raw text — typed or spoken — into parsed
 * events on the Confirm screen. Used by both the typed-input submit path
 * (ui.js) and the real speech-recognition path (voice.js), so there is a
 * single place that defines "what happens when the user tells Pebble a plan".
 */
import { store } from './store.js?v=4';
import { parseText } from './parser.js?v=4';
import { goScreen } from './navigation.js?v=4';

export function processTranscript(rawText) {
  if (!rawText || !rawText.trim()) return;
  const text = rawText.trim();

  const now = new Date();
  const dateStr = `Today, ${now.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}`;

  store.addHistorySession({
    date: dateStr,
    countText: 'Plan noted',
    transcript: text,
    alarms: [],
  });

  const parsed = parseText(text, new Date());
  store.setPendingEvents(parsed);

  goScreen('confirm', 3);
}
