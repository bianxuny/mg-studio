import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

// 逐帧确定性渲染 → WebCodecs H.264 → MP4（不依赖 ffmpeg）
export async function exportMP4(renderAt, canvas, { duration, fps = 60, bitrate = 20e6, onProgress } = {}) {
  if (!duration) throw new Error('exportMP4: 需要 duration（秒）');
  const W = canvas.width, H = canvas.height;
  let config = null;
  for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.4d0034', 'avc1.42003e']) {
    const c = { codec, width: W, height: H, bitrate, framerate: fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break; } } catch {}
  }
  if (!config) throw new Error('当前浏览器不支持 H.264 编码（WebCodecs）');

  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H }, fastStart: 'in-memory' });
  let failure = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failure = e; } });
  enc.configure(config);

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
  return { bytes: new Uint8Array(muxer.target.buffer), codec: config.codec };
}
