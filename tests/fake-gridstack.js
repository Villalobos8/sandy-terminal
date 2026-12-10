window.GridStack = { init(opts, sel) { const el = document.querySelector(sel); return {
  engine: { nodes: [] }, on() {}, setStatic() {}, cellHeight() {}, batchUpdate() {},
  addWidget(w, o) { el.appendChild(w); const n = Object.assign({ el: w }, o); this.engine.nodes.push(n); return w; },
  removeWidget(w) { w.remove(); this.engine.nodes = this.engine.nodes.filter(n => n.el !== w); },
  removeAll() { this.engine.nodes.forEach(n => n.el.remove()); this.engine.nodes = []; },
  save() { return this.engine.nodes.map(n => ({ id: n.id, x: n.x || 0, y: n.y || 0, w: n.w, h: n.h })); } }; } };
