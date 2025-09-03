class HookRegistry {
  constructor() {
    this.hooks = new Map();
    this.priorities = new Map();
    this.enabled = new Map();
  }

  register(event, name, handler, priority = 10) {
    if (typeof handler !== 'function') {
      throw new TypeError(`Hook handler must be a function: ${event}/${name}`);
    }

    const key = `${event}:${name}`;
    
    this.hooks.set(key, handler);
    this.priorities.set(key, priority);
    this.enabled.set(key, true);
    
    return this;
  }

  unregister(event, name) {
    const key = `${event}:${name}`;
    
    this.hooks.delete(key);
    this.priorities.delete(key);
    this.enabled.delete(key);
    
    return this;
  }

  get(event) {
    const hooks = [];
    
    for (const [key, handler] of this.hooks.entries()) {
      if (key.startsWith(`${event}:`) && this.enabled.get(key)) {
        hooks.push({
          name: key.split(':')[1],
          handler,
          priority: this.priorities.get(key) || 10
        });
      }
    }
    
    // Sort by priority (lower number = higher priority)
    return hooks.sort((a, b) => a.priority - b.priority);
  }

  has(event, name) {
    const key = `${event}:${name}`;
    return this.hooks.has(key);
  }

  enable(event, name) {
    const key = `${event}:${name}`;
    if (this.hooks.has(key)) {
      this.enabled.set(key, true);
    }
  }

  disable(event, name) {
    const key = `${event}:${name}`;
    if (this.hooks.has(key)) {
      this.enabled.set(key, false);
    }
  }

  isEnabled(event, name) {
    const key = `${event}:${name}`;
    return this.enabled.get(key) || false;
  }

  list() {
    const list = {};
    
    for (const [key, handler] of this.hooks.entries()) {
      const [event, name] = key.split(':');
      
      if (!list[event]) {
        list[event] = [];
      }
      
      list[event].push({
        name,
        enabled: this.enabled.get(key),
        priority: this.priorities.get(key)
      });
    }
    
    return list;
  }

  clear() {
    this.hooks.clear();
    this.priorities.clear();
    this.enabled.clear();
  }

  getAllEvents() {
    const events = new Set();
    
    for (const key of this.hooks.keys()) {
      events.add(key.split(':')[0]);
    }
    
    return Array.from(events);
  }

  getHookCount(event) {
    let count = 0;
    
    for (const key of this.hooks.keys()) {
      if (key.startsWith(`${event}:`)) {
        count++;
      }
    }
    
    return count;
  }

  setPriority(event, name, priority) {
    const key = `${event}:${name}`;
    
    if (this.hooks.has(key)) {
      this.priorities.set(key, priority);
    }
  }

  clone() {
    const clone = new HookRegistry();
    
    clone.hooks = new Map(this.hooks);
    clone.priorities = new Map(this.priorities);
    clone.enabled = new Map(this.enabled);
    
    return clone;
  }
}

module.exports = HookRegistry;