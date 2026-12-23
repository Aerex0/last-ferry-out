import { registerHooks } from 'node:module';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// npx installs the pinned tools in its own cache and only adds them to PATH, so point bare imports there.
const bin = process.env.PATH.split(delimiter).find((folder) => folder.includes('_npx'));
if (!bin) throw new Error('Run this through scripts/build-assets.sh, which installs the pinned tools.');
const toolbox = pathToFileURL(join(bin, '..', 'toolbox.js')).href;

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
      return next(specifier, { ...context, parentURL: toolbox });
    }
  },
});
