#!/usr/bin/env node
// Runs after every `npm install`: makes Git run the checks in `.githooks` before a commit and before a push.
import {execFileSync} from 'node:child_process';

const git = (...args) => execFileSync('git', args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
const configured = () => {
  try {
    return git('config', '--local', 'core.hooksPath');
  } catch {
    return '';
  }
};

if (!process.env.CI) {
  try {
    // Inside another repository, or in none (a downloaded archive), there is nothing to set up.
    if (git('rev-parse', '--show-prefix') === '' && !configured()) git('config', '--local', 'core.hooksPath', '.githooks');
  } catch {
    // Without Git the app still has to install.
  }
}
