import { Client } from 'ssh2';

export function execOverSsh(options: {
  host: string;
  port: number;
  username: string;
  password: string;
  command: string;
  timeoutMs?: number;
}): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let stdout = '';
    let stderr = '';
    const timer = options.timeoutMs
      ? setTimeout(() => {
          conn.end();
          reject(new Error('The server took too long to respond.'));
        }, options.timeoutMs)
      : null;
    conn.on('close', () => {
      if (timer) clearTimeout(timer);
    });
    conn
      .on('ready', () => {
        conn.exec(options.command, (err, stream) => {
          if (err) {
            conn.end();
            reject(err);
            return;
          }
          stream.on('data', (chunk: Buffer) => {
            stdout += chunk.toString();
          });
          stream.stderr.on('data', (chunk: Buffer) => {
            stderr += chunk.toString();
          });
          stream.on('close', (code: number) => {
            if (timer) clearTimeout(timer);
            conn.end();
            resolve({
              code: typeof code === 'number' ? code : 1,
              stdout: stdout.slice(0, 12000),
              stderr: stderr.slice(0, 12000),
            });
          });
        });
      })
      .on('error', reject)
      .connect({
        host: options.host,
        port: options.port,
        username: options.username,
        password: options.password,
        readyTimeout: 20000,
      });
  });
}
