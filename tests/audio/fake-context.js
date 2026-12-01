// A Web Audio stand-in: records the graph and every gain change, and lets a
// test end a source the way the browser would.
function param(value) {
  return {
    value,
    calls: [],
    setValueAtTime(v, t) {
      this.calls.push(['set', v, t]);
      this.value = v;
    },
    setTargetAtTime(v, t, c) {
      this.calls.push(['target', v, t, c]);
      this.value = v;
    },
    linearRampToValueAtTime(v, t) {
      this.calls.push(['ramp', v, t]);
      this.value = v;
    },
    cancelScheduledValues(t) {
      this.calls.push(['cancel', t]);
    },
  };
}

function node(kind, extra = {}) {
  return {
    kind,
    outputs: [],
    connect(target) {
      this.outputs.push(target);
      return target;
    },
    disconnect() {
      this.outputs = [];
    },
    ...extra,
  };
}

export function createFakeContext() {
  const context = {
    state: 'suspended',
    currentTime: 0,
    destination: node('destination'),
    gains: [],
    sources: [],
    resumes: 0,
    closed: false,
    createGain() {
      const gain = node('gain', { gain: param(1) });
      context.gains.push(gain);
      return gain;
    },
    createDynamicsCompressor() {
      return node('compressor', { threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) });
    },
    createBufferSource() {
      const source = node('source', {
        buffer: null,
        loop: false,
        playbackRate: param(1),
        started: null,
        stopped: null,
        onended: null,
        start(t = 0) {
          this.started = t;
        },
        stop(t = 0) {
          this.stopped = t;
          this.onended?.();
        },
        end() {
          this.onended?.();
        },
      });
      context.sources.push(source);
      return source;
    },
    decoded: [],
    decodeAudioData(bytes) {
      context.decoded.push(bytes);
      return Promise.resolve({ duration: 1, from: bytes });
    },
    resume() {
      context.resumes += 1;
      context.state = 'running';
      context.onstatechange?.();
      return Promise.resolve();
    },
    close() {
      context.closed = true;
      return Promise.resolve();
    },
  };
  return context;
}

// Follows connections from a node to the destination, returning the kinds.
export function pathToOutput(start) {
  const kinds = [];
  let current = start;
  while (current && current.kind !== 'destination') {
    current = current.outputs[0];
    kinds.push(current?.kind);
  }
  return kinds;
}
