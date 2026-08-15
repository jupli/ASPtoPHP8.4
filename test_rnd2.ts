import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code1 = `
Randomize
x = Int((2 * Rnd) + 1)
`;
const php1 = compileVBScript(code1, []);
console.log(php1);
