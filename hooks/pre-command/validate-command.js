module.exports = async (context) => {
  const { command, config } = context;
  
  // Security checks for dangerous commands
  const dangerousPatterns = [
    /rm\s+-rf\s+\//,           // Prevent rm -rf /
    /:\(\)\s*{\s*:\|:&\s*}/,   // Fork bomb
    /dd\s+if=.*of=\/dev\/sd/,  // Direct disk writes
    />\/dev\/sda/,              // Overwriting disk
    /chmod\s+-R\s+777\s+\//,   // Unsafe permissions on root
  ];
  
  for (const pattern of dangerousPatterns) {
    if (pattern.test(command)) {
      throw new Error(`Dangerous command detected: ${command}`);
    }
  }
  
  // Check for environment variable exposure
  const envVarPattern = /echo.*\$\{?(AWS_SECRET|API_KEY|PASSWORD|TOKEN|SECRET)/i;
  if (envVarPattern.test(command)) {
    throw new Error('Command may expose sensitive environment variables');
  }
  
  // Validate git operations
  if (command.includes('git push --force') && !context.allowForce) {
    throw new Error('Force push detected. Set context.allowForce = true to proceed');
  }
  
  // Log command for audit
  if (context.logger) {
    context.logger.info(`Executing command: ${command}`);
  }
  
  return context;
};