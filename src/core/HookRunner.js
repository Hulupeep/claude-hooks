class HookRunner {
  constructor(registry, logger) {
    this.registry = registry;
    this.logger = logger;
  }

  async run(event, context) {
    const hooks = this.registry.get(event);
    
    if (hooks.length === 0) {
      this.logger.debug(`No hooks registered for event: ${event}`);
      return context;
    }
    
    this.logger.debug(`Running ${hooks.length} hooks for event: ${event}`);
    
    let result = context;
    const startTime = Date.now();
    const executedHooks = [];
    
    for (const hook of hooks) {
      try {
        this.logger.debug(`Running hook: ${hook.name}`);
        
        const hookStartTime = Date.now();
        result = await this.runSingleHook(hook, result);
        const hookDuration = Date.now() - hookStartTime;
        
        executedHooks.push({
          name: hook.name,
          duration: hookDuration,
          success: true
        });
        
        this.logger.debug(`Hook ${hook.name} completed in ${hookDuration}ms`);
      } catch (error) {
        this.logger.error(`Hook ${hook.name} failed: ${error.message}`);
        
        executedHooks.push({
          name: hook.name,
          success: false,
          error: error.message
        });
        
        // Check if we should continue on error
        if (context._stopOnError !== false) {
          result._error = error;
          break;
        }
      }
    }
    
    // Add metadata to result
    result._duration = Date.now() - startTime;
    result._hooksExecuted = executedHooks;
    
    return result;
  }

  async runSingleHook(hook, context) {
    // Check if hook has conditions
    if (hook.condition && typeof hook.condition === 'function') {
      const shouldRun = await hook.condition(context);
      if (!shouldRun) {
        this.logger.debug(`Skipping hook ${hook.name} due to condition`);
        return context;
      }
    }
    
    // Handle different hook formats
    if (typeof hook.handler === 'function') {
      return await hook.handler(context);
    }
    
    if (hook.handler && typeof hook.handler.execute === 'function') {
      return await hook.handler.execute(context);
    }
    
    if (hook.handler && hook.handler.chain && Array.isArray(hook.handler.chain)) {
      return await this.runChain(hook.handler.chain, context);
    }
    
    throw new Error(`Invalid hook handler for ${hook.name}`);
  }

  async runChain(chain, context) {
    let result = context;
    
    for (const step of chain) {
      if (typeof step === 'string') {
        // Look up hook by name
        const [event, name] = step.includes(':') ? step.split(':') : [context._event, step];
        const hooks = this.registry.get(event);
        const hook = hooks.find(h => h.name === name);
        
        if (hook) {
          result = await this.runSingleHook(hook, result);
        } else {
          this.logger.warn(`Hook not found in chain: ${step}`);
        }
      } else if (typeof step === 'function') {
        result = await step(result);
      }
    }
    
    return result;
  }

  async runParallel(event, contexts) {
    const promises = contexts.map(context => this.run(event, context));
    return await Promise.all(promises);
  }

  async runWithTimeout(event, context, timeout = 5000) {
    return await Promise.race([
      this.run(event, context),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error(`Hook timeout after ${timeout}ms`)), timeout)
      )
    ]);
  }

  async runWithRetry(event, context, maxRetries = 3) {
    let lastError;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await this.run(event, context);
      } catch (error) {
        lastError = error;
        this.logger.warn(`Hook attempt ${attempt} failed: ${error.message}`);
        
        if (attempt < maxRetries) {
          // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 100));
        }
      }
    }
    
    throw lastError;
  }

  async runConditional(event, context, condition) {
    if (typeof condition === 'function' && !await condition(context)) {
      this.logger.debug(`Skipping hooks for ${event} due to condition`);
      return context;
    }
    
    return await this.run(event, context);
  }

  async runSafe(event, context) {
    try {
      return await this.run(event, context);
    } catch (error) {
      this.logger.error(`Safe run failed for ${event}: ${error.message}`);
      return { ...context, _error: error };
    }
  }
}

module.exports = HookRunner;