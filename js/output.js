// Куда идёт звук. Браузеры телефонов обычно не сообщают название наушников,
// поэтому показываем только то, что система действительно отдаёт.
export const output = { name: '' };
const clean = s => s.replace(/^(default|communications|по умолчанию)\s*[-–—:]\s*/i, '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '');
let notify = () => {}, chosenId = '';
const set = name => { output.name = name; notify(); };
async function refresh() {
  try {
    const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput' && d.label);
    const d = list.find(x => x.deviceId === chosenId) || list.find(x => x.deviceId === 'default');
    set(d ? clean(d.label) : '');
  } catch {}
}
export function watchOutput(audio, onChange) {
  notify = onChange;
  if (audio.webkitShowPlaybackTargetPicker)
    audio.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', () => set(audio.webkitCurrentPlaybackTargetIsWireless ? 'AirPlay' : ''));
  else { navigator.mediaDevices?.addEventListener?.('devicechange', refresh); refresh(); }
}
export async function pickOutput(audio) {
  if (audio.webkitShowPlaybackTargetPicker) { audio.webkitShowPlaybackTargetPicker(); return 'system'; }
  if (navigator.mediaDevices?.selectAudioOutput && audio.setSinkId) {
    try {
      const d = await navigator.mediaDevices.selectAudioOutput();
      await audio.setSinkId(d.deviceId); chosenId = d.deviceId; set(clean(d.label)); return 'ok';
    } catch { return 'cancel'; }
  }
  await refresh();
  return output.name ? 'ok' : 'none';
}
