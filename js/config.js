export const SCREEN_MAP = {
  onboarding: 'screen-onboarding',
  home:       'screen-home',
  voice:      'screen-voice',
  confirm:    'screen-confirm',
  alarms:     'screen-alarms',
  ringing:    'screen-ringing',
  memory:     'screen-memory',
  history:    'screen-history',
  settings:   'screen-settings',
};

export const SCREEN_LABELS = {
  onboarding: 'Screen 1 · Onboarding',
  home:       'Screen 2 · Home',
  voice:      'Screen 3 · Speak',
  confirm:    'Screen 4 · Confirm',
  alarms:     'Screen 5 · Alarms',
  ringing:    'Screen 6 · Ringing',
  memory:     'Screen 7 · Memory',
  history:    'Screen 8 · History',
  settings:   'Screen 9 · Settings',
};

export const SAMPLE_WORDS = [
  'okay so tomorrow…',
  'okay so tomorrow I need to reach college by nine…',
  '…and I have a submission at twelve',
];

// Compatibility aliases
export const screenMap = SCREEN_MAP;
export const screenLabels = SCREEN_LABELS;
export const sampleTranscriptLines = SAMPLE_WORDS;

