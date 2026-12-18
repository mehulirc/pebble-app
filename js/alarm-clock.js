/**
 * Watches the clock and actually fires alarms — the one piece that was
 * missing before: store.addAlarm() only ever added entries to a list, with
 * nothing anywhere checking "is it time yet?". This module is that check.
 */
import { store } from './store.js?v=4';
import { goScreen } from './navigation.js?v=4';

const CHECK_INTERVAL_MS = 15000;

let currentRingingAlarmId = null;
let beepTimer = null;
let audioCtx = null;

function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function timeStringToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map((n) => parseInt(n, 10));
  if (isNaN(h)) return null;
  return h * 60 + (isNaN(m) ? 0 : m);
}

function checkAlarms() {
  if (currentRingingAlarmId) return; // one at a time — don't interrupt an active ring

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const today = todayKey(now);

  const match = store.getAlarms().find((alarm) => {
    if (!alarm.enabled) return false;
    if (alarm.lastFiredOn === today) return false;
    return timeStringToMinutes(alarm.time) === nowMinutes;
  });

  if (match) fireAlarm(match, today);
}

function fireAlarm(alarm, today) {
  currentRingingAlarmId = alarm.id;
  store.markAlarmFired(alarm.id, today);

  const rTime = document.getElementById('ringing-time');
  const rLabel = document.getElementById('ringing-task-title');
  if (rTime) rTime.textContent = alarm.time;
  if (rLabel) rLabel.textContent = alarm.label;

  goScreen('ringing');
  startBeeping();
  notifyIfPermitted(alarm);
}

/** Short repeating beep via Web Audio — no external audio asset needed. */
function playBeep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.4);
  } catch (e) {
    // Audio can fail (no user gesture yet, unsupported browser, …) — the
    // Ringing screen and notification are the real signal; sound is a bonus.
  }
}

function startBeeping() {
  stopBeeping();
  playBeep();
  beepTimer = setInterval(playBeep, 1500);
}

function stopBeeping() {
  clearInterval(beepTimer);
  beepTimer = null;
}

function notifyIfPermitted(alarm) {
  if (typeof Notification === 'undefined') return;
  try {
    if (Notification.permission === 'granted') {
      new Notification(alarm.label, { body: `Pebble — ${alarm.time}`, tag: `pebble-${alarm.id}` });
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } catch (e) {
    // Notifications are a bonus signal, never required for the app to work.
  }
}

/** Called when the user taps an alarm card to preview the Ringing screen
 *  (not an actual firing) — Snooze/Dismiss should still act on that alarm. */
export function setPreviewRingingAlarm(alarmId) {
  currentRingingAlarmId = alarmId;
}

export function snoozeCurrentAlarm(minutes = 15) {
  if (currentRingingAlarmId) store.snoozeAlarm(currentRingingAlarmId, minutes);
  stopRinging();
}

export function dismissCurrentAlarm() {
  if (currentRingingAlarmId) store.markAlarmFired(currentRingingAlarmId, todayKey());
  stopRinging();
}

function stopRinging() {
  currentRingingAlarmId = null;
  stopBeeping();
  goScreen('home', 1);
}

export function startAlarmClock() {
  checkAlarms();
  setInterval(checkAlarms, CHECK_INTERVAL_MS);
}
