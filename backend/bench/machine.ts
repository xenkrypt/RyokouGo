import os from 'node:os';

export function describeMachine(): string[] {
  const cpus = os.cpus();
  return [
    `Node: ${process.version}`,
    `CPU: ${cpus[0].model.trim()} (${cpus.length} logical cores)`,
    `OS: ${os.type()} ${os.release()} (${os.arch()})`,
    `Memory: ${(os.totalmem() / 1024 ** 3).toFixed(1)} GB`,
  ];
}
