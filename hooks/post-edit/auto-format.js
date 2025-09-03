const prettier = require('prettier');

module.exports = async (context) => {
  const { file, content, config } = context;
  
  // Check if auto-formatting is enabled
  if (!config.get('settings.autoFormat')) {
    return context;
  }
  
  // Get file extension
  const ext = file.split('.').pop().toLowerCase();
  
  // Supported file types for formatting
  const supportedTypes = ['js', 'jsx', 'ts', 'tsx', 'json', 'css', 'scss', 'less', 'html', 'md', 'yaml', 'yml'];
  
  if (!supportedTypes.includes(ext)) {
    return context;
  }
  
  try {
    // Try to load prettier config from project
    let prettierConfig = {};
    try {
      prettierConfig = await prettier.resolveConfig(file) || {};
    } catch (error) {
      // Use default config if project config not found
    }
    
    // Format the content
    const formatted = await prettier.format(content, {
      ...prettierConfig,
      filepath: file
    });
    
    // Return updated context with formatted content
    return {
      ...context,
      content: formatted,
      metadata: {
        ...context.metadata,
        formatted: true,
        formatter: 'prettier'
      }
    };
  } catch (error) {
    // Log error but don't fail the hook
    if (context.logger) {
      context.logger.warn(`Failed to format ${file}: ${error.message}`);
    }
    
    return context;
  }
};