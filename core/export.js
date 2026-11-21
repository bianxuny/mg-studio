import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

// 逐帧确定性渲染 → WebCodecs H.264（+ 可选 AAC 音轨）→ MP4（不依赖 ffmpeg）
// audio：AudioBuffer（如 core/audio/synth.js 的 renderScore 结果），长度会被截到 duration
export async function exportMP4(renderAt, canvas, { duration, fps = 60, bitrate = 20e6, audio = null, audioBitrate = 192000, onProgress } = {}) {
  if (!duration) throw new Error('exportMP4: 需要 duration（秒）');
  const W = canvas.width, H = canvas.height;
  let config = null;
  for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.4d0034', 'avc1.42003e']) {
    const c = { codec, width: W, height: H, bitrate, framerate: fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break; } } catch {}
  }
  if (!config) throw new Error('当前浏览器不支持 H.264 编码（WebCodecs）');

  let aconf = null;
  if (audio) {
    aconf = { codec: 'mp4a.40.2', sampleRate: audio.sampleRate, numberOfChannels: audio.numberOfChannels, bitrate: audioBitrate };
    if (!(await AudioEncoder.isConfigSupported(aconf)).supported) throw new Error('当前浏览器不支持 AAC 编码');
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(), fastStart: 'in-memory',
    video: { codec: 'avc', width: W, height: H },
    ...(aconf ? { audio: { codec: 'aac', sampleRate: aconf.sampleRate, numberOfChannels: aconf.numberOfChannels } } : {}),
  });
  let failure = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failure = e; } });
  enc.configure(config);

  // 音轨：按 4096 帧切块送进 AAC 编码器
  if (aconf) {
    const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: e => { failure = e; } });
    aenc.configure(aconf);
    const N = Math.min(audio.length, Math.round(duration * audio.sampleRate)), ch = audio.numberOfChannels, BLOCK = 4096;
    const chans = Array.from({ length: ch }, (_, c) => audio.getChannelData(c));
    for (let i = 0; i < N; i += BLOCK) {
      const n = Math.min(BLOCK, N - i), data = new Float32Array(n * ch);
      for (let c = 0; c < ch; c++) data.set(chans[c].subarray(i, i + n), c * n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: audio.sampleRate, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round((i * 1e6) / audio.sampleRate), data });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush();
    if (failure) throw failure;
  }

  const total = Math.round(duration * fps);
  for (let i = 0; i < total; i++) {
    if (failure) throw failure;
    renderAt(i / fps);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
    enc.encode(frame, { keyFrame: i % fps === 0 });
    frame.close();
    while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 1));
    onProgress?.((i + 1) / total);
  }
  await enc.flush();
  if (failure) throw failure;
  muxer.finalize();
  return { bytes: new Uint8Array(muxer.target.buffer), codec: config.codec + (aconf ? ' + aac' : '') };
}
