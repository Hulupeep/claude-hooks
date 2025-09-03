module.exports = async (context) => {
  const { memory, sessionId, logger } = context;
  
  if (!memory) {
    return context;
  }
  
  try {
    // Restore previous session state
    const previousSession = await memory.get(`session:${sessionId}:state`);
    
    if (previousSession) {
      logger?.info(`Restoring session context from ${previousSession.timestamp}`);
      
      return {
        ...context,
        restored: true,
        previousState: previousSession,
        workingDirectory: previousSession.workingDirectory || process.cwd(),
        environment: previousSession.environment || {},
        tasks: previousSession.tasks || [],
        files: previousSession.files || []
      };
    }
    
    // Initialize new session
    const newSession = {
      sessionId,
      timestamp: Date.now(),
      workingDirectory: process.cwd(),
      environment: {},
      tasks: [],
      files: []
    };
    
    await memory.set(`session:${sessionId}:state`, newSession);
    
    return {
      ...context,
      restored: false,
      sessionState: newSession
    };
  } catch (error) {
    logger?.error(`Failed to restore session context: ${error.message}`);
    return context;
  }
};