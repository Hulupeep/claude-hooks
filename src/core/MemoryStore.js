class MemoryStore {
  constructor(config = {}) {
    this.config = config;
    this.store = new Map();
    this.ttl = config.ttl || 3600000; // 1 hour default
    this.namespace = config.namespace || 'claude-hooks';
    this.provider = this.initializeProvider(config.provider);
  }

  initializeProvider(providerType) {
    switch (providerType) {
      case 'redis':
        return this.initRedisProvider();
      case 'file':
        return this.initFileProvider();
      case 'memory':
      default:
        return this.initMemoryProvider();
    }
  }

  initMemoryProvider() {
    return {
      get: async (key) => {
        const item = this.store.get(key);
        if (!item) return null;
        
        if (this.isExpired(item)) {
          this.store.delete(key);
          return null;
        }
        
        return item.value;
      },
      set: async (key, value, ttl) => {
        this.store.set(key, {
          value,
          timestamp: Date.now(),
          ttl: ttl || this.ttl
        });
      },
      delete: async (key) => {
        this.store.delete(key);
      },
      clear: async () => {
        this.store.clear();
      },
      keys: async (pattern) => {
        const keys = Array.from(this.store.keys());
        if (!pattern) return keys;
        
        const regex = new RegExp(pattern.replace('*', '.*'));
        return keys.filter(key => regex.test(key));
      }
    };
  }

  initFileProvider() {
    const fs = require('fs').promises;
    const path = require('path');
    const storePath = this.config.path || './.claude-hooks-memory';
    
    return {
      get: async (key) => {
        try {
          const filePath = path.join(storePath, `${this.namespace}-${key}.json`);
          const data = await fs.readFile(filePath, 'utf8');
          const item = JSON.parse(data);
          
          if (this.isExpired(item)) {
            await fs.unlink(filePath);
            return null;
          }
          
          return item.value;
        } catch (error) {
          return null;
        }
      },
      set: async (key, value, ttl) => {
        await fs.mkdir(storePath, { recursive: true });
        const filePath = path.join(storePath, `${this.namespace}-${key}.json`);
        
        await fs.writeFile(filePath, JSON.stringify({
          value,
          timestamp: Date.now(),
          ttl: ttl || this.ttl
        }));
      },
      delete: async (key) => {
        try {
          const filePath = path.join(storePath, `${this.namespace}-${key}.json`);
          await fs.unlink(filePath);
        } catch (error) {
          // Ignore if file doesn't exist
        }
      },
      clear: async () => {
        try {
          const files = await fs.readdir(storePath);
          const prefix = `${this.namespace}-`;
          
          for (const file of files) {
            if (file.startsWith(prefix)) {
              await fs.unlink(path.join(storePath, file));
            }
          }
        } catch (error) {
          // Ignore if directory doesn't exist
        }
      },
      keys: async (pattern) => {
        try {
          const files = await fs.readdir(storePath);
          const prefix = `${this.namespace}-`;
          const suffix = '.json';
          
          let keys = files
            .filter(file => file.startsWith(prefix) && file.endsWith(suffix))
            .map(file => file.slice(prefix.length, -suffix.length));
          
          if (pattern) {
            const regex = new RegExp(pattern.replace('*', '.*'));
            keys = keys.filter(key => regex.test(key));
          }
          
          return keys;
        } catch (error) {
          return [];
        }
      }
    };
  }

  initRedisProvider() {
    // This would require redis client setup
    // Placeholder for Redis implementation
    throw new Error('Redis provider not yet implemented');
  }

  isExpired(item) {
    if (!item.ttl) return false;
    return Date.now() - item.timestamp > item.ttl;
  }

  async get(key) {
    const fullKey = this.getFullKey(key);
    return await this.provider.get(fullKey);
  }

  async set(key, value, ttl) {
    const fullKey = this.getFullKey(key);
    return await this.provider.set(fullKey, value, ttl);
  }

  async delete(key) {
    const fullKey = this.getFullKey(key);
    return await this.provider.delete(fullKey);
  }

  async clear() {
    return await this.provider.clear();
  }

  async keys(pattern) {
    const fullPattern = pattern ? `${this.namespace}:${pattern}` : `${this.namespace}:*`;
    const keys = await this.provider.keys(fullPattern);
    const prefix = `${this.namespace}:`;
    
    return keys.map(key => key.startsWith(prefix) ? key.slice(prefix.length) : key);
  }

  async has(key) {
    const value = await this.get(key);
    return value !== null && value !== undefined;
  }

  async append(key, value) {
    const existing = await this.get(key);
    
    if (Array.isArray(existing)) {
      existing.push(value);
      await this.set(key, existing);
    } else if (existing) {
      await this.set(key, [existing, value]);
    } else {
      await this.set(key, [value]);
    }
  }

  async increment(key, amount = 1) {
    const value = await this.get(key);
    const newValue = (typeof value === 'number' ? value : 0) + amount;
    await this.set(key, newValue);
    return newValue;
  }

  async decrement(key, amount = 1) {
    return await this.increment(key, -amount);
  }

  async expire(key, ttl) {
    const value = await this.get(key);
    if (value !== null) {
      await this.set(key, value, ttl);
    }
  }

  async mget(keys) {
    const results = {};
    
    for (const key of keys) {
      results[key] = await this.get(key);
    }
    
    return results;
  }

  async mset(items) {
    for (const [key, value] of Object.entries(items)) {
      await this.set(key, value);
    }
  }

  async getOrSet(key, factory, ttl) {
    let value = await this.get(key);
    
    if (value === null || value === undefined) {
      value = typeof factory === 'function' ? await factory() : factory;
      await this.set(key, value, ttl);
    }
    
    return value;
  }

  getFullKey(key) {
    return key; // Namespace is handled by the provider
  }

  async size() {
    const keys = await this.keys('*');
    return keys.length;
  }

  async cleanup() {
    const keys = await this.keys('*');
    
    for (const key of keys) {
      const item = this.store.get(this.getFullKey(key));
      if (item && this.isExpired(item)) {
        await this.delete(key);
      }
    }
  }
}

module.exports = MemoryStore;