// Runs before the lesson's app.js. Isolate rehearsal records and explicitly select the
// requested E24 session. Never resume an arbitrary previous teacher's SQL session.
(() => {
  const query = new URLSearchParams(location.search);
  const rehearsal = query.get('mode') === 'rehearsal';
  const restoreId = query.get('resume') || '';
  const real = !rehearsal && query.get('practice') === 'real';
  const store = Platform24.localArchive;
  Platform24.localArchive = (course, onError) => {
    const original = store(course,onError);
    const prefix = rehearsal ? ':preview' : ':teaching';
    const read = k => original.read(k.startsWith(':run:') ? k : prefix + k);
    const write = (k,v) => {
      if(k.startsWith(':run:')) {
        original.write(k,v);
        original.write(prefix + ':owner:' + v.sid,true);
      } else original.write(prefix+k,v);
    };
    let first = true;
    return { write, read(k) {
      if(k === ':current' && first) {
        first = false;
        if (!restoreId || !original.read(prefix + ':owner:' + restoreId)) return '';
        const run = original.read(':run:'+restoreId);
        if (run?.sid !== restoreId || (run.path !== 'C') !== real) return '';
        return restoreId;
      }
      return read(k);
    }};
  };
})();
