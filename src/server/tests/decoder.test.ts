import assert from "assert";
import { decodeAspBuffer } from "../utils/decoder";

function testDecoder() {
  console.log("Running Decoder Tests...");

  // 1. Empty ASP
  const emptyBuf = Buffer.alloc(0);
  const res1 = decodeAspBuffer(emptyBuf);
  assert.strictEqual(res1.status, "FILE_EMPTY");
  assert.strictEqual(res1.byteLength, 0);

  // 2. UTF-8
  const utf8Buf = Buffer.from("<html><body>test</body></html>", "utf-8");
  const res2 = decodeAspBuffer(utf8Buf);
  assert.strictEqual(res2.encoding, "UTF-8");
  assert.strictEqual(res2.decodedSource, "<html><body>test</body></html>");

  // 3. UTF-8 BOM
  const bom = Buffer.from([0xEF, 0xBB, 0xBF]);
  const utf8BomBuf = Buffer.concat([bom, Buffer.from("test BOM", "utf-8")]);
  const res3 = decodeAspBuffer(utf8BomBuf);
  assert.strictEqual(res3.encoding, "UTF-8 BOM");
  assert.strictEqual(res3.decodedSource, "test BOM");

  // 4. UTF-16 LE
  const utf16leBuf = Buffer.from("FFFE7400650073007400", "hex"); // FF FE + 'test'
  const res4 = decodeAspBuffer(utf16leBuf);
  assert.strictEqual(res4.encoding, "UTF-16 LE");
  assert.strictEqual(res4.decodedSource, "test");

  // 5. UTF-16 BE
  const utf16beBuf = Buffer.from("FEFF0074006500730074", "hex"); // FE FF + 'test'
  const res5 = decodeAspBuffer(utf16beBuf);
  assert.strictEqual(res5.encoding, "UTF-16 BE");
  assert.strictEqual(res5.decodedSource, "test");

  // 6. Windows-1252 (Invalid UTF-8)
  // 0xE9 is é in Windows-1252
  const win1252Buf = Buffer.from([0x74, 0x65, 0x73, 0x74, 0xE9]);
  const res6 = decodeAspBuffer(win1252Buf);
  assert.strictEqual(res6.encoding, "Windows-1252");
  assert.strictEqual(res6.decodedSource, "testé");

  console.log("All decoder tests passed!");
}

testDecoder();
