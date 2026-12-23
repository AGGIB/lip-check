/** Chrome puts the profile of sRGB, which is what a picture without one means anyway, into every file: half a kilobyte each. */
export function withoutProfile(webp: Buffer): Buffer {
  const chunks: Buffer[] = [];
  for (let at = 12; at + 8 <= webp.length; ) {
    const size = webp.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (webp.toString('latin1', at, at + 4) !== 'ICCP') chunks.push(Buffer.from(webp.subarray(at, end)));
    at = end;
  }
  const head = chunks[0];
  if (head?.toString('latin1', 0, 4) === 'VP8X') head.writeUInt8(head.readUInt8(8) & ~0x20, 8); // the flag that promises a profile
  const body = Buffer.concat(chunks);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'latin1');
  riff.writeUInt32LE(body.length + 4, 4);
  riff.write('WEBP', 8, 'latin1');
  return Buffer.concat([riff, body]);
}
