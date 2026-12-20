import { store } from './store.js?v=5';
import { updateHomeGreeting } from './greeting.js?v=5';
import { initUI } from './ui.js?v=5';
import { renderAll } from './render.js?v=5';
import { startAlarmClock } from './alarm-clock.js?v=5';

// Initial render from persistent store
renderAll(store.getState());

// Re-render when store updates
store.subscribe(renderAll);

updateHomeGreeting();
initUI();
startAlarmClock();

