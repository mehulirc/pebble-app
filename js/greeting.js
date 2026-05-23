/** Time-aware home greeting */
export function getGreeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still awake?<br>Let's plan tomorrow.";
  if (h < 12) return "What's your day<br>looking like today?";
  if (h < 17) return "How does tomorrow<br>look for you?";
  if (h < 21) return "What's on your<br>plate tomorrow?";
  return 'Planning ahead<br>for tomorrow?';
}

export function updateHomeGreeting() {
  const greetingEl = document.getElementById('home-greeting');
  if (greetingEl) greetingEl.innerHTML = getGreeting();

  const timeEl = document.getElementById('home-time');
  if (timeEl) {
    const now = new Date();
    timeEl.textContent = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
}
