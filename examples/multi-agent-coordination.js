/**
 * Example: Multi-Agent Coordination Hook
 * 
 * This hook demonstrates how to coordinate multiple Claude agents
 * working on different parts of a project simultaneously.
 */

const ClaudeHooks = require('../src/index');

// Initialize hooks system
const hooks = new ClaudeHooks({
  memory: {
    provider: 'file',
    namespace: 'multi-agent-example'
  },
  logging: {
    level: 'debug'
  }
});

// Register coordination hooks
hooks.registerHook('task-assign', 'coordinator', async (context) => {
  const { task, availableAgents, memory } = context;
  
  // Analyze task complexity
  const complexity = analyzeTaskComplexity(task);
  
  // Assign agents based on specialization
  const assignments = [];
  
  if (complexity.requiresBackend) {
    assignments.push({
      agent: 'backend-specialist',
      subtask: extractBackendWork(task)
    });
  }
  
  if (complexity.requiresFrontend) {
    assignments.push({
      agent: 'frontend-specialist',
      subtask: extractFrontendWork(task)
    });
  }
  
  if (complexity.requiresTesting) {
    assignments.push({
      agent: 'test-engineer',
      subtask: extractTestingWork(task)
    });
  }
  
  // Store assignments in shared memory
  await memory.set('task:assignments', assignments);
  
  // Notify agents
  for (const assignment of assignments) {
    await memory.set(`agent:${assignment.agent}:task`, assignment.subtask);
  }
  
  return {
    ...context,
    assignments
  };
});

// Agent work completion hook
hooks.registerHook('post-task', 'sync-results', async (context) => {
  const { agent, results, memory } = context;
  
  // Store agent's results
  await memory.set(`agent:${agent}:results`, results);
  
  // Check if all agents are done
  const assignments = await memory.get('task:assignments');
  const allResults = [];
  
  for (const assignment of assignments) {
    const agentResults = await memory.get(`agent:${assignment.agent}:results`);
    if (!agentResults) {
      // Not all agents done yet
      return context;
    }
    allResults.push(agentResults);
  }
  
  // All agents done - merge results
  const mergedResults = mergeAgentResults(allResults);
  
  // Store merged results
  await memory.set('task:final-results', mergedResults);
  
  // Clean up individual agent results
  for (const assignment of assignments) {
    await memory.delete(`agent:${assignment.agent}:results`);
  }
  
  return {
    ...context,
    finalResults: mergedResults
  };
});

// Conflict resolution hook
hooks.registerHook('pre-edit', 'resolve-conflicts', async (context) => {
  const { file, content, agent, memory } = context;
  
  // Check if another agent is editing the same file
  const lock = await memory.get(`file:${file}:lock`);
  
  if (lock && lock.agent !== agent) {
    // File is locked by another agent
    const waitTime = Date.now() - lock.timestamp;
    
    if (waitTime > 30000) {
      // Lock expired - take over
      await memory.set(`file:${file}:lock`, {
        agent,
        timestamp: Date.now()
      });
    } else {
      // Wait and retry
      await new Promise(resolve => setTimeout(resolve, 1000));
      return hooks.run('pre-edit', context);
    }
  } else {
    // Acquire lock
    await memory.set(`file:${file}:lock`, {
      agent,
      timestamp: Date.now()
    }, 30000); // 30 second TTL
  }
  
  // Check for conflicting changes
  const pendingChanges = await memory.get(`file:${file}:pending-changes`);
  
  if (pendingChanges && pendingChanges.length > 0) {
    // Merge changes
    const mergedContent = mergeFileChanges(content, pendingChanges);
    
    return {
      ...context,
      content: mergedContent,
      merged: true
    };
  }
  
  return context;
});

// Helper functions

function analyzeTaskComplexity(task) {
  return {
    requiresBackend: task.description.includes('API') || task.description.includes('database'),
    requiresFrontend: task.description.includes('UI') || task.description.includes('component'),
    requiresTesting: task.description.includes('test') || task.priority === 'high'
  };
}

function extractBackendWork(task) {
  // Extract backend-specific subtasks
  return {
    ...task,
    scope: 'backend',
    files: task.files?.filter(f => f.includes('/api/') || f.includes('/server/'))
  };
}

function extractFrontendWork(task) {
  // Extract frontend-specific subtasks
  return {
    ...task,
    scope: 'frontend',
    files: task.files?.filter(f => f.includes('/components/') || f.includes('/pages/'))
  };
}

function extractTestingWork(task) {
  // Extract testing subtasks
  return {
    ...task,
    scope: 'testing',
    files: task.files?.map(f => f.replace('.js', '.test.js'))
  };
}

function mergeAgentResults(allResults) {
  // Merge results from all agents
  return {
    timestamp: Date.now(),
    agents: allResults.length,
    files: allResults.flatMap(r => r.files || []),
    tests: allResults.flatMap(r => r.tests || []),
    errors: allResults.flatMap(r => r.errors || []),
    metrics: allResults.reduce((acc, r) => ({
      linesAdded: (acc.linesAdded || 0) + (r.metrics?.linesAdded || 0),
      linesRemoved: (acc.linesRemoved || 0) + (r.metrics?.linesRemoved || 0),
      testsAdded: (acc.testsAdded || 0) + (r.metrics?.testsAdded || 0)
    }), {})
  };
}

function mergeFileChanges(content, pendingChanges) {
  // Simple merge strategy - could be enhanced with proper diff/merge algorithms
  let merged = content;
  
  for (const change of pendingChanges) {
    if (change.type === 'append') {
      merged += '\n' + change.content;
    } else if (change.type === 'prepend') {
      merged = change.content + '\n' + merged;
    } else if (change.type === 'replace') {
      merged = merged.replace(change.search, change.replace);
    }
  }
  
  return merged;
}

// Example usage
async function coordinateAgents() {
  const task = {
    id: 'feature-123',
    description: 'Add user authentication API with UI components and tests',
    priority: 'high',
    files: [
      '/src/api/auth.js',
      '/src/components/LoginForm.jsx',
      '/src/pages/Login.jsx'
    ]
  };
  
  // Assign task to agents
  const assignments = await hooks.run('task-assign', {
    task,
    availableAgents: ['backend-specialist', 'frontend-specialist', 'test-engineer']
  });
  
  console.log('Task assigned to agents:', assignments);
  
  // Simulate agents working
  for (const assignment of assignments.assignments) {
    console.log(`Agent ${assignment.agent} working on:`, assignment.subtask.scope);
    
    // Simulate agent completing work
    setTimeout(async () => {
      await hooks.run('post-task', {
        agent: assignment.agent,
        results: {
          files: [`/src/${assignment.subtask.scope}/completed.js`],
          metrics: { linesAdded: Math.floor(Math.random() * 100) }
        }
      });
    }, Math.random() * 3000);
  }
}

module.exports = { hooks, coordinateAgents };