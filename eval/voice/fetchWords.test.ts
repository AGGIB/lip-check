import { describe, expect, it } from 'vitest';
import { tarEntries } from './fetchWords';

const BLOCK = 512;

function entry(name: string, body: string, type = '0'): Buffer {
  const data = Buffer.from(body);
  const header = Buffer.alloc(BLOCK);
  header.write(name, 0, 'latin1');
  header.write(data.length.toString(8).padStart(11, '0'), 124, 'ascii');
  header.write(type, 156, 'ascii');
  return Buffer.concat([header, data, Buffer.alloc((BLOCK - (data.length % BLOCK)) % BLOCK)]);
}

/** "<length> path=<name>\n", where the length counts itself. */
function paxHeader(name: string): Buffer {
  const rest = Buffer.byteLength(` path=${name}\n`);
  const length = [1, 2, 3].map((digits) => rest + digits).find((n, i) => String(n).length === i + 1)!;
  return entry('././@PaxHeader', `${length} path=${name}\n`, 'x');
}

/** Hands the archive over in pieces, the way a download arrives. */
async function* inPieces(archive: Buffer, size: number): AsyncGenerator<Buffer> {
  for (let i = 0; i < archive.length; i += size) yield archive.subarray(i, i + size);
}

async function read(archive: Buffer, wanted: (name: string) => boolean = () => true, pieces = 700): Promise<readonly (readonly [string, string])[]> {
  const out: (readonly [string, string])[] = [];
  for await (const [name, bytes] of tarEntries(inPieces(archive, pieces), wanted)) out.push([name, bytes.toString()]);
  return out;
}

describe('reading the corpus archives', () => {
  it('takes a Russian name from the header before the file, and only for that file', async () => {
    const archive = Buffer.concat([paxHeader('три_common_1.opus'), entry('???_common_1.opus', 'one'), entry('tree_common_2.opus', 'two')]);
    for (const pieces of [100, 512, 5000]) {
      expect(await read(archive, undefined, pieces)).toEqual([['три_common_1.opus', 'one'], ['tree_common_2.opus', 'two']]);
    }
  });

  it('forgets the name of a file nobody wants', async () => {
    const archive = Buffer.concat([paxHeader('это_1.opus'), entry('???_1.opus', 'skipped'.repeat(200)), entry('well_2.opus', 'kept')]);
    expect(await read(archive, (name) => name !== 'это_1.opus')).toEqual([['well_2.opus', 'kept']]);
  });
});
