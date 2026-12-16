// Runs before the lesson's app.js. Isolate rehearsal records and explicitly select the
// requested E24 session / env-center experiment. Never resume an arbitrary previous teacher's SQL session.
(() => {
  const query = new URLSearchParams(location.search);
  const rehearsal = query.get('mode') === 'rehearsal';
  const explicitExpId = query.get('exp') || '';
  const restoreId = explicitExpId || query.get('resume') || '';
  const expName = query.get('expName') || '';
  const real = !rehearsal && query.get('practice') === 'real';

  globalThis.__AG11_E24_SESSION__ = {
    rehearsal,
    experimentId: explicitExpId,
    experimentName: expName,
    restoreId,
    real,
  };

  const store = Platform24.localArchive;
  Platform24.localArchive = (course, onError) => {
    const original = store(course, onError);
    const prefix = rehearsal ? ':preview' : ':teaching';
    const runKey = k => rehearsal ? ':run:preview:' + k.slice(5) : k;
    const read = (k) => original.read(k.startsWith(':run:') ? runKey(k) : prefix + k);
    const write = (k, v) => {
      if (k.startsWith(':run:')) {
        original.write(runKey(k), v);
        if (v && v.sid) original.write(prefix + ':owner:' + v.sid, true);
      } else {
        original.write(prefix + k, v);
      }
    };
    let first = true;
    return {
      write,
      read(k) {
        if (k === ':current' && first) {
          first = false;
          if (!restoreId) return '';
          // Explicit env-center experiment id or owned local session
          const owned = original.read(prefix + ':owner:' + restoreId);
          if (!owned && !explicitExpId) return '';
          const run = read(':run:' + restoreId);
          if (!run) return explicitExpId || '';
          if (run.sid !== restoreId || (run.path !== 'C') !== real) return '';
          return restoreId;
        }
        return read(k);
      },
    };
  };
})();
