const fs = require('fs');
const path = require('path');
const Joi = require('joi');

class ConfigLoader {
  constructor(userConfig = {}) {
    this.schema = this.getConfigSchema();
    this.config = this.loadConfig(userConfig);
  }

  getConfigSchema() {
    return Joi.object({
      enabled: Joi.boolean().default(true),
      hooks: Joi.object().pattern(
        Joi.string(),
        Joi.array().items(Joi.string())
      ).default({}),
      settings: Joi.object({
        autoFormat: Joi.boolean().default(true),
        runTests: Joi.boolean().default(true),
        generateDocs: Joi.boolean().default(false),
        securityScan: Joi.boolean().default(true),
        memoryPersistence: Joi.boolean().default(true)
      }).default({}),
      memory: Joi.object({
        provider: Joi.string().valid('memory', 'file', 'redis').default('memory'),
        ttl: Joi.number().positive().default(3600000),
        namespace: Joi.string().default('claude-hooks'),
        path: Joi.string().optional()
      }).default({}),
      logging: Joi.object({
        level: Joi.string().valid('error', 'warn', 'info', 'debug').default('info'),
        file: Joi.string().optional(),
        console: Joi.boolean().default(true)
      }).default({}),
      development: Joi.object({
        watchHooks: Joi.boolean().default(false),
        reloadOnChange: Joi.boolean().default(false),
        verboseErrors: Joi.boolean().default(false)
      }).default({}),
      failureMode: Joi.string().valid('continue', 'throw', 'warn').default('warn'),
      customHooksPath: Joi.string().optional(),
      metrics: Joi.object({
        enabled: Joi.boolean().default(true),
        exportPath: Joi.string().optional(),
        exportInterval: Joi.number().positive().optional()
      }).default({})
    });
  }

  loadConfig(userConfig) {
    // Load config from multiple sources
    const defaultConfig = this.loadDefaultConfig();
    const fileConfig = this.loadFileConfig();
    const envConfig = this.loadEnvConfig();
    
    // Merge configs (priority: user > env > file > default)
    const mergedConfig = this.mergeConfigs(
      defaultConfig,
      fileConfig,
      envConfig,
      userConfig
    );
    
    // Validate config
    const { error, value } = this.schema.validate(mergedConfig);
    
    if (error) {
      throw new Error(`Invalid configuration: ${error.message}`);
    }
    
    return value;
  }

  loadDefaultConfig() {
    return {
      enabled: true,
      hooks: {
        'pre-task': [],
        'post-task': [],
        'pre-edit': [],
        'post-edit': [],
        'pre-command': [],
        'post-command': [],
        'session-start': [],
        'session-end': []
      },
      settings: {
        autoFormat: true,
        runTests: true,
        generateDocs: false,
        securityScan: true,
        memoryPersistence: true
      },
      memory: {
        provider: 'memory',
        ttl: 3600000,
        namespace: 'claude-hooks'
      },
      logging: {
        level: 'info',
        console: true
      },
      development: {
        watchHooks: false,
        reloadOnChange: false,
        verboseErrors: false
      },
      failureMode: 'warn',
      metrics: {
        enabled: true
      }
    };
  }

  loadFileConfig() {
    const configPaths = [
      path.join(process.cwd(), 'claude-hooks.config.json'),
      path.join(process.cwd(), 'config', 'hooks.config.json'),
      path.join(process.cwd(), '.claude-hooks.json')
    ];
    
    for (const configPath of configPaths) {
      try {
        if (fs.existsSync(configPath)) {
          const content = fs.readFileSync(configPath, 'utf8');
          return JSON.parse(content);
        }
      } catch (error) {
        console.warn(`Failed to load config from ${configPath}: ${error.message}`);
      }
    }
    
    return {};
  }

  loadEnvConfig() {
    const config = {};
    
    // Map environment variables to config paths
    const envMappings = {
      'CLAUDE_HOOKS_ENABLED': 'enabled',
      'CLAUDE_HOOKS_AUTO_FORMAT': 'settings.autoFormat',
      'CLAUDE_HOOKS_RUN_TESTS': 'settings.runTests',
      'CLAUDE_HOOKS_SECURITY_SCAN': 'settings.securityScan',
      'CLAUDE_HOOKS_MEMORY_PROVIDER': 'memory.provider',
      'CLAUDE_HOOKS_MEMORY_TTL': 'memory.ttl',
      'CLAUDE_HOOKS_LOG_LEVEL': 'logging.level',
      'CLAUDE_HOOKS_FAILURE_MODE': 'failureMode'
    };
    
    for (const [envVar, configPath] of Object.entries(envMappings)) {
      if (process.env[envVar]) {
        this.setNestedProperty(config, configPath, this.parseEnvValue(process.env[envVar]));
      }
    }
    
    return config;
  }

  parseEnvValue(value) {
    // Try to parse as JSON first
    try {
      return JSON.parse(value);
    } catch {
      // Return as string if not JSON
      return value;
    }
  }

  setNestedProperty(obj, path, value) {
    const parts = path.split('.');
    let current = obj;
    
    for (let i = 0; i < parts.length - 1; i++) {
      if (!current[parts[i]]) {
        current[parts[i]] = {};
      }
      current = current[parts[i]];
    }
    
    current[parts[parts.length - 1]] = value;
  }

  mergeConfigs(...configs) {
    const merged = {};
    
    for (const config of configs) {
      this.deepMerge(merged, config);
    }
    
    return merged;
  }

  deepMerge(target, source) {
    for (const key in source) {
      if (source.hasOwnProperty(key)) {
        if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
          if (!target[key]) target[key] = {};
          this.deepMerge(target[key], source[key]);
        } else {
          target[key] = source[key];
        }
      }
    }
    
    return target;
  }

  get(path, defaultValue) {
    if (!path) return this.config;
    
    const parts = path.split('.');
    let current = this.config;
    
    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        return defaultValue;
      }
    }
    
    return current;
  }

  set(path, value) {
    this.setNestedProperty(this.config, path, value);
    
    // Re-validate config
    const { error, value: validatedConfig } = this.schema.validate(this.config);
    
    if (error) {
      throw new Error(`Invalid configuration after update: ${error.message}`);
    }
    
    this.config = validatedConfig;
  }

  reload() {
    this.config = this.loadConfig({});
  }

  export() {
    return JSON.parse(JSON.stringify(this.config));
  }

  validate(config) {
    const { error } = this.schema.validate(config);
    return !error;
  }
}

module.exports = ConfigLoader;