#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process').promises;
const chalk = require('chalk');

console.log(chalk.blue.bold('\n🚀 Claude Hooks Setup\n'));

async function setup() {
  try {
    // Check Node.js version
    const nodeVersion = process.version.match(/^v(\d+\.\d+)/)[1];
    if (parseFloat(nodeVersion) < 16) {
      console.error(chalk.red('❌ Node.js 16 or higher is required'));
      process.exit(1);
    }
    console.log(chalk.green(`✓ Node.js version ${nodeVersion} detected`));

    // Create required directories
    const dirs = [
      'hooks/pre-task',
      'hooks/post-task',
      'hooks/pre-edit',
      'hooks/post-edit',
      'hooks/pre-command',
      'hooks/post-command',
      'hooks/session-start',
      'hooks/session-end',
      'custom-hooks',
      'config',
      '.claude-hooks-memory'
    ];

    for (const dir of dirs) {
      await fs.mkdir(dir, { recursive: true });
    }
    console.log(chalk.green('✓ Created directory structure'));

    // Create default config if not exists
    const configPath = path.join('config', 'hooks.config.json');
    try {
      await fs.access(configPath);
      console.log(chalk.yellow('⚠ Config file already exists, skipping'));
    } catch {
      const defaultConfig = {
        enabled: true,
        hooks: {
          'pre-edit': ['auto-format'],
          'post-edit': [],
          'pre-command': ['validate-command'],
          'session-start': ['restore-context'],
          'session-end': []
        },
        settings: {
          autoFormat: true,
          runTests: false,
          generateDocs: false,
          securityScan: true,
          memoryPersistence: true
        },
        memory: {
          provider: 'file',
          ttl: 3600000,
          namespace: 'claude-hooks'
        },
        logging: {
          level: 'info',
          console: true
        },
        development: {
          watchHooks: false,
          reloadOnChange: false
        },
        failureMode: 'warn',
        metrics: {
          enabled: true
        }
      };

      await fs.writeFile(
        configPath,
        JSON.stringify(defaultConfig, null, 2)
      );
      console.log(chalk.green('✓ Created default configuration'));
    }

    // Create .gitignore if needed
    const gitignorePath = '.gitignore';
    try {
      const gitignore = await fs.readFile(gitignorePath, 'utf8');
      if (!gitignore.includes('.claude-hooks-memory')) {
        await fs.appendFile(gitignorePath, '\n# Claude Hooks\n.claude-hooks-memory/\n*.log\n');
        console.log(chalk.green('✓ Updated .gitignore'));
      }
    } catch {
      await fs.writeFile(gitignorePath, `# Claude Hooks
.claude-hooks-memory/
*.log
node_modules/
.env
`);
      console.log(chalk.green('✓ Created .gitignore'));
    }

    // Create example hook
    const exampleHookPath = path.join('custom-hooks', 'example-hook.js.example');
    await fs.writeFile(exampleHookPath, `/**
 * Example Custom Hook
 * 
 * This is a template for creating your own hooks.
 * Rename this file to .js to activate it.
 */

module.exports = async (context) => {
  const { file, content, logger } = context;
  
  // Your hook logic here
  logger?.info(\`Processing file: \${file}\`);
  
  // Always return the context (modified or unmodified)
  return context;
};
`);
    console.log(chalk.green('✓ Created example hook template'));

    // Create CLI helper script
    const cliPath = 'claude-hooks';
    await fs.writeFile(cliPath, `#!/usr/bin/env node
const ClaudeHooks = require('./src/index');

const hooks = new ClaudeHooks();

// Parse command line arguments
const command = process.argv[2];
const args = process.argv.slice(3);

switch (command) {
  case 'list':
    console.log('Registered hooks:', hooks.listHooks());
    break;
  case 'enable':
    if (args.length === 2) {
      hooks.enableHook(args[0], args[1]);
      console.log(\`Enabled hook: \${args[0]}/\${args[1]}\`);
    }
    break;
  case 'disable':
    if (args.length === 2) {
      hooks.disableHook(args[0], args[1]);
      console.log(\`Disabled hook: \${args[0]}/\${args[1]}\`);
    }
    break;
  case 'run':
    if (args.length >= 1) {
      hooks.run(args[0], {}).then(result => {
        console.log('Hook execution complete:', result);
      });
    }
    break;
  default:
    console.log(\`
Claude Hooks CLI

Commands:
  list              - List all registered hooks
  enable <event> <name> - Enable a specific hook
  disable <event> <name> - Disable a specific hook
  run <event>       - Run hooks for an event
    \`);
}
`);
    await fs.chmod(cliPath, '755');
    console.log(chalk.green('✓ Created CLI helper script'));

    // Install dependencies
    console.log(chalk.cyan('\n📦 Installing dependencies...\n'));
    await exec('npm install');
    console.log(chalk.green('✓ Dependencies installed'));

    // Setup complete
    console.log(chalk.green.bold('\n✨ Setup complete!\n'));
    console.log(chalk.white('Next steps:'));
    console.log(chalk.gray('  1. Configure your hooks in config/hooks.config.json'));
    console.log(chalk.gray('  2. Create custom hooks in the custom-hooks/ directory'));
    console.log(chalk.gray('  3. Run ./claude-hooks list to see available hooks'));
    console.log(chalk.gray('  4. Import and use in your Claude integration:\n'));
    console.log(chalk.cyan('     const ClaudeHooks = require(\'claude-hooks\');'));
    console.log(chalk.cyan('     const hooks = new ClaudeHooks();'));
    console.log(chalk.cyan('     await hooks.preEdit({ file, content });\n'));

  } catch (error) {
    console.error(chalk.red(`\n❌ Setup failed: ${error.message}`));
    process.exit(1);
  }
}

setup();