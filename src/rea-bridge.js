// Bridge to the REA (Reverse Engineer Anything) CLI installed on this machine.
import { execFile } from 'child_process';
import { isWin } from './config.js';

export const REA_COMMANDS = ['analyze', 'decompile', 'inspect-js', 'capabilities'];

function rea(args, timeout) {
  return new Promise((resolve, reject) => {
    execFile('rea', args, { timeout, maxBuffer: 20 * 1024 * 1024, shell: isWin, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        if (err.code === 'ENOENT' || /no se reconoce|not recognized|not found/i.test(stderr)) {
          err.message = 'The "rea" command was not found. Install the REA CLI and make sure it is on your PATH.';
        }
        return reject(Object.assign(err, { stdout, stderr }));
      }
      resolve({ stdout, stderr });
    });
  });
}

// Quotes for cmd.exe (paths with spaces).
const arg = (a) => (isWin ? `"${String(a).replace(/"/g, '')}"` : String(a));

export async function runReaCommand(command, args = []) {
  if (!REA_COMMANDS.includes(command)) {
    return { success: false, output: '', error: `REA command not allowed: ${command}` };
  }
  try {
    const { stdout, stderr } = await rea([command, ...args.map(arg)], 60000);
    return { success: true, output: stdout.trim() || stderr.trim() || 'Finished with no output.', error: null };
  } catch (error) {
    return { success: false, output: error.stdout || '', error: error.message.includes('"rea"') ? error.message : (error.stderr || error.message) };
  }
}

export async function getReaCapabilities() {
  try {
    const { stdout } = await rea(['capabilities', '--format', 'json'], 15000);
    return JSON.parse(stdout);
  } catch (error) {
    return { error: error.message };
  }
}
