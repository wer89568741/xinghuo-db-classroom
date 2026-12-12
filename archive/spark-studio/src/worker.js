const pending = createLabEngine();
self.onmessage = async event => {
  try {
    const {scene,sql}=event.data, lab=await pending;
    self.postMessage({result:[lab.run(scene,false,sql),lab.run(scene,true,sql)]});
  } catch(e) { self.postMessage({error:e.message}); }
};
