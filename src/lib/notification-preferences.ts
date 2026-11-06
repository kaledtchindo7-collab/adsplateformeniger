export function getNotificationPreferences() {
  if (typeof window === "undefined") return { sound: true, vibration: true };
  try { const saved = JSON.parse(localStorage.getItem("ads-notification-preferences") ?? "{}"); return { sound: saved.sound !== false, vibration: saved.vibration !== false }; }
  catch { return { sound: true, vibration: true }; }
}
export function playNotificationSound(type: string) {
  if (typeof window === "undefined") return;
  const context = new AudioContext();
  const sale = /sale|vente|purchase/.test(type), gain = /gain|commission|deposit|depot|transfer/.test(type);
  const notes = sale ? [660, 880, 1100] : gain ? [880, 1320] : [520, 660];
  notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator(), volume = context.createGain();
    oscillator.frequency.value = frequency; oscillator.type = "sine";
    const start = context.currentTime + index * 0.13;
    volume.gain.setValueAtTime(0.13, start); volume.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
    oscillator.connect(volume); volume.connect(context.destination); oscillator.start(start); oscillator.stop(start + 0.26);
  });
  window.setTimeout(() => { void context.close(); }, 1000);
}