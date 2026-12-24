// Peredam bising RNNoise: jaringan saraf kecil yang berjalan di perangkat ini, bukan di server.
const BASE = '/vendor/noise';
const LOAD_TIMEOUT = 8000;
let loading = null;

/** Muat pustaka & modelnya sekali saja (±220 KB). */
export function loadDenoiser() {
  loading ??= (async () => {
    const lib = await import(`${BASE}/index.js`);
    const wasmBinary = await lib.loadRnnoise(
      { url: `${BASE}/rnnoise.wasm`, simdUrl: `${BASE}/rnnoise_simd.wasm` },
      { signal: AbortSignal.timeout(LOAD_TIMEOUT) },
    );
    return { lib, wasmBinary };
  })();
  loading.catch(() => { loading = null; }); // boleh dicoba lagi nanti
  return loading;
}

/** Mengembalikan { stream, wake, stop } dengan suara yang sudah dibersihkan. */
export async function denoise(input) {
  const { lib, wasmBinary } = await loadDenoiser();
  const ctx = new AudioContext({ sampleRate: 48_000 }); // RNNoise hanya mengenal 48 kHz
  const wake = () => { if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); };
  try {
    await ctx.audioWorklet.addModule(`${BASE}/rnnoise/workletProcessor.js`);
    const node = new lib.RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary });
    const output = ctx.createMediaStreamDestination();
    output.channelCount = 1;
    ctx.createMediaStreamSource(input).connect(node).connect(output);
    ctx.onstatechange = wake;
    wake();
    return {
      stream: output.stream,
      wake,
      stop() {
        node.destroy();
        output.stream.getTracks().forEach((t) => t.stop());
        ctx.close();
      },
    };
  } catch (err) {
    ctx.close();
    throw err;
  }
}
