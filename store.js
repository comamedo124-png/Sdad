const Store = (() => {
  function cloneSeed() {
    return JSON.parse(JSON.stringify(SEED_DATA));
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = cloneSeed();
        save(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      return { ...cloneSeed(), ...parsed };
    } catch (err) {
      console.error("Store load error:", err);
      return cloneSeed();
    }
  }

  function save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Store save error:", err);
    }
  }

  function reset() {
    const fresh = cloneSeed();
    save(fresh);
    return fresh;
  }

  return { load, save, reset };
})();
