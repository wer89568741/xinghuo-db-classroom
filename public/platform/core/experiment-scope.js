// Shared by the local mirror and the server. Older simulation snapshots may lack scope fields.
export function belongsToExperiment(exp, snapshot) {
  if (snapshot == null) return true;
  return exp?.mode === 'simulation' && typeof snapshot === 'object' && !Array.isArray(snapshot)
    && snapshot.path !== 'B' && snapshot.envMode !== 'real'
    && (!snapshot.runMode || snapshot.runMode === 'simulation')
    && (!snapshot.experimentId || snapshot.experimentId === exp.id)
    && (!snapshot.courseId || snapshot.courseId === exp.courseId)
    && (!snapshot.episodeId || snapshot.episodeId === exp.episodeId);
}
