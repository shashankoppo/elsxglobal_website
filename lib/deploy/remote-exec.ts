import { Client } from 'ssh2';

export function execOverSsh(options: {
  host: string;
  port: number;
  username: string;
  password: string;
  command: string;
}): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let stdout = '';
    let stderr = '';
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
