const GROUPS = ['car', 'world', 'music'];

function toBuffer(channels, sampleRate) {
  const buffer = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate });
  channels.forEach((data, channel) => buffer.copyToChannel(data, channel));
  return buffer;
}

/**
 * Has every sound rendered in the background, one worker per group. Needs no AudioContext, so it can start at load.
 * bank.car, bank.world and bank.music turn from null into { name: AudioBuffer[] } when the group is complete.
 */
export function createSoundBank(sampleRate) {
  const bank = Object.fromEntries(GROUPS.map((group) => [group, null]));

  for (const group of GROUPS) {
    const sounds = {};
    const worker = new Worker(new URL('./render/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.done) bank[group] = sounds;
      else sounds[data.name] = data.takes.map((channels) => toBuffer(channels, sampleRate));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      console.error(`The ${group} sounds could not be rendered.`, event.message ?? '');
    };
    worker.postMessage({ group, sampleRate });
  }
  return bank;
}
