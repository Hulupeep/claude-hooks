const HookRegistry = require('./core/HookRegistry');
const HookRunner = require('./core/HookRunner');
const MemoryStore = require('./core/MemoryStore');
const ConfigLoader = require('./core/ConfigLoader');
const Logger = require('./utils/Logger');

class ClaudeHooks {
  constructor(config = {}) {
    this.config = new ConfigLoader(config);
    this.logger = new Logger(this.config.get('logging'));
    this.memory = new MemoryStore(this.config.get('memory'));
    this.registry = new HookRegistry();
    this.runner = new HookRunner(this.registry, this.logger);
    
    this.initialize();
  }

  initialize() {
    this.logger.info('Initializing Claude Hooks...');
    
    // Load built-in hooks
    this.loadBuiltInHooks();
    
    // Load custom hooks
    this.loadCustomHooks();
    
    // Set up event listeners
    this.setupEventListeners();
    
    this.logger.info('Claude Hooks initialized successfully');
  }

  loadBuiltInHooks() {
    const hooks = this.config.get('hooks');
    
    Object.entries(hooks).forEach(([event, hookNames]) => {
      hookNames.forEach(hookName => {
        try {
          const hook = require(`../hooks/${event}/${hookName}`);
          this.registry.register(event, hookName, hook);
          this.logger.debug(`Loaded hook: ${event}/${hookName}`);
        } catch (error) {
          this.logger.warn(`Failed to load hook ${event}/${hookName}: ${error.message}`);
        }
      });
    });
  }

  loadCustomHooks() {
    const customHooksPath = this.config.get('customHooksPath');
    if (!customHooksPath) return;
    
    // Load custom hooks from specified path
    const glob = require('glob');
    const path = require('path');
    
    const hookFiles = glob.sync(`${customHooksPath}/**/*.js`);
    
    hookFiles.forEach(file => {
      try {
        const hook = require(path.resolve(file));
        const eventType = path.basename(path.dirname(file));
        const hookName = path.basename(file, '.js');
        
        this.registry.register(eventType, hookName, hook);
        this.logger.debug(`Loaded custom hook: ${eventType}/${hookName}`);
      } catch (error) {
        this.logger.warn(`Failed to load custom hook ${file}: ${error.message}`);
      }
    });
  }

  setupEventListeners() {
    // Set up file watcher for hook changes in development
    if (this.config.get('development.watchHooks')) {
      const chokidar = require('chokidar');
      
      chokidar.watch(['./hooks/**/*.js', './custom-hooks/**/*.js']).on('change', (path) => {
        this.logger.info(`Hook file changed: ${path}`);
        this.reloadHook(path);
      });
    }
  }

  async run(event, context = {}) {
    if (!this.config.get('enabled')) {
      this.logger.debug('Hooks are disabled');
      return context;
    }
    
    try {
      // Add memory access to context
      context.memory = this.memory;
      context.config = this.config;
      
      // Run the hooks
      const result = await this.runner.run(event, context);
      
      // Store execution metrics
      if (this.config.get('metrics.enabled')) {
        await this.storeMetrics(event, result);
      }
      
      return result;
    } catch (error) {
      this.logger.error(`Error running hooks for ${event}: ${error.message}`);
      
      if (this.config.get('failureMode') === 'throw') {
        throw error;
      }
      
      return context;
    }
  }

  async storeMetrics(event, result) {
    const metrics = {
      event,
      timestamp: Date.now(),
      duration: result._duration,
      hooksExecuted: result._hooksExecuted || [],
      success: !result._error
    };
    
    await this.memory.append('metrics', metrics);
  }

  reloadHook(hookPath) {
    // Clear require cache
    delete require.cache[require.resolve(hookPath)];
    
    // Reload the hook
    try {
      const hook = require(hookPath);
      const pathParts = hookPath.split('/');
      const eventType = pathParts[pathParts.length - 2];
      const hookName = path.basename(hookPath, '.js');
      
      this.registry.register(eventType, hookName, hook);
      this.logger.info(`Reloaded hook: ${eventType}/${hookName}`);
    } catch (error) {
      this.logger.error(`Failed to reload hook ${hookPath}: ${error.message}`);
    }
  }

  // Public API methods
  
  async preTask(context) {
    return this.run('pre-task', context);
  }

  async postTask(context) {
    return this.run('post-task', context);
  }

  async preEdit(context) {
    return this.run('pre-edit', context);
  }

  async postEdit(context) {
    return this.run('post-edit', context);
  }

  async preCommand(context) {
    return this.run('pre-command', context);
  }

  async postCommand(context) {
    return this.run('post-command', context);
  }

  async sessionStart(context) {
    return this.run('session-start', context);
  }

  async sessionEnd(context) {
    return this.run('session-end', context);
  }

  // Hook management methods
  
  registerHook(event, name, handler) {
    this.registry.register(event, name, handler);
  }

  unregisterHook(event, name) {
    this.registry.unregister(event, name);
  }

  listHooks() {
    return this.registry.list();
  }

  enableHook(event, name) {
    this.registry.enable(event, name);
  }

  disableHook(event, name) {
    this.registry.disable(event, name);
  }

  // Memory management
  
  async storeMemory(key, value) {
    return this.memory.set(key, value);
  }

  async retrieveMemory(key) {
    return this.memory.get(key);
  }

  async clearMemory() {
    return this.memory.clear();
  }
}

module.exports = ClaudeHooks;