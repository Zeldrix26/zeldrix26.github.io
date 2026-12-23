// Narratrice : la voix « Jessica » (Piper, CC-BY-SA 4.0) calculée dans le navigateur, pour les phrases
// qui ne sont pas enregistrées d'avance (prénoms, paroles des bots…).
window.Narratrice = (() => {
  const BASE = new URL('./', document.currentScript.src).href;
  const FILES = {model: 'jessica-1.onnx', cfg: 'jessica-1.json', wasm: 'piper_phonemize.wasm', data: 'piper_phonemize.data'};
  const st = {state: 'idle', pct: 0, err: '', ready: null, sess: null, cfg: null, wasm: null, data: null, queue: Promise.resolve(), onchange: null};
  const set = (k, v) => { st[k] = v; try { st.onchange && st.onchange(st); } catch (e) {} };
  const load = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = BASE + src; s.onload = res; s.onerror = () => rej(new Error('script ' + src)); document.head.appendChild(s); });
  async function get(name, onBytes) {
    const r = await fetch(BASE + name); if (!r.ok) throw new Error(name + ' ' + r.status);
    if (!r.body || !onBytes) return r.arrayBuffer();
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out.buffer;
  }
  function init() {
    if (st.ready) return st.ready;
    set('state', 'loading');
    st.ready = (async () => {
      try {
        if (typeof WebAssembly !== 'object') throw new Error('WebAssembly absent');
        const TOTAL = 22092618 + 10595041 + 798697 + 635212; let got = 0;
        const tick = b => { got += b; const p = Math.min(99, Math.round(got / TOTAL * 100)); if (p !== st.pct) set('pct', p); };
        await Promise.all([load('ort.wasm.min.js'), load('piper_phonemize.js')]);
        const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
        const [model, cfg, wasm, data] = await Promise.all([get(FILES.model, tick), get(FILES.cfg).then(b => JSON.parse(new TextDecoder().decode(b))), get(FILES.wasm, tick), get(FILES.data, tick), get(simd ? 'ort-wasm-simd.wasm' : 'ort-wasm.wasm', tick)]);
        st.cfg = cfg; st.wasm = wasm; st.data = data;
        ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = BASE; ort.env.logLevel = 'error';
        st.sess = await ort.InferenceSession.create(model, {executionProviders: ['wasm'], graphOptimizationLevel: 'all'});
        set('pct', 100); set('state', 'ready'); return true;
      } catch (e) { st.err = String(e && e.message || e); set('state', 'error'); return false; }
    })();
    return st.ready;
  }
  function ids(text) {
    return new Promise((res, rej) => {
      let done = false;
      createPiperPhonemize({
        print: l => { if (done) return; try { const j = JSON.parse(l); done = true; res(j.phoneme_ids); } catch (e) {} },
        printErr: () => {}, locateFile: f => BASE + f, wasmBinary: st.wasm, noInitialRun: true,
        getPreloadedPackage: () => st.data
      }).then(m => { m.callMain(['-l', st.cfg.espeak.voice, '--input', JSON.stringify([{text}]), '--espeak_data', '/espeak-ng-data']); if (!done) rej(new Error('phonèmes')); }).catch(rej);
    });
  }
  // Renvoie des échantillons (Float32Array, 22 050 Hz) ; un seul calcul à la fois.
  function synth(text, opt = {}) {
    const job = st.queue.then(async () => {
      if (!(await init())) throw new Error(st.err || 'voix indisponible');
      const p = await ids(text); const c = st.cfg.inference;
      const feeds = {
        input: new ort.Tensor('int64', BigInt64Array.from(p.map(BigInt)), [1, p.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(p.length)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from([c.noise_scale, opt.length || 1.12, c.noise_w]), [3])
      };
      if (Object.keys(st.cfg.speaker_id_map || {}).length) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
      const out = await st.sess.run(feeds); return out.output.data;
    });
    st.queue = job.catch(() => {}); return job;
  }
  return {init, synth, ids, st, rate: 22050};
})();
