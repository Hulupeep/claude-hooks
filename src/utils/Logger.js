const winston = require('winston');
const chalk = require('chalk');
const path = require('path');

class Logger {
  constructor(config = {}) {
    this.config = config;
    this.logger = this.createLogger();
  }

  createLogger() {
    const transports = [];
    
    // Console transport
    if (this.config.console !== false) {
      transports.push(new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.timestamp({ format: 'HH:mm:ss' }),
          winston.format.printf(({ timestamp, level, message, ...meta }) => {
            const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
            return `${chalk.gray(timestamp)} ${level}: ${message}${metaStr}`;
          })
        )
      }));
    }
    
    // File transport
    if (this.config.file) {
      transports.push(new winston.transports.File({
        filename: this.config.file,
        format: winston.format.combine(
          winston.format.timestamp(),
          winston.format.json()
        )
      }));
    }
    
    return winston.createLogger({
      level: this.config.level || 'info',
      transports
    });
  }

  error(message, meta) {
    this.logger.error(message, meta);
  }

  warn(message, meta) {
    this.logger.warn(message, meta);
  }

  info(message, meta) {
    this.logger.info(message, meta);
  }

  debug(message, meta) {
    this.logger.debug(message, meta);
  }

  verbose(message, meta) {
    this.logger.verbose(message, meta);
  }

  silly(message, meta) {
    this.logger.silly(message, meta);
  }

  log(level, message, meta) {
    this.logger.log(level, message, meta);
  }

  // Specialized logging methods
  
  hookStart(hookName, event) {
    this.debug(`Starting hook: ${hookName}`, { event, hook: hookName });
  }

  hookComplete(hookName, event, duration) {
    this.debug(`Hook completed: ${hookName}`, { 
      event, 
      hook: hookName, 
      duration: `${duration}ms` 
    });
  }

  hookError(hookName, event, error) {
    this.error(`Hook failed: ${hookName}`, { 
      event, 
      hook: hookName, 
      error: error.message,
      stack: error.stack
    });
  }

  taskStart(taskId, description) {
    this.info(`Task started: ${description}`, { taskId });
  }

  taskComplete(taskId, description, duration) {
    this.info(`Task completed: ${description}`, { 
      taskId, 
      duration: `${duration}ms` 
    });
  }

  fileOperation(operation, file, success) {
    const level = success ? 'debug' : 'warn';
    const status = success ? 'successful' : 'failed';
    this.log(level, `File ${operation} ${status}: ${file}`, { 
      operation, 
      file, 
      success 
    });
  }

  memoryOperation(operation, key, success) {
    this.debug(`Memory ${operation}: ${key}`, { 
      operation, 
      key, 
      success 
    });
  }

  performance(metric, value, unit = 'ms') {
    this.info(`Performance metric: ${metric}`, { 
      metric, 
      value, 
      unit 
    });
  }

  security(issue, severity = 'medium', details) {
    const level = severity === 'high' ? 'error' : severity === 'medium' ? 'warn' : 'info';
    this.log(level, `Security ${severity}: ${issue}`, { 
      severity, 
      issue, 
      ...details 
    });
  }

  // Utility methods
  
  child(metadata) {
    return new Logger({
      ...this.config,
      defaultMetadata: metadata
    });
  }

  profile(id) {
    this.logger.profile(id);
  }

  startTimer() {
    const start = Date.now();
    return {
      done: (message) => {
        const duration = Date.now() - start;
        this.info(message, { duration: `${duration}ms` });
      }
    };
  }

  table(data) {
    console.table(data);
  }

  clear() {
    if (this.config.console !== false) {
      console.clear();
    }
  }

  setLevel(level) {
    this.logger.level = level;
  }

  getLevel() {
    return this.logger.level;
  }

  isLevelEnabled(level) {
    return this.logger.isLevelEnabled(level);
  }
}

module.exports = Logger;