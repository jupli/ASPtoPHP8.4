export type DecodeStatus = 
  | "FILE_EMPTY"
  | "FILE_DECODED"
  | "FILE_ENCODING_UNKNOWN"
  | "FILE_DECODE_ERROR";

export interface DecodedFile {
  decodedSource: string;
  encoding: string;
  status: DecodeStatus;
  byteLength: number;
}

export function decodeAspBuffer(buffer: Buffer): DecodedFile {
  if (buffer.length === 0) {
    return {
      decodedSource: "",
      encoding: "unknown",
      status: "FILE_EMPTY",
      byteLength: 0
    };
  }

  try {
    // 1. Detect BOM
    if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
      return {
        decodedSource: new TextDecoder("utf-8").decode(buffer),
        encoding: "UTF-8 BOM",
        status: "FILE_DECODED",
        byteLength: buffer.length
      };
    }
    
    if (buffer.length >= 2 && buffer[0] === 0xFF && buffer[1] === 0xFE) {
      return {
        decodedSource: new TextDecoder("utf-16le").decode(buffer),
        encoding: "UTF-16 LE",
        status: "FILE_DECODED",
        byteLength: buffer.length
      };
    }
    
    if (buffer.length >= 2 && buffer[0] === 0xFE && buffer[1] === 0xFF) {
      return {
        decodedSource: new TextDecoder("utf-16be").decode(buffer),
        encoding: "UTF-16 BE",
        status: "FILE_DECODED",
        byteLength: buffer.length
      };
    }

    // 2. Heuristic for UTF-16 LE without BOM
    let nullCount = 0;
    const checkLength = Math.min(buffer.length, 100);
    for (let i = 1; i < checkLength; i += 2) {
      if (buffer[i] === 0) nullCount++;
    }
    if (checkLength > 10 && nullCount > checkLength / 2 * 0.8) {
      return {
        decodedSource: new TextDecoder("utf-16le").decode(buffer),
        encoding: "UTF-16 LE (Heuristic)",
        status: "FILE_DECODED",
        byteLength: buffer.length
      };
    }

    // 3. Try UTF-8 strict decoding
    try {
      const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
      const text = utf8Decoder.decode(buffer);
      return {
        decodedSource: text,
        encoding: "UTF-8",
        status: "FILE_DECODED",
        byteLength: buffer.length
      };
    } catch (e) {
      // Not valid UTF-8
    }

    // 4. Fallback to Windows-1252 (ANSI)
    const win1252Decoder = new TextDecoder("windows-1252");
    const text = win1252Decoder.decode(buffer);
    return {
      decodedSource: text,
      encoding: "Windows-1252",
      status: "FILE_DECODED",
      byteLength: buffer.length
    };

  } catch (error) {
    return {
      decodedSource: "",
      encoding: "unknown",
      status: "FILE_DECODE_ERROR",
      byteLength: buffer.length
    };
  }
}
